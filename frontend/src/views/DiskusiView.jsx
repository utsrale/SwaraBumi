import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { HazardIcon } from "../components/HazardIcons.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import {
  CHAT_CATEGORIES,
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  DEFAULT_DISCUSSION_MESSAGES,
  DISCUSSION_CHANNELS,
  REPLY_MAX_LENGTH,
  validateChatMessage,
  validateReplyMessage,
} from "../utils/chat.js";
import { loadStorage, saveStorage } from "../utils/storage.js";

const STORAGE_MSG_KEY = "swarabumi_diskusi_messages_v1";
const STORAGE_CONFIRM_KEY = "swarabumi_diskusi_confirmed_v1";
const STORAGE_PROFILE_KEY = "swarabumi_diskusi_profile_v1";

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "W";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatWibTime() {
  const nowTime = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
    hour12: false,
  }).format(new Date());
  return `${nowTime} WIB`;
}

export default function DiskusiView({
  activeChannel,
  onSelectChannel,
  volcanoes = [],
  onOpenPeta,
}) {
  const [messagesByChannel, setMessagesByChannel] = useState(() =>
    loadStorage(STORAGE_MSG_KEY, DEFAULT_DISCUSSION_MESSAGES)
  );
  const [confirmedIds, setConfirmedIds] = useState(() =>
    loadStorage(STORAGE_CONFIRM_KEY, [])
  );
  const [filterCat, setFilterCat] = useState("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [showComposer, setShowComposer] = useState(false);

  const savedProfile = useMemo(
    () => loadStorage(STORAGE_PROFILE_KEY, { sender: "", kecamatan: "" }),
    []
  );
  const [sender, setSender] = useState(savedProfile.sender || "");
  const [kecamatan, setKecamatan] = useState(savedProfile.kecamatan || "");
  const [editingProfile, setEditingProfile] = useState(
    () => !(savedProfile.sender && savedProfile.kecamatan)
  );
  const [category, setCategory] = useState("Hujan Abu");
  const [text, setText] = useState("");
  const [formError, setFormError] = useState("");
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const [openReplyForId, setOpenReplyForId] = useState(null);
  const [replySender, setReplySender] = useState(savedProfile.sender || "");
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState("");

  useEffect(() => {
    if (cooldownLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const currentChannel =
    DISCUSSION_CHANNELS.find((c) => c.id === activeChannel) ||
    DISCUSSION_CHANNELS[0];

  const linkedVolcano = useMemo(() => {
    if (!currentChannel.volcanoId) return null;
    return volcanoes.find((v) => v.id === currentChannel.volcanoId) || null;
  }, [currentChannel.volcanoId, volcanoes]);

  const channelMessages = useMemo(() => {
    const raw = messagesByChannel[currentChannel.id] || [];
    const byCat =
      filterCat === "Semua" ? raw : raw.filter((m) => m.category === filterCat);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byCat;
    return byCat.filter((m) =>
      [m.text, m.sender, m.kecamatan, m.category]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [messagesByChannel, currentChannel.id, filterCat, searchQuery]);

  function handleToggleConfirm(msgId) {
    const already = confirmedIds.includes(msgId);
    const nextConfirmed = already
      ? confirmedIds.filter((id) => id !== msgId)
      : [...confirmedIds, msgId];
    setConfirmedIds(nextConfirmed);
    saveStorage(STORAGE_CONFIRM_KEY, nextConfirmed);

    setMessagesByChannel((prev) => {
      const list = prev[currentChannel.id] || [];
      const updated = list.map((m) =>
        m.id === msgId
          ? {
              ...m,
              confirms: Math.max(0, (m.confirms || 0) + (already ? -1 : 1)),
            }
          : m
      );
      const nextAll = { ...prev, [currentChannel.id]: updated };
      saveStorage(STORAGE_MSG_KEY, nextAll);
      return nextAll;
    });
  }

  function handleDeleteMessage(msgId) {
    setMessagesByChannel((prev) => {
      const list = prev[currentChannel.id] || [];
      const updated = list.filter((m) => m.id !== msgId || m.isSample);
      const nextAll = { ...prev, [currentChannel.id]: updated };
      saveStorage(STORAGE_MSG_KEY, nextAll);
      return nextAll;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (cooldownLeft > 0) return;

    const check = validateChatMessage({ sender, kecamatan, category, text });
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    const newMsg = {
      id: `local-${Date.now()}`,
      sender: check.payload.sender,
      kecamatan: check.payload.kecamatan,
      category: check.payload.category,
      time: formatWibTime(),
      text: check.payload.text,
      confirms: 0,
      replies: [],
      isSample: false,
    };

    saveStorage(STORAGE_PROFILE_KEY, {
      sender: check.payload.sender,
      kecamatan: check.payload.kecamatan,
    });
    setReplySender(check.payload.sender);
    setEditingProfile(false);

    setMessagesByChannel((prev) => {
      const list = prev[currentChannel.id] || [];
      const nextAll = { ...prev, [currentChannel.id]: [newMsg, ...list] };
      saveStorage(STORAGE_MSG_KEY, nextAll);
      return nextAll;
    });

    setText("");
    setFormError("");
    setShowComposer(false);
    setCooldownLeft(Math.ceil(CHAT_COOLDOWN_MS / 1000));
  }

  function handleReplySubmit(event, msgId) {
    event.preventDefault();
    const effectiveSender = sender.trim() || replySender;
    const check = validateReplyMessage({
      sender: effectiveSender,
      text: replyText,
    });
    if (!check.valid) {
      setReplyError(check.error);
      return;
    }

    const newReply = {
      id: `reply-${Date.now()}`,
      sender: check.payload.sender,
      time: formatWibTime(),
      text: check.payload.text,
    };

    if (!sender.trim()) {
      setSender(check.payload.sender);
      saveStorage(STORAGE_PROFILE_KEY, {
        sender: check.payload.sender,
        kecamatan: kecamatan.trim(),
      });
    }

    setMessagesByChannel((prev) => {
      const list = prev[currentChannel.id] || [];
      const updated = list.map((m) =>
        m.id === msgId
          ? { ...m, replies: [...(m.replies || []), newReply] }
          : m
      );
      const nextAll = { ...prev, [currentChannel.id]: updated };
      saveStorage(STORAGE_MSG_KEY, nextAll);
      return nextAll;
    });

    setReplyText("");
    setReplyError("");
    setOpenReplyForId(null);
  }

  return (
    <section
      aria-label="Diskusi Komunitas Wilayah"
      className="px-4 sm:px-6 pt-4 pb-8 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
            Diskusi wilayah
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Berbagi kondisi lapangan antarwarga di perangkat Anda
          </p>
        </div>

        {/* Mandatory Community Separation Banner */}
        <div className="rounded-[10px] border border-[var(--info-border)] bg-[var(--info-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--info-ink)]">
          Laporan Komunitas | Bukan Data Resmi PVMBG | Tanpa unggah berkas
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Region Channels + Category Filter Cards */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Kanal wilayah
            </div>
            <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible no-scrollbar py-0.5">
              {DISCUSSION_CHANNELS.map((ch) => {
                const active = ch.id === currentChannel.id;
                const count = (messagesByChannel[ch.id] || []).length;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      onSelectChannel(ch.id);
                      setOpenReplyForId(null);
                    }}
                    aria-current={active ? "true" : undefined}
                    className={`flex-none lg:w-full rounded-full lg:rounded-[12px] px-3.5 py-2.5 min-h-[42px] border text-xs whitespace-nowrap transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                        : "border-[var(--line)] bg-[var(--canvas)] text-[var(--muted)] font-semibold hover:text-[var(--ink)] hover:border-[var(--line-strong)]"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <HazardIcon
                        type={ch.hazardType}
                        size={16}
                        strokeWidth={1.9}
                        className="shrink-0"
                      />
                      <span className="truncate">{ch.title}</span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Kategori laporan
            </div>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter kategori laporan"
            >
              {CHAT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  aria-pressed={filterCat === cat}
                  className={`px-3 py-1.5 min-h-[34px] rounded-full border text-xs font-semibold transition-colors ${
                    filterCat === cat
                      ? "bg-[var(--ink)] text-[var(--surface)] border-[var(--ink)]"
                      : "bg-[var(--canvas)] text-[var(--muted)] border-[var(--line-strong)] hover:text-[var(--ink)]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right: Channel Context Header + Collapsible Composer + Report Cards */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Channel Header + MAGMA Official Context Strip + Search */}
          <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--ink)] truncate">
                  {currentChannel.title}
                </h2>
                <div className="text-xs font-mono text-[var(--muted)]">
                  {currentChannel.slug}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowComposer((v) => !v)}
                aria-expanded={showComposer}
                className={`min-h-[40px] px-4 rounded-[10px] text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 ${
                  showComposer
                    ? "border border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink)]"
                    : "bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)]"
                }`}
              >
                {showComposer ? (
                  <>
                    <X size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>Tutup form</span>
                  </>
                ) : (
                  <>
                    <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>Tulis Laporan</span>
                  </>
                )}
              </button>
            </div>

            {/* Official MAGMA Context Strip */}
            <div className="rounded-[10px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              {linkedVolcano ? (
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-semibold text-[var(--muted)]">
                    Status resmi MAGMA:
                  </span>
                  <span className="font-bold text-[var(--ink)]">
                    {linkedVolcano.name}
                  </span>
                  <StatusBadge
                    level={linkedVolcano.level}
                    label={linkedVolcano.status_label}
                  />
                </div>
              ) : (
                <span className="text-[var(--muted)] font-medium">
                  Pantau lapisan resmi PVMBG sebelum mengambil keputusan di lapangan.
                </span>
              )}
              {onOpenPeta && (
                <button
                  type="button"
                  onClick={() => onOpenPeta(currentChannel.hazardType)}
                  className="font-bold text-[var(--accent-hover)] shrink-0"
                >
                  {linkedVolcano ? "Cek Peta KRB →" : "Cek Peta Bahaya →"}
                </button>
              )}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search
                size={15}
                strokeWidth={2}
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari laporan di kanal ini"
                placeholder="Cari isi laporan, kecamatan, atau nama pengirim..."
                className="w-full pl-9 pr-3 py-2 min-h-[38px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>
          </div>

          {/* Collapsible Composer Form */}
          {showComposer && (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-[16px] border border-[var(--accent)]/40 bg-[var(--surface)] p-4 space-y-3"
            >
              {!editingProfile && sender.trim() && kecamatan.trim() ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line)] text-xs">
                  <div className="text-[var(--muted)]">
                    Melapor sebagai{" "}
                    <strong className="text-[var(--ink)]">{sender}</strong> ·{" "}
                    <span>{kecamatan}</span>
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="ml-2 font-bold text-[var(--accent-hover)]"
                    >
                      Ubah profil
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="chat-category-compact"
                      className="font-semibold text-[var(--muted)]"
                    >
                      Kategori:
                    </label>
                    <select
                      id="chat-category-compact"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                    >
                      {CHAT_CATEGORIES.filter((c) => c !== "Semua").map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="chat-sender"
                      className="block text-xs font-semibold text-[var(--muted)] mb-1"
                    >
                      Nama / panggilan
                    </label>
                    <input
                      id="chat-sender"
                      type="text"
                      maxLength={48}
                      value={sender}
                      onChange={(e) => setSender(e.target.value)}
                      placeholder="Contoh: Budi"
                      className="w-full px-3 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="chat-kecamatan"
                      className="block text-xs font-semibold text-[var(--muted)] mb-1"
                    >
                      Kecamatan / desa
                    </label>
                    <input
                      id="chat-kecamatan"
                      type="text"
                      maxLength={48}
                      value={kecamatan}
                      onChange={(e) => setKecamatan(e.target.value)}
                      placeholder="Contoh: Pakem"
                      className="w-full px-3 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="chat-category"
                      className="block text-xs font-semibold text-[var(--muted)] mb-1"
                    >
                      Kategori
                    </label>
                    <select
                      id="chat-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                    >
                      {CHAT_CATEGORIES.filter((c) => c !== "Semua").map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="chat-message"
                  className="block text-xs font-semibold text-[var(--muted)] mb-1"
                >
                  Laporan singkat (maks {CHAT_MAX_LENGTH} karakter)
                </label>
                <textarea
                  id="chat-message"
                  rows={2}
                  maxLength={CHAT_MAX_LENGTH}
                  value={text}
                  style={{ fieldSizing: "content" }}
                  onInput={(e) => {
                    e.target.style.height = "auto";
                    e.target.style.height = `${e.target.scrollHeight}px`;
                  }}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Contoh: Terpantau hujan abu tipis di jalur selatan..."
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-bold text-[var(--status-4)]">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--muted)] tabular-nums">
                  {text.length} / {CHAT_MAX_LENGTH}
                </span>
                <button
                  type="submit"
                  disabled={cooldownLeft > 0}
                  className="px-4 py-2 min-h-[40px] rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[var(--on-accent)] text-xs font-bold flex items-center gap-1.5"
                >
                  <Send size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    {cooldownLeft > 0 ? `Tunggu ${cooldownLeft} dtk` : "Kirim Laporan"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Messages Feed as Cards */}
          <div className="space-y-3">
            {channelMessages.length === 0 ? (
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--muted)]">
                Belum ada laporan yang cocok pada kanal ini.
              </div>
            ) : (
              channelMessages.map((msg) => {
                const isConfirmed = confirmedIds.includes(msg.id);
                const replies = msg.replies || [];
                const isReplyOpen = openReplyForId === msg.id;

                return (
                  <article
                    key={msg.id}
                    className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3"
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          aria-hidden="true"
                          className="w-9 h-9 rounded-full bg-[var(--surface-subtle)] text-[var(--ink)] font-bold text-xs flex items-center justify-center shrink-0"
                        >
                          {getInitials(msg.sender)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-bold text-[var(--ink)]">
                              {msg.sender}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[var(--muted)]">
                              <MapPin size={12} strokeWidth={2} aria-hidden="true" />
                              {msg.kecamatan}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="px-2 py-0.5 rounded-full bg-[var(--canvas)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)]">
                              {msg.category}
                            </span>
                            {msg.isSample && (
                              <span className="text-xs text-[var(--muted)]">
                                · Contoh
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs text-[var(--muted)] tabular-nums shrink-0">
                        {msg.time}
                      </span>
                    </div>

                    {/* Message Body */}
                    <p className="text-sm text-[var(--ink)] leading-relaxed">
                      {msg.text}
                    </p>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleConfirm(msg.id)}
                          aria-pressed={isConfirmed}
                          className={`px-3 py-1.5 min-h-[34px] rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                            isConfirmed
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                              : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
                          <span>
                            {isConfirmed ? "Terkonfirmasi" : "Konfirmasi"} ({msg.confirms || 0})
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setOpenReplyForId((prev) =>
                              prev === msg.id ? null : msg.id
                            );
                            setReplyError("");
                          }}
                          aria-expanded={isReplyOpen}
                          className="px-3 py-1.5 min-h-[34px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageSquare size={14} strokeWidth={2} aria-hidden="true" />
                          <span>Balas ({replies.length})</span>
                        </button>
                      </div>

                      {!msg.isSample && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          aria-label="Hapus laporan ini"
                          className="px-2.5 py-1.5 min-h-[34px] rounded-[10px] border border-[var(--line)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--status-4)] hover:border-[var(--status-4)] inline-flex items-center gap-1 transition-colors"
                        >
                          <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>

                    {/* Replies Thread & Inline Reply Form */}
                    {(replies.length > 0 || isReplyOpen) && (
                      <div className="mt-2 pl-3 border-l-2 border-[var(--line)] space-y-2.5">
                        {replies.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-[10px] bg-[var(--canvas)] px-3 py-2 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[var(--ink)]">
                                {r.sender}
                              </span>
                              <span className="font-mono text-[var(--muted)] tabular-nums">
                                {r.time}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--ink)] leading-relaxed">
                              {r.text}
                            </p>
                          </div>
                        ))}

                        {isReplyOpen && (
                          <form
                            onSubmit={(e) => handleReplySubmit(e, msg.id)}
                            noValidate
                            className="space-y-2 pt-1"
                          >
                            {!sender.trim() && (
                              <input
                                type="text"
                                maxLength={48}
                                value={replySender}
                                onChange={(e) => setReplySender(e.target.value)}
                                placeholder="Nama Anda..."
                                className="w-full px-3 py-1.5 min-h-[36px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                              />
                            )}
                            <div className="flex gap-2">
                              <input
                                type="text"
                                maxLength={REPLY_MAX_LENGTH}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Tulis balasan singkat..."
                                className="flex-1 min-w-0 px-3 py-1.5 min-h-[36px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 min-h-[36px] rounded-[10px] bg-[var(--ink)] text-[var(--surface)] text-xs font-bold shrink-0"
                              >
                                Kirim
                              </button>
                            </div>
                            {replyError && (
                              <p
                                role="alert"
                                className="text-xs font-bold text-[var(--status-4)]"
                              >
                                {replyError}
                              </p>
                            )}
                          </form>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
