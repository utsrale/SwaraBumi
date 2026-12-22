import React from "react";
import { formatDecimalId } from "../utils/geo.js";

const SEVERITY_STYLES = {
  awas: {
    bg: "bg-[var(--alert-awas-bg)]",
    badge: "bg-[var(--status-4)] text-white",
  },
  siaga: {
    bg: "bg-[var(--alert-siaga-bg)]",
    badge: "bg-[var(--status-3)] text-white",
  },
  waspada: {
    bg: "bg-[var(--alert-waspada-bg)]",
    badge: "bg-[var(--status-2)] text-[var(--status-2-ink)]",
  },
};

export default function EarlyWarningBanner({
  alert,
  totalCount = 0,
  onAction,
  onOpenCenter,
  onDismiss,
}) {
  if (!alert) return null;

  const tone = SEVERITY_STYLES[alert.severity] || SEVERITY_STYLES.siaga;
  const distText =
    alert.distanceKm !== null &&
    alert.distanceKm !== undefined &&
    alert.distanceKm > 0
      ? `Jarak sekitar ${formatDecimalId(alert.distanceKm, 0)} km dari ${alert.matchedLocationLabel || "lokasi Anda"}`
      : alert.location;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`w-full border-b border-[var(--line)] ${tone.bg}`}
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span
              className={`px-2 py-0.5 rounded-[10px] text-xs font-extrabold uppercase tracking-wide shrink-0 ${tone.badge}`}
            >
              {alert.isSimulation ? "Simulasi Uji" : "Peringatan Dini"}
            </span>
            <span className="text-sm font-extrabold text-[var(--ink)] leading-snug">
              {alert.title}
            </span>
            <span className="text-xs font-semibold text-[var(--muted)] tabular-nums">
              {distText}
              {totalCount > 1 ? ` (${totalCount} aktif)` : ""}
            </span>
          </div>

          <p className="text-xs text-[var(--muted)] leading-snug">
            {alert.isSimulation
              ? "Ini adalah simulasi uji lokal di perangkat Anda, bukan kejadian nyata dan bukan data/peringatan resmi PVMBG."
              : "Data terbuka BMKG, USGS, Open-Meteo & PVMBG (Public/WMS). Bukan kanal peringatan resmi instansi."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {onAction && (
            <button
              type="button"
              onClick={() => onAction(alert)}
              className="px-3 py-1.5 min-h-[36px] rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] text-xs font-bold hover:bg-[var(--accent-hover)]"
            >
              {alert.actionLabel || "Lihat detail"}
            </button>
          )}
          {onOpenCenter && (
            <button
              type="button"
              onClick={onOpenCenter}
              className="px-3 py-1.5 min-h-[36px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] text-xs font-bold hover:border-[var(--ink)]"
            >
              Atur Alarm
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={() => onDismiss(alert)}
              className="px-2.5 py-1.5 min-h-[36px] rounded-[10px] border border-[var(--line-strong)] bg-transparent text-[var(--ink)] text-xs font-semibold hover:bg-[var(--surface)]"
            >
              {alert.isSimulation ? "Hentikan Simulasi" : "Tutup"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
