import React, { useEffect, useMemo, useState } from "react";
import {
  CHAT_CATEGORIES,
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  DEFAULT_DISCUSSION_MESSAGES,
  DISCUSSION_CHANNELS,
  validateChatMessage,
} from "../utils/chat.js";
import { loadStorage, saveStorage } from "../utils/storage.js";

const STORAGE_MSG_KEY = "swarabumi_diskusi_messages_v1";
const STORAGE_CONFIRM_KEY = "swarabumi_diskusi_confirmed_v1";
const STORAGE_PROFILE_KEY = "swarabumi_diskusi_profile_v1";

export default function DiskusiView({ activeChannel, onSelectChannel }) {
  const [messagesByChannel, setMessagesByChannel] = useState(() =>
    loadStorage(STORAGE_MSG_KEY, DEFAULT_DISCUSSION_MESSAGES)
  );
  const [confirmedIds, setConfirmedIds] = useState(() =>
    loadStorage(STORAGE_CONFIRM_KEY, [])
  );
  const [filterCat, setFilterCat] = useState("Semua");

  const savedProfile = useMemo(
    () => loadStorage(STORAGE_PROFILE_KEY, { sender: "", kecamatan: "" }),
    []
  );
  const [sender, setSender] = useState(savedProfile.sender || "");
  const [kecamatan, setKecamatan] = useState(savedProfile.kecamatan || "");
  const [category, setCategory] = useState("Hujan Abu");
  const [text, setText] = useState("");
  const [formError, setFormError] = useState("");
  const [cooldownLeft, setCooldownLeft] = useState(0);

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

  const channelMessages = useMemo(() => {
    const raw = messagesByChannel[currentChannel.id] || [];
    if (filterCat === "Semua") return raw;
    return raw.filter((m) => m.category === filterCat);
  }, [messagesByChannel, currentChannel.id, filterCat]);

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

  function handleSubmit(event) {
    event.preventDefault();
    if (cooldownLeft > 0) return;

    const check = validateChatMessage({ sender, kecamatan, category, text });
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    const nowTime = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
      hour12: false,
    }).format(new Date());

    const newMsg = {
      id: `local-${Date.now()}`,
      sender: check.payload.sender,
      kecamatan: check.payload.kecamatan,
      category: check.payload.category,
      time: `${nowTime} WIB`,
      text: check.payload.text,
      confirms: 0,
      isSample: false,
    };

    saveStorage(STORAGE_PROFILE_KEY, {
      sender: check.payload.sender,
      kecamatan: check.payload.kecamatan,
    });

    setMessagesByChannel((prev) => {
      const list = prev[currentChannel.id] || [];
      const nextAll = { ...prev, [currentChannel.id]: [newMsg, ...list] };
      saveStorage(STORAGE_MSG_KEY, nextAll);
      return nextAll;
    });

    setText("");
    setFormError("");
    setCooldownLeft(Math.ceil(CHAT_COOLDOWN_MS / 1000));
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
        {/* Left: Region Channels + Category Filter */}
        <aside className="lg:col-span-4 space-y-3 lg:sticky lg:top-20">
          <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible no-scrollbar py-0.5">
            {DISCUSSION_CHANNELS.map((ch) => {
              const active = ch.id === currentChannel.id;
              const count = (messagesByChannel[ch.id] || []).length;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChannel(ch.id)}
                  aria-current={active ? "true" : undefined}
                  className={`flex-none lg:w-full rounded-full lg:rounded-[10px] px-3.5 py-2 min-h-[40px] border text-xs whitespace-nowrap transition-colors flex items-center justify-between gap-2 ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                      : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] font-semibold hover:text-[var(--ink)]"
                  }`}
                >
                  <span>{ch.title}</span>
                  <span className="font-mono tabular-nums">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Category Filter */}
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
                className={`px-3 py-1.5 min-h-[36px] rounded-[10px] border text-xs font-semibold ${
                  filterCat === cat
                    ? "bg-[var(--ink)] text-[var(--surface)] border-[var(--ink)]"
                    : "bg-[var(--surface)] text-[var(--muted)] border-[var(--line-strong)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </aside>

        {/* Right: Composer Form + Messages Feed */}
        <div className="lg:col-span-8 lg:border-l lg:border-[var(--line)] lg:pl-6 space-y-5 min-w-0">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="border-y border-[var(--line)] py-4 space-y-3"
          >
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
            className="px-4 py-2 min-h-[40px] rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[var(--on-accent)] text-xs font-bold"
          >
            {cooldownLeft > 0 ? `Tunggu ${cooldownLeft} dtk` : "Kirim Laporan"}
          </button>
        </div>
      </form>

      {/* Messages Feed */}
      <div className="divide-y divide-[var(--line)] border-b border-[var(--line)]">
        {channelMessages.length === 0 ? (
          <div className="py-5 text-xs text-[var(--muted)]">
            Belum ada laporan pada kategori <strong>{filterCat}</strong> di kanal ini.
          </div>
        ) : (
          channelMessages.map((msg) => {
            const isConfirmed = confirmedIds.includes(msg.id);
            return (
              <article
                key={msg.id}
                className="py-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[var(--ink)]">
                      {msg.sender}
                    </span>
                    <span className="text-[var(--muted)]">
                      ({msg.kecamatan})
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--canvas)] font-semibold text-[var(--ink)]">
                      {msg.category}
                    </span>
                    {msg.isSample && (
                      <span className="text-xs text-[var(--muted)]">
                        Contoh
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[var(--muted)] tabular-nums">
                    {msg.time}
                  </span>
                </div>

                <p className="text-sm text-[var(--ink)] leading-relaxed">
                  {msg.text}
                </p>

                <button
                  type="button"
                  onClick={() => handleToggleConfirm(msg.id)}
                  aria-pressed={isConfirmed}
                  className={`px-3 py-1.5 min-h-[36px] rounded-[10px] border text-xs font-semibold ${
                    isConfirmed
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                      : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--muted)]"
                  }`}
                >
                  {isConfirmed ? "Terkonfirmasi" : "Konfirmasi kondisi"} ({msg.confirms || 0})
                </button>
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
