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

function getJakartaTimeLabel(occurredAt, fallbackText) {
  if (occurredAt) {
    const ms = Date.parse(occurredAt);
    if (Number.isFinite(ms)) {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(ms));
    }
  }
  const match = String(fallbackText || "").match(/(\d{1,2})[.:](\d{2})/);
  if (match) {
    return `${match[1].padStart(2, "0")}:${match[2]}`;
  }
  return "--:--";
}

function parseEventTimestamp(occurredAt, fallbackText, fallbackOrder = 0) {
  if (occurredAt) {
    const ms = Date.parse(occurredAt);
    if (Number.isFinite(ms)) return ms;
  }
  const timeMatch = String(fallbackText || "").match(/(\d{1,2})[.:](\d{2})/);
  const base = Date.UTC(2026, 11, 11, 0, 0, 0);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = Number(timeMatch[2]);
    const isYesterday = String(fallbackText || "").toLowerCase().includes("kemarin");
    const dayOffset = isYesterday ? -86400000 : 0;
    return base + dayOffset + (h - 7) * 3600000 + m * 60000;
  }
  return base - fallbackOrder * 60000;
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
      const sortTs = parseEventTimestamp(v.occurred_at, v.reported_at, idx);
      const distText =
        v.distanceKm != null ? `${formatDecimalId(v.distanceKm, 0)} km` : null;
      events.push({
        id: `gunung-${v.id}`,
        hazardType: "gunung_api",
        sortTs,
        timeLabel: getJakartaTimeLabel(v.occurred_at, v.reported_at),
        dateKey: getJakartaDateKey(sortTs),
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
      const sortTs = parseEventTimestamp(eq.occurred_at, eq.reported_at, idx + 20);
      const magStr = `M ${formatDecimalId(mag, 1)}`;
      const distText =
        scope === "sekitar" && eq.distanceKm != null
          ? `${formatDecimalId(eq.distanceKm, 0)} km dari Anda`
          : null;
      events.push({
        id: `gempa-${eq.id}`,
        hazardType: "gempa_bumi",
        sortTs,
        timeLabel: getJakartaTimeLabel(eq.occurred_at, eq.reported_at),
        dateKey: getJakartaDateKey(sortTs),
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
      const sortTs = parseEventTimestamp(
        tsunami.occurred_at,
        tsunami.last_updated_label,
        40
      );
      events.push({
        id: "tsunami-status",
        hazardType: "tsunami",
        sortTs,
        timeLabel: getJakartaTimeLabel(
          tsunami.occurred_at,
          tsunami.last_updated_label
        ),
        dateKey: getJakartaDateKey(sortTs),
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
      const sortTs = parseEventTimestamp(ls.occurred_at, ls.reported_at, idx + 60);
      const isHigh = String(ls.vulnerability_zone || "")
        .toLowerCase()
        .includes("tinggi");
      events.push({
        id: `longsor-${ls.id}`,
        hazardType: "gerakan_tanah",
        sortTs,
        timeLabel: getJakartaTimeLabel(ls.occurred_at, ls.reported_at),
        dateKey: getJakartaDateKey(sortTs),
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

  events.sort((a, b) => b.sortTs - a.sortTs);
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
