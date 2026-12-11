import React, { useState } from "react";
import { loadStorage, saveStorage } from "../utils/storage.js";

const GUIDE_DATA = [
  {
    id: "gunung",
    label: "Gunung api",
    filter: "gunung_api",
    linkLabel: "Cek zona KRB di peta",
    steps: [
      {
        k: "Sebelum",
        t: "Kenali risikomu",
        x: "Cek apakah rumahmu di dalam zona KRB resmi lewat tab Peta. Siapkan masker, kacamata, senter, dan tas siaga. Kenali jalur dan titik kumpul evakuasi dari BPBD.",
        tags: ["Masker", "Kacamata", "Senter", "Tas siaga"],
      },
      {
        k: "Saat",
        t: "Ikuti arahan resmi",
        x: "Evakuasi ke titik kumpul bila diminta dan jauhi lembah sungai serta zona KRB. Lindungi hidung dan mulut dari abu, dan lindungi mata.",
        tags: ["Masker", "Kacamata", "Jalur evakuasi"],
      },
      {
        k: "Sesudah",
        t: "Kembali dengan aman",
        x: "Tetap di luar zona bahaya sampai ada pengumuman resmi. Basahi abu di atap sebelum dibersihkan agar tidak beterbangan.",
        tags: ["Basahi abu", "Masker"],
      },
    ],
  },
  {
    id: "gempa",
    label: "Gempa bumi",
    filter: "gempa_bumi",
    linkLabel: "Lihat peta gempa bumi",
    steps: [
      {
        k: "Sebelum",
        t: "Siapkan rumah dan keluarga",
        x: "Kenali tempat aman di tiap ruangan dan amankan perabot tinggi. Siapkan tas siaga dan sepakati titik kumpul keluarga.",
        tags: ["Tas siaga", "Titik kumpul", "Perabot aman"],
      },
      {
        k: "Saat",
        t: "Lindungi diri",
        x: "Merunduk, berlindung di bawah meja kokoh, dan berpegangan sampai guncangan berhenti. Jauhi kaca dan benda yang bisa jatuh. Di luar ruangan, menjauh dari bangunan dan tiang.",
        tags: ["Merunduk", "Berlindung", "Berpegangan"],
      },
      {
        k: "Sesudah",
        t: "Periksa dan waspada",
        x: "Periksa diri dan sekitar, lalu waspadai gempa susulan. Matikan listrik dan gas bila ada kerusakan, dan pantau informasi resmi.",
        tags: ["Gempa susulan", "Matikan gas"],
      },
    ],
  },
  {
    id: "tsunami",
    label: "Tsunami",
    filter: "tsunami",
    linkLabel: "Cek zona tsunami di peta",
    steps: [
      {
        k: "Sebelum",
        t: "Kenali zona dan jalur",
        x: "Cek apakah tempat tinggalmu di zona potensi tsunami lewat tab Peta. Kenali jalur evakuasi dan tempat tinggi terdekat.",
        tags: ["Jalur evakuasi", "Tempat tinggi", "Tas siaga"],
      },
      {
        k: "Saat",
        t: "Menjauh dari pantai",
        x: "Bila terasa gempa kuat atau lama di dekat pantai, segera menuju tempat tinggi tanpa menunggu peringatan. Jangan kembali untuk mengambil barang.",
        tags: ["Gempa kuat", "Tempat tinggi"],
      },
      {
        k: "Sesudah",
        t: "Tunggu pernyataan aman",
        x: "Tetap di tempat tinggi sampai pihak berwenang menyatakan aman, karena gelombang bisa datang berulang.",
        tags: ["Gelombang susulan", "Info resmi"],
      },
    ],
  },
  {
    id: "tanah",
    label: "Gerakan tanah",
    filter: "gerakan_tanah",
    linkLabel: "Lihat peta gerakan tanah",
    steps: [
      {
        k: "Sebelum",
        t: "Kenali tanda di lereng",
        x: "Waspadai retakan tanah, pohon atau tiang yang miring, dan mata air yang keruh. Jangan membangun di bawah atau di tepi tebing curam.",
        tags: ["Retakan", "Pohon miring", "Lereng"],
      },
      {
        k: "Saat",
        t: "Menjauh dari lereng",
        x: "Saat hujan lebat berkepanjangan di lereng rawan, segera menjauh dari lereng dan aliran sungai menuju tempat datar yang aman. Beri tahu tetangga dan BPBD.",
        tags: ["Hujan lebat", "Hubungi BPBD"],
      },
      {
        k: "Sesudah",
        t: "Jangan masuk dulu",
        x: "Jangan kembali ke area longsor sebelum dinyatakan aman, karena longsor susulan bisa terjadi. Laporkan kejadian lewat kanal resmi.",
        tags: ["Longsor susulan", "Lapor"],
      },
    ],
  },
];

const TAS_KEY = "swarabumi_tas_siaga_v1";
const TAS_ITEMS = [
  { id: "air", label: "Air minum 3 liter per orang (72 jam)" },
  { id: "masker", label: "Masker N95 / medis & kacamata pelindung abu" },
  { id: "p3k", label: "Kotak P3K & obat pribadi" },
  { id: "senter", label: "Senter, baterai cadangan, powerbank" },
  { id: "dokumen", label: "Salinan KTP, KK, & uang tunai dalam plastik kedap air" },
];

export default function PanduanView({ onOpenPeta }) {
  const [cat, setCat] = useState("gunung");
  const [openStep, setOpenStep] = useState(0);
  const [tasChecked, setTasChecked] = useState(() =>
    loadStorage(TAS_KEY, { air: true, masker: true })
  );

  const cur = GUIDE_DATA.find((d) => d.id === cat) || GUIDE_DATA[0];
  const readyCount = TAS_ITEMS.filter((i) => tasChecked[i.id]).length;

  function toggleTasItem(id) {
    const next = { ...tasChecked, [id]: !tasChecked[id] };
    setTasChecked(next);
    saveStorage(TAS_KEY, next);
  }

  return (
    <div className="px-4 sm:px-6 pt-4 pb-8 space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
            Panduan siaga
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Kesiapsiagaan bencana, langkah demi langkah
          </p>
        </div>

        {/* Horizontal 4-Hazard Pills */}
        <div
          role="group"
          aria-label="Jenis bencana"
          className="flex gap-2 overflow-x-auto no-scrollbar py-0.5"
        >
          {GUIDE_DATA.map((c) => {
            const on = c.id === cur.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCat(c.id);
                  setOpenStep(0);
                }}
                aria-pressed={on}
                className={`flex-none rounded-full px-4 py-2 min-h-[40px] border text-xs whitespace-nowrap transition-colors ${
                  on
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                    : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] font-semibold hover:text-[var(--ink)]"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive 2-col layout: Accordions left, Checklist & 112 right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Langkah bertahap"
          className="lg:col-span-7 divide-y divide-[var(--line)] border-y border-[var(--line)]"
        >
        {cur.steps.map((s, i) => {
          const isOpen = openStep === i;
          return (
            <div
              key={s.k}
              className="py-4 space-y-3"
            >
              <button
                type="button"
                onClick={() => setOpenStep(isOpen ? -1 : i)}
                aria-expanded={isOpen}
                className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                    {s.k}
                  </span>
                  <span className="text-base font-extrabold text-[var(--ink)]">
                    {s.t}
                  </span>
                </span>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  {isOpen ? (
                    <path d="m6 15 6-6 6 6" />
                  ) : (
                    <path d="m6 9 6 6 6-6" />
                  )}
                </svg>
              </button>

              {isOpen && (
                <div className="space-y-3">
                  <p className="text-sm leading-relaxed text-[var(--ink)]">
                    {s.x}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {s.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  {i === 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenPeta(cur.filter)}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent-hover)] min-h-[40px]"
                    >
                      <span>{cur.linkLabel}</span>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        </section>

        {/* Right Column: Tas Siaga + Emergency 112 + Info */}
        <div className="lg:col-span-5 lg:border-l lg:border-[var(--line)] lg:pl-6 space-y-5">
          <section
            aria-label="Checklist Tas Siaga"
            className="border-y border-[var(--line)] py-4 space-y-2.5"
          >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[var(--ink)]">
            Checklist Tas Siaga 72 Jam
          </h2>
          <span className="font-mono text-xs font-bold text-[var(--accent)] tabular-nums">
            {readyCount} / {TAS_ITEMS.length} siap
          </span>
        </div>
        <div className="divide-y divide-[var(--line)]">
          {TAS_ITEMS.map((item) => {
            const checked = Boolean(tasChecked[item.id]);
            return (
              <label
                key={item.id}
                htmlFor={`tas-${item.id}`}
                className="py-2.5 min-h-[44px] flex items-center gap-3 text-xs text-[var(--ink)]"
              >
                <input
                  id={`tas-${item.id}`}
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleTasItem(item.id)}
                  className="w-4 h-4 accent-[var(--accent)] shrink-0"
                />
                <span className={checked ? "line-through text-[var(--muted)]" : ""}>
                  {item.label}
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Orange Emergency 112 Hero Card (exact 14_panduan_siaga) */}
      <section
        aria-label="Kontak darurat"
        className="rounded-[20px] bg-[var(--accent)] text-[var(--on-accent)] p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="block text-xs font-bold uppercase tracking-wider">
              Kontak darurat
            </span>
            <span className="block text-base font-bold">
              Nomor darurat nasional
            </span>
          </div>
          <span className="text-5xl font-extrabold tracking-tight leading-none tabular-nums">
            112
          </span>
        </div>
        <div className="h-px bg-white/35" />
        <div className="text-xs leading-relaxed">
          BNPB 117 | Basarnas 115 | PMI 118 / 119 | BPBD setempat
        </div>
      </section>

      <aside className="rounded-[10px] border border-[var(--info-border)] bg-[var(--info-bg)] px-3 py-2.5 flex gap-2.5 items-start text-xs leading-relaxed text-[var(--info-ink)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="shrink-0 mt-0.5"
        >
          <circle cx="12" cy="12" r="11" fill="var(--info-accent)" />
          <path
            d="M12 10.8v6M12 7.4h.01"
            stroke="#fff"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <span>
          Isi panduan mengikuti acuan kesiapsiagaan BNPB dan PVMBG. Aplikasi ini bukan kanal peringatan resmi PVMBG.
        </span>
      </aside>
        </div>
      </div>
    </div>
  );
}
