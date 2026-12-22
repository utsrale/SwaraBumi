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
  locationRisk = null,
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

  if (mergedPrefs.landslide) {
    if (locationRisk && userLocation) {
      const cityShort = String(userLocation.label || "Lokasi Anda").split(",")[0].trim();
      const rain7d = Number(locationRisk?.weather?.past_7d_rain_mm || 0);
      const rain3d = Number(locationRisk?.weather?.forecast_3d_rain_mm || 0);
      const floodHigh =
        Boolean(locationRisk?.flood?.available) &&
        locationRisk.flood.flood_level === "Tinggi";
      const heavyRain = rain7d >= 120 || rain3d >= 60;

      if (heavyRain || floodHigh) {
        const slug = String(userLocation.label || "loc")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
        const title =
          floodHigh && heavyRain
            ? `Hujan tinggi & debit sungai tinggi di ${cityShort}`
            : floodHigh
              ? `Debit sungai tinggi di sekitar ${cityShort}`
              : `Hujan tinggi & potensi longsor di ${cityShort}`;
        const summaryParts = [];
        if (heavyRain) {
          summaryParts.push(
            `Akumulasi hujan 7 hari ${formatDecimalId(rain7d, 0)} mm, prakiraan 3 hari ${formatDecimalId(rain3d, 0)} mm.`
          );
        }
        if (floodHigh) {
          summaryParts.push(
            `Debit sungai saat ini ${formatDecimalId(locationRisk.flood.current_discharge_m3s, 1)} m³/s (puncak 7 hari ${formatDecimalId(locationRisk.flood.forecast_7d_max_m3s, 1)} m³/s).`
          );
        }
        alerts.push({
          id: `local-hydromet-${slug}`,
          hazardType: "gerakan_tanah",
          severity: floodHigh || rain7d >= 150 || rain3d >= 80 ? "awas" : "siaga",
          isSimulation: false,
          title,
          location: userLocation.label || "Lokasi Anda",
          distanceKm: null,
          summary: `${summaryParts.join(" ")} Hindari lereng curam dan bantaran sungai saat hujan deras.`,
          actionLabel: "Lihat Peta",
          actionTarget: { tab: "peta", filter: "semua" },
          guideTarget: "tanah",
          reportedAt: "Terkini",
        });
      }
    } else if (Array.isArray(geohazards?.landslides)) {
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
          const cleanName = String(ls.title || ls.location || "Gerakan Tanah")
            .replace(/^Pantauan Pemicu Hujan\s*[—-]\s*/i, "")
            .trim();
          alerts.push({
            id: `landslide-${ls.id}`,
            hazardType: "gerakan_tanah",
            severity:
              moveLower.includes("pemicu tinggi") ||
              (levelLower.includes("tinggi") && !levelLower.includes("menengah"))
                ? "awas"
                : "siaga",
            isSimulation: false,
            title: `Potensi longsor di ${cleanName}`,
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

let sharedAudioCtx = null;

function getOrCreateAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockAlertAudio() {
  try {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore unlock failures on restricted devices
  }
}

function buildAlertWavDataUri(severity = "siaga") {
  const sampleRate = 22050;
  const freqs = severity === "awas" ? [880, 660, 880] : [784, 988];
  const noteDur = 0.24;
  const stepDur = 0.32;
  const totalDur = Math.max(0.1, (freqs.length - 1) * stepDur + noteDur + 0.06);
  const numSamples = Math.floor(sampleRate * totalDur);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  const peak = severity === "awas" ? 0.55 : 0.48;
  for (let i = 0; i < numSamples; i += 1) {
    const tSec = i / sampleRate;
    let sample = 0;
    for (let idx = 0; idx < freqs.length; idx += 1) {
      const start = 0.02 + idx * stepDur;
      const local = tSec - start;
      if (local >= 0 && local <= noteDur) {
        let env = 1;
        if (local < 0.015) env = local / 0.015;
        else if (local > 0.18) env = Math.max(0, 1 - (local - 0.18) / (noteDur - 0.18));
        const f = freqs[idx];
        const tri = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * local));
        const harmonic = 0.25 * Math.sin(2 * Math.PI * f * 2 * local);
        sample += (tri + harmonic) * 0.8 * peak * env;
      }
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${window.btoa(binary)}`;
}

export async function playAlertTone(severity = "siaga") {
  if (typeof window === "undefined") return false;
  const freqs = severity === "awas" ? [880, 660, 880] : [784, 988];
  const peak = severity === "awas" ? 0.42 : 0.38;

  try {
    const ctx = getOrCreateAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      if (ctx.state === "running") {
        const master = ctx.createGain();
        master.gain.value = 1.0;
        master.connect(ctx.destination);

        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const harm = ctx.createOscillator();
          const gain = ctx.createGain();
          const harmGain = ctx.createGain();

          osc.type = "triangle";
          osc.frequency.value = freq;
          harm.type = "sine";
          harm.frequency.value = freq * 2;
          harmGain.gain.value = 0.25;

          const start = ctx.currentTime + 0.02 + idx * 0.32;
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(peak, start + 0.015);
          gain.gain.setValueAtTime(peak, start + 0.18);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

          osc.connect(gain);
          harm.connect(harmGain);
          harmGain.connect(gain);
          gain.connect(master);

          osc.start(start);
          harm.start(start);
          osc.stop(start + 0.25);
          harm.stop(start + 0.25);
        });
        return true;
      }
    }
  } catch {
    // Fall through to HTML Audio WAV fallback
  }

  try {
    if (typeof window.Audio === "function") {
      const audio = new window.Audio(buildAlertWavDataUri(severity));
      audio.volume = 0.85;
      await audio.play();
      return true;
    }
  } catch {
    return false;
  }
  return false;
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
