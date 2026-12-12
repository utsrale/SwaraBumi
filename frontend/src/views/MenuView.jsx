import React, { useState } from "react";
import { ChevronLeft, ChevronRight as LucideChevronRight } from "lucide-react";
import { PRESET_CITIES } from "../utils/geo.js";

const RADIUS_OPTIONS = [50, 100, 250];

function ChevronRight() {
  return (
    <LucideChevronRight
      size={18}
      strokeWidth={2}
      aria-hidden="true"
      className="text-[var(--muted)]"
    />
  );
}

export default function MenuView({
  theme,
  onToggleTheme,
  cvdMode = false,
  onToggleCvd,
  radiusKm,
  onChangeRadius,
  userLocation,
  locationStatus,
  locationError = "",
  onChangeLocation,
  onUseGps,
  onOpenNotifikasi,
  onOpenSystemModal,
}) {
  const [subpage, setSubpage] = useState(null); // null | "tampilan" | "radius" | "sumber"

  if (subpage === "tampilan") {
    return (
      <div className="px-4 sm:px-6 max-w-[760px] w-full mx-auto pt-4 pb-8 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubpage(null)}
            aria-label="Kembali ke Menu"
            className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--line-strong)]"
          >
            <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          <h1 className="text-2xl font-extrabold text-[var(--ink)]">
            Bahasa dan tampilan
          </h1>
        </div>

        <section className="border-y border-[var(--line)] divide-y divide-[var(--line)]">
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span className="font-semibold">Bahasa</span>
            <span className="text-[var(--muted)]">Indonesia</span>
          </div>
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span className="font-semibold">Tampilan warna</span>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3.5 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs font-bold text-[var(--ink)]"
            >
              {theme === "dark" ? "Mode Gelap OLED (Ubah ke Terang)" : "Mode Terang (Ubah ke Gelap)"}
            </button>
          </div>
          {onToggleCvd && (
            <div className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
              <div>
                <span className="font-semibold block">Ramah buta warna (CVD)</span>
                <span className="text-xs text-[var(--muted)]">
                  Palet warna kontras aman + simbol bentuk status
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleCvd}
                aria-pressed={cvdMode}
                className="px-3.5 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs font-bold text-[var(--ink)] shrink-0"
              >
                {cvdMode ? "Aktif" : "Nonaktif"}
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (subpage === "radius") {
    return (
      <div className="px-4 sm:px-6 max-w-[760px] w-full mx-auto pt-4 pb-8 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubpage(null)}
            aria-label="Kembali ke Menu"
            className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--line-strong)]"
          >
            <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          <h1 className="text-2xl font-extrabold text-[var(--ink)]">
            Radius sekitar saya
          </h1>
        </div>

        <section className="border-y border-[var(--line)] divide-y divide-[var(--line)]">
          {RADIUS_OPTIONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChangeRadius(r)}
              className="w-full px-4 py-3.5 min-h-[48px] flex items-center justify-between text-sm font-semibold text-left"
            >
              <span>{r} km</span>
              <span className="text-xs font-bold text-[var(--accent)]">
                {radiusKm === r ? "Aktif" : ""}
              </span>
            </button>
          ))}
        </section>

        <section className="border-b border-[var(--line)] py-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <div className="min-w-0">
              <span className="font-bold text-[var(--muted)]">
                Lokasi saat ini: {userLocation.label}
              </span>
              {userLocation.id === "gps" &&
                typeof userLocation.lat === "number" &&
                typeof userLocation.lng === "number" && (
                  <div className="text-xs text-[var(--muted)] mt-0.5">
                    {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                    {userLocation.accuracyM ? ` · ±${userLocation.accuracyM} m` : ""}
                  </div>
                )}
            </div>
            <button
              type="button"
              onClick={onUseGps}
              className="font-bold text-[var(--accent-hover)] shrink-0"
            >
              {locationStatus === "detecting" ? "Mendeteksi..." : "Gunakan GPS"}
            </button>
          </div>
          {locationError && (
            <p
              role="status"
              className="text-xs text-[var(--gempa-ink)] bg-[var(--gempa-bg)] border border-[var(--status-2)] rounded-[10px] px-3 py-2"
            >
              {locationError}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {PRESET_CITIES.map((city) => (
              <button
                key={city.id}
                type="button"
                onClick={() => onChangeLocation(city)}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-[10px] border text-xs font-semibold ${
                  userLocation.label === city.label
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                    : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--muted)]"
                }`}
              >
                {city.label.split(",")[0]}
              </button>
            ))}
          </div>
        </section>

        <p className="text-xs text-[var(--muted)] leading-relaxed">
          Radius hanya menyaring daftar kejadian di Sekitar saya. Dampak bencana dapat menjangkau lebih jauh.
        </p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-4 pb-8 space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
          Menu
        </h1>
        <p className="text-xs text-[var(--muted)] mt-0.5">
          SwaraBumi versi 0.1.0
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        {/* Pengaturan */}
        <section aria-label="Pengaturan" className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          Pengaturan
        </h2>
        <div className="border-y border-[var(--line)] divide-y divide-[var(--line)]">
          <button
            type="button"
            onClick={() => setSubpage("tampilan")}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Bahasa</span>
            <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
              Indonesia
              <ChevronRight />
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Tampilan</span>
            <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
              {theme === "dark" ? "Gelap OLED" : "Terang"}
              <ChevronRight />
            </span>
          </button>

          {onToggleCvd && (
            <button
              type="button"
              onClick={onToggleCvd}
              aria-pressed={cvdMode}
              className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
            >
              <span>Ramah buta warna (CVD)</span>
              <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
                {cvdMode ? "Aktif" : "Nonaktif"}
                <ChevronRight />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNotifikasi}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Pusat Peringatan Dini</span>
            <ChevronRight />
          </button>

          <button
            type="button"
            onClick={() => setSubpage("radius")}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Sekitar saya</span>
            <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
              {radiusKm} km
              <ChevronRight />
            </span>
          </button>
        </div>
      </section>

      {/* Tentang Aplikasi */}
      <section aria-label="Tentang aplikasi" className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          Tentang aplikasi
        </h2>
        <div className="border-y border-[var(--line)] divide-y divide-[var(--line)]">
          <div className="min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold">
            <span>Versi</span>
            <span className="text-[var(--muted)] font-medium">0.1.0</span>
          </div>

          <button
            type="button"
            onClick={onOpenSystemModal}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Sumber data</span>
            <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
              MAGMA, PVMBG
              <ChevronRight />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSystemModal}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Catatan penting</span>
            <ChevronRight />
          </button>

          <button
            type="button"
            onClick={onOpenSystemModal}
            className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <span>Informasi lisensi open source</span>
            <ChevronRight />
          </button>
        </div>
      </section>
      </div>
    </div>
  );
}
