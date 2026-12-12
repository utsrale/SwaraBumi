import React from "react";

const TILE_STYLES = {
  gunung_api: "bg-[var(--accent-soft)] text-[var(--accent)]",
  gempa_bumi: "bg-[var(--gempa-bg)] text-[var(--gempa-ink)]",
  tsunami: "bg-[var(--tsunami-bg)] text-[var(--tsunami-ink)]",
  gerakan_tanah: "bg-[var(--longsor-bg)] text-[var(--longsor-ink)]",
};

function baseSvgProps(size, strokeWidth, className) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    className,
  };
}

export function VolcanoIcon({ size = 22, strokeWidth = 1.8, className = "" }) {
  return (
    <svg {...baseSvgProps(size, strokeWidth, className)}>
      <path
        d="M3 20 9.5 9.5h5L21 20Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="none"
      />
      <path d="M3 20 9.5 9.5c.8.8 1.6 1 2.5 1s1.7-.2 2.5-1L21 20Z" />
      <path d="M12 7.5V5" />
      <path d="M9.5 7.5C8.5 5.5 9.8 3.5 12 3.5s3.5 2 2.5 4" />
    </svg>
  );
}

export function EarthquakeIcon({ size = 22, strokeWidth = 1.8, className = "" }) {
  return (
    <svg {...baseSvgProps(size, strokeWidth, className)}>
      <path
        d="M3 16.5h7l1.5 2.8 1.8-4.3 1.2 1.5H21V20H3Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="none"
      />
      <path d="M3 16.5h7l1.5 2.8 1.8-4.3 1.2 1.5H21" />
      <circle cx="12" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
      <path d="M8.8 9.2a4.5 4.5 0 0 1 6.4 0" />
      <path d="M6.2 6.8a8.2 8.2 0 0 1 11.6 0" />
    </svg>
  );
}

export function TsunamiIcon({ size = 22, strokeWidth = 1.8, className = "" }) {
  return (
    <svg {...baseSvgProps(size, strokeWidth, className)}>
      <path
        d="M3 16.5c2.2-5 5.8-9.5 11.5-9.5 2.7 0 4.5 1.5 4.5 3.4 0 1.6-1.3 2.7-2.8 2.7-1.4 0-2.3-.9-2.2-2.1-2.5.4-4 2.4-3.8 5.5H3Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="none"
      />
      <path d="M3 16.5c2.2-5 5.8-9.5 11.5-9.5 2.7 0 4.5 1.5 4.5 3.4 0 1.6-1.3 2.7-2.8 2.7-1.4 0-2.3-.9-2.2-2.1-2.5.4-4 2.4-3.8 5.5" />
      <path d="M2.5 19.5c2 0 2.5-1.5 4.5-1.5s2.5 1.5 4.5 1.5 2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5" />
    </svg>
  );
}

export function LandslideIcon({ size = 22, strokeWidth = 1.8, className = "" }) {
  return (
    <svg {...baseSvgProps(size, strokeWidth, className)}>
      <path
        d="M3 7.5 16.5 19.5H3Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="none"
      />
      <path d="M3 7.5 16.5 19.5" />
      <path d="M3 19.5h18" />
      <circle cx="13.5" cy="9.5" r="2" fill="currentColor" fillOpacity="0.16" />
      <circle cx="18.2" cy="14.5" r="1.8" fill="currentColor" fillOpacity="0.16" />
      <path d="M9.5 6.5 12 8.7" />
      <path d="M15 11.5l1.6 1.5" />
    </svg>
  );
}

export function HazardIcon({
  type,
  size = 22,
  strokeWidth = 1.8,
  className = "",
}) {
  if (type === "gunung_api") {
    return (
      <VolcanoIcon size={size} strokeWidth={strokeWidth} className={className} />
    );
  }
  if (type === "gempa_bumi") {
    return (
      <EarthquakeIcon
        size={size}
        strokeWidth={strokeWidth}
        className={className}
      />
    );
  }
  if (type === "tsunami") {
    return (
      <TsunamiIcon size={size} strokeWidth={strokeWidth} className={className} />
    );
  }
  return (
    <LandslideIcon size={size} strokeWidth={strokeWidth} className={className} />
  );
}

export function HazardIconTile({ type }) {
  const tone = TILE_STYLES[type] || TILE_STYLES.gunung_api;
  return (
    <div
      className={`w-11 h-11 rounded-[10px] ${tone} flex items-center justify-center shrink-0`}
    >
      <HazardIcon type={type} size={22} strokeWidth={1.8} />
    </div>
  );
}
