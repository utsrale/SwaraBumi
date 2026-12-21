import React from "react";
import { Info } from "lucide-react";
import { formatWibTimestamp } from "../utils/geo.js";

export default function ComplianceBanner({
  source,
  updatedAt,
  isStale,
  disclaimer,
  mockMode,
  onRefresh,
}) {
  const formattedTime = formatWibTimestamp(updatedAt);

  return (
    <div className="space-y-2.5">
      {isStale && (
        <div
          role="status"
          className="rounded-[10px] border border-[var(--status-2)] bg-[var(--gempa-bg)] p-3 flex items-center justify-between gap-3 text-xs text-[var(--gempa-ink)]"
        >
          <div>
            <div className="font-bold">Data ini sudah lama</div>
            <div>
              Terakhir diperbarui {formattedTime}. Status sekarang bisa sudah berbeda.
            </div>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="shrink-0 px-3 py-2 min-h-[36px] rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] font-bold text-xs"
            >
              Perbarui sekarang
            </button>
          )}
        </div>
      )}

      <aside
        aria-label="Sumber data dan catatan penting"
        className="rounded-[10px] border border-[var(--info-border)] bg-[var(--info-bg)] px-3 py-2.5 flex gap-2.5 items-start text-xs leading-relaxed text-[var(--info-ink)]"
      >
        <Info
          size={18}
          strokeWidth={2}
          aria-hidden="true"
          className="shrink-0 mt-0.5 text-[var(--info-accent)]"
        />
        <span>
          {mockMode ? "Data contoh. " : ""}
          Sumber: <strong>{source || "BMKG, USGS, Open-Meteo & PVMBG (Public/WMS)"}</strong>,{" "}
          {formattedTime}.{" "}
          {disclaimer ||
            "SwaraBumi v2 memadukan data terbuka BMKG, USGS, Open-Meteo, dan layanan publik/WMS PVMBG. Bukan kanal peringatan dini resmi instansi."}
        </span>
      </aside>
    </div>
  );
}
