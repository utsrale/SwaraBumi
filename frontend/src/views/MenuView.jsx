import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight as LucideChevronRight,
  ExternalLink,
} from "lucide-react";
import LocationSearchBox from "../components/LocationSearchBox.jsx";
import { t } from "../utils/i18n.js";

const RADIUS_PRESETS = [25, 50, 100, 250, 500];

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
  lang = "id",
  onChangeLang,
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
  const [subpage, setSubpage] = useState(null); // null | "tampilan" | "radius"

  if (subpage === "tampilan") {
    return (
      <div className="px-4 sm:px-6 max-w-[760px] w-full mx-auto pt-4 pb-8 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubpage(null)}
            aria-label={t(lang, "menu_back")}
            className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--accent)]"
          >
            <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          <h1 className="text-2xl font-extrabold text-[var(--ink)]">
            {t(lang, "menu_language_sub")}
          </h1>
        </div>

        <section className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] divide-y divide-[var(--line)] overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold">{t(lang, "menu_language")}</span>
            <div className="inline-flex rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-1 gap-1">
              <button
                type="button"
                onClick={() => onChangeLang?.("id")}
                aria-pressed={lang === "id"}
                className={`px-3 py-1.5 rounded-[7px] text-xs font-bold transition-colors ${
                  lang === "id"
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                Indonesia
              </button>
              <button
                type="button"
                onClick={() => onChangeLang?.("en")}
                aria-pressed={lang === "en"}
                className={`px-3 py-1.5 rounded-[7px] text-xs font-bold transition-colors ${
                  lang === "en"
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold">{t(lang, "menu_theme")}</span>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3.5 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink)]"
            >
              {theme === "dark" ? t(lang, "menu_theme_dark") : t(lang, "menu_theme_light")}
            </button>
          </div>

          {onToggleCvd && (
            <div className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
              <div>
                <span className="font-semibold block">{t(lang, "menu_cvd")}</span>
                <span className="text-xs text-[var(--muted)]">
                  {lang === "en"
                    ? "High-contrast colorblind-safe status palette"
                    : "Palet warna kontras aman + simbol bentuk status"}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleCvd}
                aria-pressed={cvdMode}
                className="px-3.5 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink)] shrink-0"
              >
                {cvdMode ? t(lang, "menu_cvd_on") : t(lang, "menu_cvd_off")}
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
            aria-label={t(lang, "menu_back")}
            className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--accent)]"
          >
            <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          <h1 className="text-2xl font-extrabold text-[var(--ink)]">
            {t(lang, "menu_radius")}
          </h1>
        </div>

        {/* Flexible Radius Slider + Numeric Input + Quick Presets */}
        <section className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="radius-number" className="text-sm font-bold text-[var(--ink)]">
              {t(lang, "menu_radius_custom")}
            </label>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                id="radius-number"
                type="number"
                min={10}
                max={500}
                step={5}
                value={radiusKm}
                onChange={(e) => onChangeRadius(e.target.value)}
                className="w-20 px-2.5 py-1.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-sm font-extrabold text-[var(--ink)] text-right tabular-nums"
              />
              <span className="text-xs font-bold text-[var(--muted)]">km</span>
            </div>
          </div>

          <input
            type="range"
            min={10}
            max={500}
            step={5}
            value={radiusKm}
            onChange={(e) => onChangeRadius(Number(e.target.value))}
            aria-label="Geser radius pemantauan"
            className="w-full accent-[var(--accent)] cursor-pointer"
          />

          <div className="flex flex-wrap gap-1.5">
            {RADIUS_PRESETS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRadius(r)}
                className={`px-3 py-1.5 min-h-[36px] rounded-[10px] border text-xs font-bold transition-colors ${
                  radiusKm === r
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--accent)]"
                }`}
              >
                {r} km
              </button>
            ))}
          </div>
        </section>

        {/* Active Location & Indonesia Search */}
        <section className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs gap-2">
            <div className="min-w-0">
              <span className="font-bold text-[var(--muted)]">
                {lang === "en" ? "Active location" : "Lokasi saat ini"}:{" "}
                <strong className="text-[var(--ink)]">{userLocation.label}</strong>
              </span>
              {userLocation.id === "gps" &&
                typeof userLocation.lat === "number" &&
                typeof userLocation.lng === "number" && (
                  <div className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                    {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                    {userLocation.accuracyM ? ` · ±${userLocation.accuracyM} m` : ""}
                  </div>
                )}
            </div>
            <button
              type="button"
              onClick={onUseGps}
              className="font-bold text-[var(--accent)] shrink-0"
            >
              {locationStatus === "detecting"
                ? lang === "en"
                  ? "Detecting..."
                  : "Mendeteksi..."
                : lang === "en"
                  ? "Use GPS"
                  : "Gunakan GPS"}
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

          <LocationSearchBox
            compact
            alwaysShowList
            placeholder={t(lang, "map_search_placeholder")}
            onSelectLocation={onChangeLocation}
          />
        </section>

        <p className="text-xs text-[var(--muted)] leading-relaxed">
          {t(lang, "menu_radius_note")}
        </p>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-4 pb-8 space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
          {t(lang, "menu_title")}
        </h1>
        <p className="text-xs text-[var(--muted)] mt-0.5">
          {t(lang, "menu_version_line")}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        {/* Pengaturan */}
        <section aria-label={t(lang, "menu_settings")} className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            {t(lang, "menu_settings")}
          </h2>
          <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] divide-y divide-[var(--line)] overflow-hidden">
            <div className="px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold">
              <span>{t(lang, "menu_language")}</span>
              <div className="inline-flex rounded-[9px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => onChangeLang?.("id")}
                  aria-pressed={lang === "id"}
                  className={`px-2.5 py-1 rounded-[7px] text-xs font-bold transition-colors ${
                    lang === "id"
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  ID
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang?.("en")}
                  aria-pressed={lang === "en"}
                  className={`px-2.5 py-1 rounded-[7px] text-xs font-bold transition-colors ${
                    lang === "en"
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
            >
              <span>{t(lang, "menu_theme")}</span>
              <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
                {theme === "dark" ? t(lang, "menu_theme_dark") : t(lang, "menu_theme_light")}
                <ChevronRight />
              </span>
            </button>

            {onToggleCvd && (
              <button
                type="button"
                onClick={onToggleCvd}
                aria-pressed={cvdMode}
                className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
              >
                <span>{t(lang, "menu_cvd")}</span>
                <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium">
                  {cvdMode ? t(lang, "menu_cvd_on") : t(lang, "menu_cvd_off")}
                  <ChevronRight />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNotifikasi}
              className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
            >
              <span>{t(lang, "menu_warnings")}</span>
              <ChevronRight />
            </button>

            <button
              type="button"
              onClick={() => setSubpage("radius")}
              className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
            >
              <span>{t(lang, "menu_radius_short")}</span>
              <span className="flex items-center gap-1.5 text-[var(--muted)] font-medium tabular-nums">
                {radiusKm} km
                <ChevronRight />
              </span>
            </button>
          </div>
        </section>

        {/* Tentang Aplikasi (4 distinct rows) */}
        <section aria-label={t(lang, "menu_about")} className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            {t(lang, "menu_about")}
          </h2>
          <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] divide-y divide-[var(--line)] overflow-hidden">
            <div className="px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold">
              <span>{t(lang, "menu_version")}</span>
              <span className="text-[var(--muted)] font-bold tabular-nums">2.0.0</span>
            </div>

            <button
              type="button"
              onClick={onOpenSystemModal}
              className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
            >
              <span>{t(lang, "menu_sources")}</span>
              <span className="flex items-center gap-1.5 text-[var(--muted)] text-xs font-medium">
                BMKG, USGS, Open-Meteo, PVMBG
                <ChevronRight />
              </span>
            </button>

            <a
              href="https://swarabumi-production.up.railway.app/docs"
              target="_blank"
              rel="noreferrer"
              className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
            >
              <span>{t(lang, "menu_api_docs")}</span>
              <ExternalLink size={16} className="text-[var(--muted)] shrink-0" aria-hidden="true" />
            </a>

            <a
              href="https://github.com/utsrale/SwaraBumi"
              target="_blank"
              rel="noreferrer"
              className="w-full px-4 min-h-[54px] py-2 flex items-center justify-between gap-3 text-sm font-semibold text-left hover:bg-[var(--surface-subtle)]/50"
            >
              <span>{t(lang, "menu_repo_license")}</span>
              <ExternalLink size={16} className="text-[var(--muted)] shrink-0" aria-hidden="true" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
