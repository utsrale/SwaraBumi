import React from "react";

export function LoadingSkeleton({ label = "Memuat data terbuka BMKG, USGS, Open-Meteo & PVMBG..." }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="px-5 py-6 space-y-3"
    >
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="border-t border-[var(--line)] py-4 space-y-3">
        <div className="h-4 w-36 rounded bg-[var(--surface-subtle)]" />
        <div className="h-7 w-52 rounded bg-[var(--surface-subtle)]" />
        <div className="h-24 w-full rounded-[10px] bg-[var(--surface-subtle)]" />
      </div>
      <div className="border-t border-[var(--line)] py-4 space-y-3">
        <div className="h-4 w-44 rounded bg-[var(--surface-subtle)]" />
        <div className="h-12 w-full rounded-[10px] bg-[var(--surface-subtle)]" />
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry, onOpenPanduan }) {
  return (
    <div role="alert" className="px-5 py-6">
      <div className="border-y border-[var(--line)] py-4 space-y-4">
        <h2 className="text-lg font-extrabold text-[var(--ink)]">
          Data belum bisa dimuat
        </h2>
        <p className="text-sm text-[var(--muted)] leading-relaxed">
          {message ||
            "Periksa koneksi internetmu, lalu coba lagi. Kosong di sini bukan berarti tidak ada kejadian."}
        </p>
        <div className="flex flex-wrap gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="flex-1 px-4 py-2.5 min-h-[44px] rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] text-sm font-bold"
            >
              Coba lagi
            </button>
          )}
          {onOpenPanduan && (
            <button
              type="button"
              onClick={onOpenPanduan}
              className="flex-1 px-4 py-2.5 min-h-[44px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink)] text-sm font-bold"
            >
              Buka panduan siaga
            </button>
          )}
        </div>
        <p className="text-xs text-[var(--muted)]">
          Untuk info resmi langsung kunjungi{" "}
          <a
            href="https://www.bmkg.go.id"
            target="_blank"
            rel="noreferrer"
            className="underline font-bold text-[var(--ink)]"
          >
            bmkg.go.id
          </a>{" "}
          atau{" "}
          <a
            href="https://magma.esdm.go.id"
            target="_blank"
            rel="noreferrer"
            className="underline font-bold text-[var(--ink)]"
          >
            magma.esdm.go.id
          </a>
          . Darurat hubungi <strong>112</strong>.
        </p>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, actionLabel, onAction }) {
  return (
    <div className="border-y border-[var(--line)] py-5 text-left space-y-2.5">
      <h3 className="text-sm font-bold text-[var(--ink)]">{title}</h3>
      <p className="text-xs text-[var(--muted)] leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-3.5 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs font-bold text-[var(--ink)]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
