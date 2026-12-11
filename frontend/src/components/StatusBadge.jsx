import React from "react";

const LEVEL_STYLES = {
  1: {
    cls: "bg-[var(--status-1)] text-white",
    fallback: "Level I (Normal)",
    shape: "○",
  },
  2: {
    cls: "bg-[var(--status-2)] text-[var(--status-2-ink)]",
    fallback: "Level II (Waspada)",
    shape: "●",
  },
  3: {
    cls: "bg-[var(--status-3)] text-white",
    fallback: "Level III (Siaga)",
    shape: "◆",
  },
  4: {
    cls: "bg-[var(--status-4)] text-white",
    fallback: "Level IV (Awas)",
    shape: "▲",
  },
};

export default function StatusBadge({ level, label }) {
  const numericLevel = Number(level);
  const style = LEVEL_STYLES[numericLevel] || LEVEL_STYLES[1];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${style.cls}`}
    >
      <span aria-hidden="true">{style.shape}</span>
      <span>{label || style.fallback}</span>
    </span>
  );
}
