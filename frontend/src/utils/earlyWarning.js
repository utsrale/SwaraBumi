import { formatDecimalId, haversineKm } from "./geo.js";

export const DEFAULT_ALERT_PREFS = {
  lv2: false,
  lv3: true,
  volcano: true,
  quake: true,
  minQuakeMag: 5.0,
  tsunami: true,
  landslide: true,
  sound: true,
};

export const SIMULATION_SCENARIOS = [
  {
    id: "sim_volcano_awas",
    hazardType: "gunung_api",
    severity: "awas",
    isSimulation: true,
    title: "Gunung Merapi naik ke Level IV (Awas)",
    location: "DIY & Jawa Tengah",
    distanceKm: 28,
    summary:
      "Simulasi: Awan panas guguran berpotensi meluncur ke sektor selatan-barat daya hingga 7 km. Warga di KRB III diminta evakuasi menuju titik kumpul.",
    actionLabel: "Lihat Zona KRB",
    actionTarget: { tab: "peta", filter: "gunung_api", volcanoId: "MER" },
    guideTarget: "gunung",
    reportedAt: "Simulasi aktif",
  },
  {
    id: "sim_quake_tsunami",
    hazardType: "tsunami",
    severity: "awas",
    isSimulation: true,
    title: "Gempa M 6,8 & Potensi Tsunami Selatan Jawa",
    location: "Samudera Hindia Selatan DIY",
    distanceKm: 65,
    summary:
      "Simulasi: Guncangan kuat terasa di pesisir selatan. Jauhi pantai dan muara sungai, segera menuju dataran tinggi atau jalur evakuasi tsunami.",
    actionLabel: "Panduan Evakuasi",
    actionTarget: { tab: "panduan", guideId: "tsunami" },
    guideTarget: "tsunami",
    reportedAt: "Simulasi aktif",
  },
  {
    id: "sim_landslide",
    hazardType: "gerakan_tanah",
    severity: "siaga",
    isSimulation: true,
    title: "Gerakan Tanah Menengah-Tinggi di Lereng Kulon Progo",
    location: "Kulon Progo, DIY",
    distanceKm: 22,
    summary:
      "Simulasi: Hujan lebat berdurasi lama memicu potensi retakan lereng. Pantau tebing sekitar rumah dan bersiap mengungsi ke tempat datar.",
    actionLabel: "Lihat Peta Longsor",
    actionTarget: { tab: "peta", filter: "gerakan_tanah" },
    guideTarget: "tanah",
    reportedAt: "Simulasi aktif",
  },
];

const SEVERITY_RANK = {
  awas: 3,
  siaga: 2,
  waspada: 1,
};

function getClosestWatchedLocation(lat, lon, userLocation, savedLocations = []) {
  const candidates = [userLocation, ...(Array.isArray(savedLocations) ? savedLocations : [])].filter(
    (loc) => loc && typeof loc.lat === "number" && typeof loc.lng === "number"
  );
  let best = null;
  candidates.forEach((loc) => {
    const dist = haversineKm(loc.lat, loc.lng, lat, lon);
    if (dist !== null && (!best || dist < best.distanceKm)) {
      best = { distanceKm: dist, label: loc.label || "lokasi Anda" };
    }
  });
  return best;
}

export function evaluateEarlyWarnings({
  volcanoes = [],
  geohazards = null,
  userLocation = null,
  savedLocations = [],
  radiusKm = 100,
  prefs = DEFAULT_ALERT_PREFS,
  simulatedAlert = null,
} = {}) {
  const mergedPrefs = { ...DEFAULT_ALERT_PREFS, ...(prefs || {}) };
  const alerts = [];

  if (simulatedAlert) {
    alerts.push(simulatedAlert);
  }

  if (mergedPrefs.volcano && Array.isArray(volcanoes)) {
    volcanoes.forEach((v) => {
      const level = Number(v.level || 0);
      const closest = getClosestWatchedLocation(
        v.lat,
        v.lon,
        userLocation,
        savedLocations
      );
      const dist = closest ? closest.distanceKm : null;
      const matchedLabel = closest ? closest.label : null;
      const inRadius = dist !== null && dist <= radiusKm;

      if (level >= 4) {
        alerts.push({
          id: `volcano-${v.id}-lv4`,
          hazardType: "gunung_api",
          severity: "awas",
          isSimulation: false,
          title: `${v.name} berstatus Level IV (Awas)`,
          location: v.region || "Indonesia",
          distanceKm: dist,
          matchedLocationLabel: matchedLabel,
          summary:
            v.recommendation ||
            "Warga dan wisatawan dilarang beraktivitas di dalam zona bahaya resmi PVMBG.",
          actionLabel: "Lihat Zona KRB",
          actionTarget: { tab: "peta", filter: "gunung_api", volcanoId: v.id },
          guideTarget: "gunung",
          reportedAt: v.reported_at || "Terbaru",
        });
      } else if (level === 3 && mergedPrefs.lv3 && inRadius) {
        alerts.push({
          id: `volcano-${v.id}-lv3`,
          hazardType: "gunung_api",
          severity: "siaga",
          isSimulation: false,
          title: `${v.name} berstatus Level III (Siaga) dekat ${matchedLabel || "Anda"}`,
          location: v.region || "Indonesia",
          distanceKm: dist,
          matchedLocationLabel: matchedLabel,
          summary:
            v.recommendation ||
            "Patuhi batas jarak aman resmi PVMBG dan siapkan tas siaga keluarga.",
          actionLabel: "Lihat Zona KRB",
          actionTarget: { tab: "peta", filter: "gunung_api", volcanoId: v.id },
          guideTarget: "gunung",
          reportedAt: v.reported_at || "Terbaru",
        });
      } else if (level === 2 && mergedPrefs.lv2 && inRadius) {
        alerts.push({
          id: `volcano-${v.id}-lv2`,
          hazardType: "gunung_api",
          severity: "waspada",
          isSimulation: false,
          title: `${v.name} berstatus Level II (Waspada) dekat ${matchedLabel || "Anda"}`,
          location: v.region || "Indonesia",
          distanceKm: dist,
          matchedLocationLabel: matchedLabel,
          summary:
            v.recommendation ||
            "Hindari radius terlarang di sekitar kawah dan pantau pembaruan resmi.",
          actionLabel: "Lihat Zona KRB",
          actionTarget: { tab: "peta", filter: "gunung_api", volcanoId: v.id },
          guideTarget: "gunung",
          reportedAt: v.reported_at || "Terbaru",
        });
      }
    });
  }

  if (mergedPrefs.quake && Array.isArray(geohazards?.earthquakes)) {
    geohazards.earthquakes.forEach((eq) => {
      const mag = Number(eq.magnitude || 0);
      const closest = getClosestWatchedLocation(
        eq.lat,
        eq.lon,
        userLocation,
        savedLocations
      );
      const dist = closest ? closest.distanceKm : null;
      const matchedLabel = closest ? closest.label : null;
      const inRadius = dist !== null && dist <= radiusKm;
      if (mag >= mergedPrefs.minQuakeMag && inRadius) {
        alerts.push({
          id: `quake-${eq.id}`,
          hazardType: "gempa_bumi",
          severity: mag >= 6.0 ? "awas" : "siaga",
          isSimulation: false,
          title: `Gempa M ${formatDecimalId(mag, 1)} dekat ${matchedLabel || "Anda"}`,
          location: eq.location || "Indonesia",
          distanceKm: dist,
          matchedLocationLabel: matchedLabel,
          summary: `${eq.tsunami_status || "Pantau informasi gempa susulan."} Kedalaman ${eq.depth_km || "-"} km.`,
          actionLabel: "Lihat di Peta",
          actionTarget: { tab: "peta", filter: "gempa_bumi" },
          guideTarget: "gempa",
          reportedAt: eq.reported_at || "Terbaru",
        });
      }
    });
  }

  if (mergedPrefs.tsunami && geohazards?.tsunami) {
    const activeCount = Number(geohazards.tsunami.active_warnings || 0);
    const statusText = String(
      geohazards.tsunami.status_label || geohazards.tsunami.status || ""
    ).toLowerCase();
    const isActiveTsunami =
      activeCount > 0 ||
      (statusText &&
        !statusText.includes("tidak ada") &&
        !statusText.includes("aman") &&
        !statusText.includes("normal"));
    if (isActiveTsunami) {
      alerts.push({
        id: "tsunami-active",
        hazardType: "tsunami",
        severity: "awas",
        isSimulation: false,
        title: `Peringatan Tsunami: ${
          geohazards.tsunami.status_label ||
          geohazards.tsunami.status ||
          `${activeCount} gempa berpotensi tsunami`
        }`,
        location: "Pesisir Indonesia",
        distanceKm: null,
        summary:
          geohazards.tsunami.guidance ||
          geohazards.tsunami.note ||
          "Segera menjauh dari pantai dan menuju tempat tinggi yang aman.",
        actionLabel: "Panduan Tsunami",
        actionTarget: { tab: "panduan", guideId: "tsunami" },
        guideTarget: "tsunami",
        reportedAt:
          geohazards.tsunami.last_updated_label ||
          geohazards.tsunami.reported_at ||
          "Terbaru",
      });
    }
  }

  if (mergedPrefs.landslide && Array.isArray(geohazards?.landslides)) {
    geohazards.landslides.forEach((ls) => {
      const closest = getClosestWatchedLocation(
        ls.lat,
        ls.lon,
        userLocation,
        savedLocations
      );
      const dist = closest ? closest.distanceKm : null;
      const matchedLabel = closest ? closest.label : null;
      const inRadius = dist !== null && dist <= radiusKm;
      const moveLower = String(ls.movement_type || "").toLowerCase();
      const levelLower = String(ls.potential_level || "").toLowerCase();
      const isHighTrigger = moveLower
        ? moveLower.includes("pemicu tinggi")
        : levelLower.includes("tinggi") || levelLower.includes("menengah");
      if (inRadius && isHighTrigger) {
        alerts.push({
          id: `landslide-${ls.id}`,
          hazardType: "gerakan_tanah",
          severity:
            moveLower.includes("pemicu tinggi") ||
            (levelLower.includes("tinggi") && !levelLower.includes("menengah"))
              ? "awas"
              : "siaga",
          isSimulation: false,
          title: `Potensi ${ls.title || "Gerakan Tanah"} dekat ${matchedLabel || "Anda"}`,
          location: ls.location || ls.region || "Indonesia",
          distanceKm: dist,
          matchedLocationLabel: matchedLabel,
          summary:
            ls.recommendation ||
            "Waspadai retakan tanah dan aliran sungai saat hujan lebat berkepanjangan.",
          actionLabel: "Lihat Peta",
          actionTarget: { tab: "peta", filter: "gerakan_tanah" },
          guideTarget: "tanah",
          reportedAt: ls.reported_at || "Terbaru",
        });
      }
    });
  }

  return alerts.sort((a, b) => {
    if (Boolean(b.isSimulation) !== Boolean(a.isSimulation)) {
      return b.isSimulation ? 1 : -1;
    }
    const rankDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
    if (rankDiff !== 0) return rankDiff;
    return (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999);
  });
}

export function getHazardAlertSummary({
  volcanoes = [],
  geohazards = null,
  userLocation = null,
  radiusKm = 100,
  simulatedAlert = null,
} = {}) {
  const activeAlerts = evaluateEarlyWarnings({
    volcanoes,
    geohazards,
    userLocation,
    radiusKm,
    prefs: { ...DEFAULT_ALERT_PREFS, lv2: true },
    simulatedAlert,
  });

  const byType = (type) => {
    const matches = activeAlerts.filter((a) => a.hazardType === type);
    if (matches.length === 0) {
      return { status: "aman", label: "Tidak ada peringatan di radius Anda", count: 0 };
    }
    const top = matches[0];
    return {
      status: top.severity === "awas" ? "awas" : "siaga",
      label: top.title,
      count: matches.length,
    };
  };

  return [
    { id: "gunung_api", name: "Gunung api", ...byType("gunung_api") },
    { id: "gempa_bumi", name: "Gempa bumi", ...byType("gempa_bumi") },
    { id: "tsunami", name: "Tsunami", ...byType("tsunami") },
    { id: "gerakan_tanah", name: "Gerakan tanah", ...byType("gerakan_tanah") },
  ];
}

export function playAlertTone(severity = "siaga") {
  if (typeof window === "undefined") return false;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;
  try {
    const ctx = new AudioCtx();
    const freqs = severity === "awas" ? [880, 660, 880] : [740, 740];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.2;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.17);
    });
    return true;
  } catch {
    return false;
  }
}

export function sendBrowserNotification(alert) {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (window.Notification.permission !== "granted" || !alert) return false;
  try {
    const prefix = alert.isSimulation ? "[SIMULASI] " : "";
    new window.Notification(`${prefix}${alert.title}`, {
      body: `${alert.summary} (SwaraBumi: BMKG, USGS, Open-Meteo, PVMBG. Bukan kanal peringatan resmi instansi.)`,
      tag: alert.id,
    });
    return true;
  } catch {
    return false;
  }
}
