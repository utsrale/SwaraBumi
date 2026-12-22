import { formatDecimalId } from "./geo.js";

const COMPASS_EN_TO_ID = {
  N: "Utara",
  S: "Selatan",
  E: "Timur",
  W: "Barat",
  NE: "Timur Laut",
  NW: "Barat Laut",
  SE: "Tenggara",
  SW: "Barat Daya",
  NNE: "Timur Laut",
  ENE: "Timur Laut",
  NNW: "Barat Laut",
  WNW: "Barat Laut",
  SSE: "Tenggara",
  ESE: "Tenggara",
  SSW: "Barat Daya",
  WSW: "Barat Daya",
};

const SEA_EN_TO_ID = [
  [/\bBanda Sea\b/gi, "Laut Banda"],
  [/\bMolucca Sea\b/gi, "Laut Maluku"],
  [/\bTimor Sea\b/gi, "Laut Timor"],
  [/\bCelebes Sea\b/gi, "Laut Sulawesi"],
  [/\bJava Sea\b/gi, "Laut Jawa"],
  [/\bFlores Sea\b/gi, "Laut Flores"],
  [/\bSeram Sea\b/gi, "Laut Seram"],
  [/\bSavu Sea\b/gi, "Laut Sawu"],
  [/\bHalmahera Sea\b/gi, "Laut Halmahera"],
  [/\bArafura Sea\b/gi, "Laut Arafura"],
  [/\bIndian Ocean\b/gi, "Samudra Hindia"],
  [/\bMinahassa Peninsula\b/gi, "Semenanjung Minahasa"],
];

function splitUpperCompound(token) {
  let out = token;
  const words = [
    "KEPULAUAN",
    "KABUPATEN",
    "TENGGARA",
    "SELATAN",
    "BAGIAN",
    "TENGAH",
    "TIMUR",
    "BARAT",
    "UTARA",
    "KOTA",
  ];
  for (const w of words) {
    out = out.replace(new RegExp(w, "g"), ` ${w} `);
  }
  return out
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatCleanLocation(raw) {
  let text = String(raw || "").trim().replace(/\s+/g, " ");
  if (!text) return "Wilayah Indonesia";

  // Remove verbose BMKG prefixes
  text = text
    .replace(/^pusat gempa berada di laut\s+/i, "Laut ")
    .replace(/^pusat gempa berada di darat\s+/i, "Darat ");

  // Translate USGS English direction phrases: "146 km WSW of Ternate, Indonesia"
  text = text.replace(
    /(\d+\s*km)\s+(NNE|NNW|SSE|SSW|ENE|ESE|WNW|WSW|NE|NW|SE|SW|N|S|E|W)\s+of\s+/gi,
    (_m, dist, dir) => `${dist} ${COMPASS_EN_TO_ID[dir.toUpperCase()] || dir} `
  );

  // Strip trailing ", Indonesia"
  text = text.replace(/,\s*Indonesia$/i, "").trim();

  // Split glued Indonesian compass directions
  text = text
    .replace(/BaratDaya/gi, "Barat Daya")
    .replace(/BaratLaut/gi, "Barat Laut")
    .replace(/TimurLaut/gi, "Timur Laut");

  // Translate common English sea/region names
  for (const [pattern, replacement] of SEA_EN_TO_ID) {
    text = text.replace(pattern, replacement);
  }

  // Format ALL-CAPS BMKG regency-province tokens e.g. SERAMBAGIANTIMUR-MALUKU
  text = text.replace(/\b([A-Z]{4,}(?:-[A-Z]{3,})*)\b/g, (match) => {
    return match
      .split("-")
      .map((part) => splitUpperCompound(part))
      .join(", ");
  });

  return text.replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ").trim();
}

function extractCleanFelt(mmi) {
  const s = String(mmi || "").trim();
  if (!s) return "";
  const lower = s.toLowerCase();
  if (
    lower.includes("data seismik global usgs") ||
    lower.includes("tidak dirasakan") ||
    lower.includes("tidak ada")
  ) {
    return "";
  }
  return s;
}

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
      const roman = ["I", "II", "III", "IV"][Math.min(4, Math.max(1, level)) - 1] || "I";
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
        displayTitle: `Gunung ${v.name}`,
        compactTitle: `Gunung ${v.name}`,
        subtitle: [v.region, distText, v.status_label].filter(Boolean).join(" · "),
        metaLabel: v.status_label || `Level ${level}`,
        badgeText: `Lv ${roman}`,
        badgeTone: level >= 4 ? "danger" : level === 3 ? "warn" : "info",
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
      const cleanLoc = formatCleanLocation(eq.location);
      const felt = extractCleanFelt(eq.mmi);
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
        title: `${magStr}, ${cleanLoc}`,
        displayTitle: cleanLoc,
        compactTitle: `${magStr} ${cleanLoc}`,
        subtitle: [
          `Kedalaman ${eq.depth_km} km`,
          eq.tsunami_status,
          felt ? `Dirasakan ${felt}` : "",
          distText,
        ]
          .filter(Boolean)
          .join(" · "),
        metaLabel: felt || `Kedalaman ${eq.depth_km} km`,
        badgeText: magStr,
        badgeTone: mag >= 6.0 ? "danger" : mag >= 5.0 ? "warn" : "info",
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
        displayTitle: tsunami.status_label || "Peringatan tsunami aktif",
        compactTitle: tsunami.status_label || "Peringatan tsunami aktif",
        subtitle: "Pantau informasi resmi BMKG & BPBD pesisir",
        metaLabel: "Peringatan aktif",
        badgeText: "Tsunami",
        badgeTone: "danger",
        level: 4,
        raw: tsunami,
      });
    }
  }

  if (includeAll || hazardFilter === "gerakan_tanah") {
    landslides.forEach((ls, idx) => {
      const timing = resolveEventTiming(ls.occurred_at, ls.reported_at, idx + 60);
      const isHigh =
        String(ls.vulnerability_zone || "").toLowerCase().includes("tinggi") ||
        String(ls.movement_type || "").toLowerCase().includes("pemicu tinggi");
      const cleanTitle = String(ls.location || ls.title || "Wilayah rawan longsor")
        .replace(/^Pantauan Pemicu Hujan\s*[—-]\s*/i, "")
        .trim();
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
        displayTitle: cleanTitle,
        compactTitle: `${cleanTitle}`,
        subtitle: [ls.impact || ls.vulnerability_zone].filter(Boolean).join(" · "),
        metaLabel: isHigh ? "Kerentanan Tinggi" : "Gerakan tanah",
        badgeText: "Longsor",
        badgeTone: isHigh ? "warn" : "info",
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
