import React, { useEffect, useRef, useState } from "react";
import { Bell, ChevronLeft, Volume2 } from "lucide-react";
import { playAlertTone } from "../utils/earlyWarning.js";
import { formatDecimalId } from "../utils/geo.js";
import { t } from "../utils/i18n.js";

const MAG_THRESHOLDS = [4.0, 4.5, 5.0, 5.5, 6.0];

export default function NotifikasiView({
  lang = "id",
  userLocation,
  radiusKm = 100,
  alertPrefs,
  onChangeAlertPrefs,
  onBack,
}) {
  const [notifPerm, setNotifPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported"
  );
  const [soundTestState, setSoundTestState] = useState("idle");
  const soundTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (soundTimerRef.current) clearTimeout(soundTimerRef.current);
    };
  }, []);

  async function handleTestSound() {
    if (soundTimerRef.current) clearTimeout(soundTimerRef.current);
    setSoundTestState("playing");
    const ok = await playAlertTone("awas");
    if (!ok) {
      setSoundTestState("blocked");
      return;
    }
    soundTimerRef.current = setTimeout(() => {
      setSoundTestState("played");
    }, 950);
  }

  async function handleRequestBrowserNotif() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPerm("unsupported");
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotifPerm(result);
    } catch {
      setNotifPerm("denied");
    }
  }

  function togglePref(key) {
    onChangeAlertPrefs({
      ...alertPrefs,
      [key]: !alertPrefs?.[key],
    });
  }

  function setMinQuakeMag(mag) {
    onChangeAlertPrefs({
      ...alertPrefs,
      minQuakeMag: mag,
    });
  }

  const currentMinMag = Number(alertPrefs?.minQuakeMag ?? 5.0);

  return (
    <div className="px-4 sm:px-6 pt-5 pb-12 max-w-[760px] w-full mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={lang === "en" ? "Back" : "Kembali"}
          className="w-10 h-10 rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--accent)]"
        >
          <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">
            {t(lang, "notif_title")}
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5 truncate">
            {t(lang, "notif_subtitle")} {userLocation?.label || "lokasi Anda"} ({radiusKm} km)
          </p>
        </div>
      </div>

      {/* Card 1: Notification & Sound Channels */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          {t(lang, "notif_channel_section")}
        </h2>

        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] divide-y divide-[var(--line)] overflow-hidden">
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 min-h-[58px]">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <Bell size={18} className="text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--ink)]">
                  {t(lang, "notif_browser_title")}
                </div>
                <div className="text-xs text-[var(--muted)] mt-0.5">
                  {notifPerm === "granted"
                    ? t(lang, "notif_browser_on")
                    : notifPerm === "denied"
                      ? t(lang, "notif_browser_denied")
                      : notifPerm === "unsupported"
                        ? t(lang, "notif_browser_unsupported")
                        : t(lang, "notif_browser_default")}
                </div>
              </div>
            </div>
            {notifPerm === "default" && (
              <button
                type="button"
                onClick={handleRequestBrowserNotif}
                className="px-3.5 py-2 min-h-[40px] rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-xs font-bold shrink-0"
              >
                {t(lang, "notif_browser_enable")}
              </button>
            )}
            {notifPerm === "granted" && (
              <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold shrink-0">
                {t(lang, "notif_browser_on")}
              </span>
            )}
          </div>

          <div className="px-4 py-3.5 space-y-2 min-h-[58px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-start gap-3 flex-1 min-w-[200px] cursor-pointer">
                <Volume2 size={18} className="text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-[var(--ink)]">
                    {t(lang, "notif_sound_title")}
                  </span>
                  <span className="block text-xs text-[var(--muted)] mt-0.5">
                    {t(lang, "notif_sound_desc")}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(alertPrefs?.sound)}
                  onChange={() => togglePref("sound")}
                  className="w-4 h-4 mt-1 accent-[var(--accent)] shrink-0"
                />
              </label>
              <button
                type="button"
                onClick={handleTestSound}
                disabled={soundTestState === "playing"}
                className="px-3 py-2 min-h-[38px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] disabled:opacity-60 text-xs font-bold text-[var(--ink)] shrink-0"
              >
                {soundTestState === "playing"
                  ? t(lang, "notif_sound_playing")
                  : t(lang, "notif_sound_test")}
              </button>
            </div>
            {(soundTestState === "played" || soundTestState === "blocked") && (
              <p
                className={`text-xs pl-7 ${
                  soundTestState === "blocked"
                    ? "text-[var(--danger)]"
                    : "text-[var(--muted)]"
                }`}
              >
                {soundTestState === "blocked"
                  ? t(lang, "notif_sound_blocked")
                  : t(lang, "notif_sound_played")}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Card 2: Hazard Alert Triggers */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          {t(lang, "notif_triggers_section")}
        </h2>

        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] divide-y divide-[var(--line)] overflow-hidden">
          {/* Earthquake + Magnitude Threshold Chips */}
          <div className="px-4 py-3.5 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm font-bold text-[var(--ink)]">
                {t(lang, "notif_quake_title")}
              </span>
              <input
                type="checkbox"
                checked={Boolean(alertPrefs?.quake)}
                onChange={() => togglePref("quake")}
                className="w-4 h-4 accent-[var(--accent)] shrink-0"
              />
            </label>

            {Boolean(alertPrefs?.quake) && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--muted)]">
                  {t(lang, "notif_quake_min_mag")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MAG_THRESHOLDS.map((mag) => {
                    const active = Math.abs(currentMinMag - mag) < 0.01;
                    return (
                      <button
                        key={mag}
                        type="button"
                        onClick={() => setMinQuakeMag(mag)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 min-h-[36px] rounded-[10px] border text-xs font-bold tabular-nums transition-colors ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                            : "border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--accent)]"
                        }`}
                      >
                        M {formatDecimalId(mag, 1)}+
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Tsunami */}
          <label className="px-4 py-3.5 flex items-center justify-between gap-3 min-h-[58px] cursor-pointer">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--ink)]">
                {t(lang, "notif_tsunami_title")}
              </span>
              <span className="block text-xs text-[var(--muted)] mt-0.5">
                {t(lang, "notif_tsunami_desc")}
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(alertPrefs?.tsunami)}
              onChange={() => togglePref("tsunami")}
              className="w-4 h-4 accent-[var(--accent)] shrink-0"
            />
          </label>

          {/* Heavy Rain & Landslide */}
          <label className="px-4 py-3.5 flex items-center justify-between gap-3 min-h-[58px] cursor-pointer">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--ink)]">
                {t(lang, "notif_rain_title")}
              </span>
              <span className="block text-xs text-[var(--muted)] mt-0.5">
                {t(lang, "notif_rain_desc")}
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(alertPrefs?.landslide)}
              onChange={() => togglePref("landslide")}
              className="w-4 h-4 accent-[var(--accent)] shrink-0"
            />
          </label>

          {/* Volcano (Optional Reference Catalog) */}
          <label className="px-4 py-3.5 flex items-center justify-between gap-3 min-h-[58px] cursor-pointer">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--ink)]">
                {t(lang, "notif_volcano_title")}
              </span>
              <span className="block text-xs text-[var(--muted)] mt-0.5">
                {t(lang, "notif_volcano_desc")}
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(alertPrefs?.volcano)}
              onChange={() => togglePref("volcano")}
              className="w-4 h-4 accent-[var(--accent)] shrink-0"
            />
          </label>
        </div>
      </section>

      {/* Honest Disclaimer */}
      <p className="text-xs text-[var(--muted)] leading-relaxed px-1">
        {t(lang, "notif_disclaimer")}
      </p>
    </div>
  );
}
