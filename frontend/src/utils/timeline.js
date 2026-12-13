import { formatDecimalId } from "./geo.js";

function getJakartaDateKey(ts) {
  if (!Number.isFinite(ts)) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ts));
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  return y && m && d ? `${y}-${m}-${d}` : null;
}

function extractDateOnlyKey(text) {
  const match = String(text || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function formatShortDateId(dateKey) {
  if (!dateKey) return "Aktif";
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function resolveEventTiming(occurredAt, fallbackText, fallbackOrder = 0) {
  if (occurredAt && /[T ]\d{2}:\d{2}/.test(String(occurredAt))) {
    const ms = Date.parse(occurredAt);
    if (Number.isFinite(ms)) {
      return {
        sortTs: ms,
        dateKey: getJakartaDateKey(ms),
        timeLabel: new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(ms)),
        hasTime: true,
      };
    }
  }

  const rawFallback = String(fallbackText || "");
  const timeMatch = rawFallback.match(/(\d{1,2})[.:](\d{2})/);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = Number(timeMatch[2]);
    const embeddedDate = rawFallback.match(/(\d{4})-(\d{2})-(\d{2})/);
    let sortTs;
    if (embeddedDate) {
      sortTs =
        Date.UTC(
          Number(embeddedDate[1]),
          Number(embeddedDate[2]) - 1,
          Number(embeddedDate[3]),
          0,
          0,
          0
        ) +
        (h - 7) * 3600000 +
        m * 60000;
    } else {
      const base = Date.UTC(2026, 11, 11, 0, 0, 0);
      const isYesterday = rawFallback.toLowerCase().includes("kemarin");
      const dayOffset = isYesterday ? -86400000 : 0;
      sortTs = base + dayOffset + (h - 7) * 3600000 + m * 60000;
    }
    return {
      sortTs,
      dateKey: getJakartaDateKey(sortTs),
      timeLabel: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
      hasTime: true,
    };
  }

  const dateOnlyKey =
    extractDateOnlyKey(occurredAt) || extractDateOnlyKey(fallbackText);
  if (dateOnlyKey) {
    const [y, m, d] = dateOnlyKey.split("-").map(Number);
    const sortTs = Date.UTC(y, m - 1, d, 0, 0, 0) - 7 * 3600000;
    return {
      sortTs,
      dateKey: dateOnlyKey,
      timeLabel: formatShortDateId(dateOnlyKey),
      hasTime: false,
    };
  }

  const fallbackTs = Date.UTC(2026, 11, 11, 0, 0, 0) - fallbackOrder * 60000;
  return {
    sortTs: fallbackTs,
    dateKey: getJakartaDateKey(fallbackTs),
    timeLabel: "Aktif",
    hasTime: false,
  };
}

function formatDateGroupLabel(dateKey, newestDateKey) {
  if (!dateKey) return "Terbaru";
  if (dateKey === newestDateKey) return "Hari ini";
  const [ny, nm, nd] = newestDateKey.split("-").map(Number);
  const newestUtc = Date.UTC(ny, nm - 1, nd);
  const [cy, cm, cd] = dateKey.split("-").map(Number);
  const currentUtc = Date.UTC(cy, cm - 1, cd);
  const diffDays = Math.round((newestUtc - currentUtc) / 86400000);
  if (diffDays === 1) return "Kemarin";

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(new Date(currentUtc));
}

export function buildHazardTimeline({
  volcanoes = [],
  earthquakes = [],
  tsunami = null,
  landslides = [],
  hazardFilter = "semua",
  scope = "nasional",
} = {}) {
  const events = [];
  const includeAll = hazardFilter === "semua";

  if (includeAll || hazardFilter === "gunung_api") {
    volcanoes.forEach((v, idx) => {
      const level = Number(v.level || 1);
      // Linimasa hanya menampilkan gunung api dengan aktivitas meningkat (Level II-IV).
      if (level < 2) return;
      const timing = resolveEventTiming(v.occurred_at, v.reported_at, idx);
      const distText =
        v.distanceKm != null ? `${formatDecimalId(v.distanceKm, 0)} km` : null;
      events.push({
        id: `gunung-${v.id}`,
        hazardType: "gunung_api",
        sortTs: timing.sortTs,
        hasTime: timing.hasTime,
        timeLabel: timing.timeLabel,
        dateKey: timing.dateKey,
        distanceKm: v.distanceKm ?? null,
        prominent: level >= 3,
        title: `Gunung ${v.name}`,
        compactTitle: `Gunung ${v.name}`,
        subtitle: [v.region, distText].filter(Boolean).join(", "),
        metaLabel: v.status_label || `Level ${level}`,
        level,
        raw: v,
      });
    });
  }

  if (includeAll || hazardFilter === "gempa_bumi") {
    earthquakes.forEach((eq, idx) => {
      const mag = Number(eq.magnitude || 0);
      const timing = resolveEventTiming(eq.occurred_at, eq.reported_at, idx + 20);
      const magStr = `M ${formatDecimalId(mag, 1)}`;
      const distText =
        scope === "sekitar" && eq.distanceKm != null
          ? `${formatDecimalId(eq.distanceKm, 0)} km dari Anda`
          : null;
      events.push({
        id: `gempa-${eq.id}`,
        hazardType: "gempa_bumi",
        sortTs: timing.sortTs,
        hasTime: timing.hasTime,
        timeLabel: timing.timeLabel,
        dateKey: timing.dateKey,
        distanceKm: eq.distanceKm ?? null,
        prominent: mag >= 5.0,
        title: `${magStr}, ${eq.location}`,
        compactTitle: `${magStr} ${eq.location}`,
        subtitle: `Kedalaman ${eq.depth_km} km, ${eq.tsunami_status}${distText ? ` (${distText})` : ""}`,
        metaLabel: eq.mmi || `Kedalaman ${eq.depth_km} km`,
        level: mag >= 5.0 ? 3 : 2,
        raw: eq,
      });
    });
  }

  if ((includeAll || hazardFilter === "tsunami") && tsunami) {
    const active = Number(tsunami.active_warnings || 0) > 0;
    if (active) {
      const timing = resolveEventTiming(
        tsunami.occurred_at,
        tsunami.last_updated_label,
        40
      );
      events.push({
        id: "tsunami-status",
        hazardType: "tsunami",
        sortTs: timing.sortTs,
        hasTime: timing.hasTime,
        timeLabel: timing.timeLabel,
        dateKey: timing.dateKey,
        distanceKm: null,
        prominent: true,
        title: tsunami.status_label || "Peringatan tsunami aktif",
        compactTitle: tsunami.status_label || "Peringatan tsunami aktif",
        subtitle: "Pembaruan resmi status tsunami PVMBG",
        metaLabel: "Peringatan aktif",
        level: 4,
        raw: tsunami,
      });
    }
  }

  if (includeAll || hazardFilter === "gerakan_tanah") {
    landslides.forEach((ls, idx) => {
      const timing = resolveEventTiming(ls.occurred_at, ls.reported_at, idx + 60);
      const isHigh = String(ls.vulnerability_zone || "")
        .toLowerCase()
        .includes("tinggi");
      events.push({
        id: `longsor-${ls.id}`,
        hazardType: "gerakan_tanah",
        sortTs: timing.sortTs,
        hasTime: timing.hasTime,
        timeLabel: timing.timeLabel,
        dateKey: timing.dateKey,
        distanceKm: ls.distanceKm ?? null,
        prominent: isHigh,
        title: ls.title,
        compactTitle: `${ls.title}, ${ls.location}`,
        subtitle: ls.location,
        metaLabel: isHigh ? "Kerentanan Tinggi" : "Gerakan tanah",
        level: isHigh ? 3 : 2,
        raw: ls,
      });
    });
  }

  events.sort((a, b) => {
    const dateCmp = (b.dateKey || "").localeCompare(a.dateKey || "");
    if (dateCmp !== 0) return dateCmp;
    if (a.hasTime && b.hasTime) return b.sortTs - a.sortTs;
    if (a.hasTime !== b.hasTime) return a.hasTime ? -1 : 1;
    if (b.level !== a.level) return b.level - a.level;
    const aHasDist = Number.isFinite(a.distanceKm);
    const bHasDist = Number.isFinite(b.distanceKm);
    if (aHasDist && bHasDist && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return a.title.localeCompare(b.title, "id");
  });
  if (events.length === 0) return [];

  const newestDateKey = events[0].dateKey;
  const groups = [];
  const groupMap = new Map();

  events.forEach((ev) => {
    const label = formatDateGroupLabel(ev.dateKey, newestDateKey);
    if (!groupMap.has(label)) {
      const grp = { dateGroup: label, items: [] };
      groupMap.set(label, grp);
      groups.push(grp);
    }
    groupMap.get(label).items.push(ev);
  });

  return groups;
}
