import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Phone,
  Share2,
  ShieldAlert,
  Waves,
  Wind,
} from "lucide-react";
import ComplianceBanner from "../components/ComplianceBanner.jsx";
import EChartBox from "../components/EChartBox.jsx";
import { HazardIcon, HazardIconTile } from "../components/HazardIcons.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { EmptyState } from "../components/StateViews.jsx";
import {
  PRESET_CITIES,
  formatDecimalId,
  formatWibTimestamp,
  haversineKm,
} from "../utils/geo.js";
import {
  SECTOR_LABELS_ID,
  describeActivityLevel,
  describeLevelGuidance,
  getDominantWindDirection,
} from "../utils/citizenTranslate.js";
import { buildHazardTimeline } from "../utils/timeline.js";
import { t } from "../utils/i18n.js";

const RADIUS_OPTIONS = [25, 50, 100, 250, 500];

function sanitizeNoEmDash(text) {
  return String(text || "").replace(/\s*—\s*/g, ", ");
}

function describeRiskForCitizen(locationRisk) {
  const level = String(locationRisk?.risk_level || "").toLowerCase();
  if (level.includes("sangat tinggi")) {
    return {
      badgeText: "Siaga",
      shortNote: "Pantau arahan resmi BPBD dan siapkan evakuasi bila diperlukan.",
      dotClass: "bg-[var(--status-4)]",
    };
  }
  if (level.includes("tinggi")) {
    return {
      badgeText: "Waspada tinggi",
      shortNote: "Ada faktor bahaya aktif di sekitar wilayah ini. Tingkatkan kesiapsiagaan.",
      dotClass: "bg-[var(--status-3)]",
    };
  }
  if (level.includes("sedang")) {
    return {
      badgeText: "Waspada ringan",
      shortNote: "Kondisi umum cukup terkendali, namun tetap perhatikan cuaca dan sekitar.",
      dotClass: "bg-[var(--status-2)]",
    };
  }
  if (level.includes("rendah")) {
    return {
      badgeText: "Kondisi tenang",
      shortNote: "Tidak ada peningkatan bahaya menonjol di sekitar lokasi Anda saat ini.",
      dotClass: "bg-[var(--tsunami-hero)]",
    };
  }
  return {
    badgeText: "Sedang memeriksa",
    shortNote: "Memeriksa kondisi cuaca, gempa sekitar, dan jarak ke gunung api terdekat.",
    dotClass: "bg-[var(--status-1)]",
  };
}

function describeRainForCitizen(weather) {
  if (!weather) {
    return {
      label: "Memeriksa cuaca",
      sublabel: "Menghitung curah hujan sekitar",
      isHeavy: false,
    };
  }
  const past7 = Number(weather.past_7d_rain_mm || 0);
  const f3 = Number(weather.forecast_3d_rain_mm || 0);
  if (past7 >= 100 || f3 >= 40) {
    return {
      label: "Hujan tinggi",
      sublabel:
        f3 >= 40
          ? "3 hari ke depan berpotensi lebat"
          : "Tanah cukup jenuh air minggu ini",
      isHeavy: true,
    };
  }
  if (past7 >= 40 || f3 >= 15) {
    return {
      label: "Hujan sedang",
      sublabel: "3 hari ke depan hujan ringan hingga sedang",
      isHeavy: false,
    };
  }
  return {
    label: "Hujan ringan",
    sublabel: "3 hari ke depan relatif reda",
    isHeavy: false,
  };
}

function simplifyTopDriver(topDriver) {
  const lower = String(topDriver || "").toLowerCase();
  if (lower.includes("hujan") || lower.includes("longsor")) return "Utama: hujan deras";
  if (lower.includes("seismik") || lower.includes("gempa")) return "Utama: aktivitas gempa";
  if (lower.includes("krb") || lower.includes("zona")) return "Utama: zona rawan";
  if (lower.includes("gunung")) return "Utama: dekat gunung api";
  return "Pantauan multi-bahaya";
}

function buildDailyActions(locationRisk, nearestVolcano, activeTsunami, rainInfo) {
  if (activeTsunami > 0) {
    return [
      "Menjauh dari pantai dan area muara sungai menuju tempat tinggi.",
      "Ikuti sirene, pengumuman BPBD, dan jalur evakuasi tsunami setempat.",
      "Jangan kembali ke pesisir sebelum ada pernyataan aman dari BMKG.",
    ];
  }
  const driver = String(locationRisk?.brief?.top_driver || "").toLowerCase();
  if (rainInfo.isHeavy || driver.includes("hujan")) {
    const riverNote = nearestVolcano
      ? `Hindari bantaran sungai berhulu Gunung ${nearestVolcano.name} saat hujan deras di hulu.`
      : "Hindari bantaran sungai dan lereng curam saat hujan deras.";
    return [
      riverNote,
      "Periksa dinding rumah, talud, atau tanah sekitar dari retakan baru.",
      "Siapkan tas siaga berisi senter, obat pribadi, air minum, dan dokumen penting.",
    ];
  }
  if (driver.includes("seismik") || driver.includes("gempa")) {
    return [
      "Amankan lemari tinggi dan barang berat agar tidak jatuh saat guncangan.",
      "Kenali titik kumpul terbuka yang jauh dari bangunan rapuh dan tiang listrik.",
      "Simpan nomor darurat 112 dan pantau informasi resmi gempa susulan BMKG.",
    ];
  }
  const volcLine = nearestVolcano
    ? `Kenali jalur evakuasi di sekitar Gunung ${nearestVolcano.name} (${Math.round(nearestVolcano.distanceKm)} km).`
    : "Kenali jalur evakuasi dan titik kumpul terdekat dari rumah.";
  return [
    volcLine,
    "Siapkan masker, air minum, senter, dan obat pribadi dalam satu tas mudah dijangkau.",
    "Rujuk selalu kanal resmi BMKG, PVMBG, dan BPBD setempat untuk peringatan dini.",
  ];
}

function buildWhatsAppShareUrl({
  cityShort,
  statusLabel,
  rainLabel,
  tsunamiText,
  volcanoText,
  airQualityText,
  elevationText,
}) {
  const lines = [
    `Info Siaga SwaraBumi: ${cityShort}${elevationText ? ` (${elevationText})` : ""}`,
    `Kondisi: ${statusLabel}`,
    `Cuaca dan longsor: ${rainLabel}`,
    `Gempa dan tsunami: ${tsunamiText}`,
    airQualityText ? `Kualitas udara: ${airQualityText}` : "",
    volcanoText ? `Gunung terdekat: ${volcanoText}` : "",
    "Tetap waspada dan ikuti arahan resmi BMKG, PVMBG, atau BPBD setempat.",
    "Sumber: https://swarabumi.web.id",
  ].filter(Boolean);
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

function BackHeader({ title, subtitle, onBack }) {
  return (
    <div className="px-4 sm:px-6 pt-4 flex items-center gap-3 max-w-[820px] w-full mx-auto">
      <button
        type="button"
        onClick={onBack}
        aria-label="Kembali ke Beranda"
        className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--line-strong)]"
      >
        <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)] truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-[var(--muted)] truncate">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

export default function BerandaView({
  volcanoes,
  geohazards,
  selectedId,
  onSelectVolcano,
  analytics,
  userLocation,
  locationStatus,
  locationError = "",
  savedLocations = [],
  onChangeLocation,
  onAddSavedLocation,
  onRemoveSavedLocation,
  onUseGps,
  radiusKm,
  onChangeRadius,
  theme,
  complianceProps,
  onOpenPeta,
  onOpenPanduan,
  onOpenDiskusi,
  onOpenLab,
  locationRisk = null,
  spatialSummary = null,
  lang = "id",
}) {
  const [scope, setScope] = useState("nasional");
  const [subview, setSubview] = useState(null); // null | "daftar" | "gunung" | "gempa" | "tsunami" | "longsor"
  const [selectedQuake, setSelectedQuake] = useState(null);
  const [selectedLandslide, setSelectedLandslide] = useState(null);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("level");
  const [showLocDrawer, setShowLocDrawer] = useState(false);
  const [watchNickname, setWatchNickname] = useState("");
  const [watchCityId, setWatchCityId] = useState(PRESET_CITIES[2]?.id || PRESET_CITIES[0].id);

  const enrichedVolcanoes = useMemo(() => {
    return (volcanoes || []).map((v) => ({
      ...v,
      distanceKm: haversineKm(userLocation.lat, userLocation.lng, v.lat, v.lon),
    }));
  }, [volcanoes, userLocation]);

  const sortedVolcanoes = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = enrichedVolcanoes;
    if (scope === "sekitar" && subview !== "daftar") {
      list = list.filter(
        (v) => v.distanceKm !== null && v.distanceKm <= radiusKm
      );
    }
    if (q) {
      list = list.filter(
        (v) =>
          String(v.name || "").toLowerCase().includes(q) ||
          String(v.id || "").toLowerCase().includes(q) ||
          String(v.region || "").toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      if (sortBy === "terdekat") {
        return (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999);
      }
      if ((b.level || 0) !== (a.level || 0)) {
        return (b.level || 0) - (a.level || 0);
      }
      return String(a.name).localeCompare(String(b.name), "id");
    });
  }, [enrichedVolcanoes, scope, radiusKm, search, sortBy, subview]);

  const alertVolcanoes = useMemo(
    () => sortedVolcanoes.filter((v) => (v.level || 0) >= 3),
    [sortedVolcanoes]
  );

  const enrichedEarthquakes = useMemo(() => {
    const items = (geohazards?.earthquakes || []).map((eq) => ({
      ...eq,
      distanceKm: haversineKm(userLocation.lat, userLocation.lng, eq.lat, eq.lon),
    }));
    if (scope === "sekitar") {
      return items.filter(
        (eq) => eq.distanceKm !== null && eq.distanceKm <= radiusKm
      );
    }
    return items;
  }, [geohazards, userLocation, scope, radiusKm]);

  const enrichedLandslides = useMemo(() => {
    const items = (geohazards?.landslides || []).map((ls) => ({
      ...ls,
      distanceKm: haversineKm(userLocation.lat, userLocation.lng, ls.lat, ls.lon),
    }));
    if (scope === "sekitar") {
      return items.filter(
        (ls) => ls.distanceKm !== null && ls.distanceKm <= radiusKm
      );
    }
    return items;
  }, [geohazards, userLocation, scope, radiusKm]);

  const tsunamiInfo = geohazards?.tsunami || null;

  const nearbyAlert = useMemo(() => {
    return enrichedVolcanoes
      .filter(
        (v) => (v.level || 0) >= 2 && v.distanceKm !== null && v.distanceKm <= 100
      )
      .sort((a, b) => (b.level || 0) - (a.level || 0))[0];
  }, [enrichedVolcanoes]);

  const currentVolcano = useMemo(
    () => enrichedVolcanoes.find((v) => v.id === selectedId) || enrichedVolcanoes[0],
    [enrichedVolcanoes, selectedId]
  );

  const timelineGroups = useMemo(
    () =>
      buildHazardTimeline({
        volcanoes: sortedVolcanoes,
        earthquakes: enrichedEarthquakes,
        tsunami: tsunamiInfo,
        landslides: enrichedLandslides,
        hazardFilter: "semua",
        scope,
      }),
    [
      sortedVolcanoes,
      enrichedEarthquakes,
      tsunamiInfo,
      enrichedLandslides,
      scope,
    ]
  );

  const totalTimelineItems = useMemo(
    () => timelineGroups.reduce((acc, g) => acc + g.items.length, 0),
    [timelineGroups]
  );

  const nearestVolcano = useMemo(() => {
    return [...enrichedVolcanoes].sort(
      (a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999)
    )[0];
  }, [enrichedVolcanoes]);

  const nearestEarthquake = useMemo(() => {
    const withDist = (geohazards?.earthquakes || [])
      .map((eq) => ({
        ...eq,
        distanceKm: haversineKm(userLocation.lat, userLocation.lng, eq.lat, eq.lon),
      }))
      .filter((eq) => eq.distanceKm !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return withDist[0] || null;
  }, [geohazards, userLocation.lat, userLocation.lng]);

  const activeTsunamiCount = Number(tsunamiInfo?.active_warnings || 0);
  const citizenStatus = useMemo(
    () => describeRiskForCitizen(locationRisk),
    [locationRisk]
  );
  const rainInfo = useMemo(
    () => describeRainForCitizen(locationRisk?.weather),
    [locationRisk]
  );
  const dailyActions = useMemo(
    () =>
      buildDailyActions(
        locationRisk,
        nearestVolcano,
        activeTsunamiCount,
        rainInfo
      ),
    [locationRisk, nearestVolcano, activeTsunamiCount, rainInfo]
  );

  const cityShort = (userLocation?.label || "Lokasi Anda").split(",")[0];
  const heroGuidance = useMemo(() => {
    if (activeTsunamiCount > 0) {
      return `Ada ${activeTsunamiCount} peringatan tsunami aktif. Segera menjauh dari pantai dan ikuti arahan resmi BMKG atau BPBD setempat.`;
    }
    const dominantSector = locationRisk?.weather?.dominant_wind_sector;
    const windText =
      dominantSector && SECTOR_LABELS_ID[dominantSector]
        ? ` dengan arah angin dominan menuju ${SECTOR_LABELS_ID[dominantSector]}`
        : "";
    if (rainInfo.isHeavy) {
      const volcPart = nearestVolcano
        ? ` Gunung terdekat adalah ${nearestVolcano.name} (${Math.round(nearestVolcano.distanceKm)} km)${windText}.`
        : "";
      return `Curah hujan di sekitar ${cityShort} tergolong tinggi minggu ini (${rainInfo.sublabel.toLowerCase()}). Hindari lereng curam dan bantaran sungai saat hujan deras.${volcPart}`;
    }
    if (nearestVolcano) {
      return `${citizenStatus.shortNote} Gunung api terdekat adalah ${nearestVolcano.name} berjarak ${Math.round(nearestVolcano.distanceKm)} km${windText}.`;
    }
    return citizenStatus.shortNote;
  }, [
    activeTsunamiCount,
    locationRisk?.weather?.dominant_wind_sector,
    rainInfo,
    cityShort,
    nearestVolcano,
    citizenStatus.shortNote,
  ]);

  const whatsAppShareUrl = useMemo(() => {
    const aq = locationRisk?.air_quality;
    const terrain = locationRisk?.terrain;
    const airQualityText = aq?.available
      ? `${aq.aqi_category} (AQI ${aq.us_aqi}, PM10 ${formatDecimalId(aq.pm10, 1)})`
      : "";
    const elevationText = terrain?.available
      ? `${formatDecimalId(terrain.elevation_m, 0)} mdpl`
      : "";
    return buildWhatsAppShareUrl({
      cityShort,
      statusLabel: citizenStatus.badgeText,
      rainLabel: `${rainInfo.label} (${rainInfo.sublabel.toLowerCase()})`,
      tsunamiText:
        activeTsunamiCount > 0
          ? `${activeTsunamiCount} peringatan tsunami aktif`
          : nearestEarthquake
            ? `Aman tsunami, gempa terdekat ${Math.round(nearestEarthquake.distanceKm)} km (M ${formatDecimalId(nearestEarthquake.magnitude, 1)})`
            : "Aman tsunami",
      volcanoText: nearestVolcano
        ? `${nearestVolcano.name}, ${Math.round(nearestVolcano.distanceKm)} km`
        : "",
      airQualityText,
      elevationText,
    });
  }, [
    cityShort,
    citizenStatus.badgeText,
    rainInfo,
    activeTsunamiCount,
    nearestEarthquake,
    nearestVolcano,
    locationRisk?.air_quality,
    locationRisk?.terrain,
  ]);

  const hazardSummary = useMemo(() => {
    const dominantSector = locationRisk?.weather?.dominant_wind_sector;
    const windLabel = dominantSector && SECTOR_LABELS_ID[dominantSector]
      ? `Angin menuju ${SECTOR_LABELS_ID[dominantSector]}`
      : "Arah angin terpantau normal";
    const aq = locationRisk?.air_quality;
    const terrain = locationRisk?.terrain;
    const flood = locationRisk?.flood;

    const elevShort = terrain?.available
      ? `${formatDecimalId(terrain.elevation_m, 0)} mdpl`
      : "";
    const slopeShort = terrain?.available
      ? `Lereng ${terrain.slope_class?.toLowerCase()} ${formatDecimalId(terrain.slope_deg, 1)}°`
      : "";

    return [
      {
        id: "kondisi_lokasi",
        label: t(lang, "card_condition"),
        value: citizenStatus.badgeText,
        sublabel: elevShort
          ? `${simplifyTopDriver(locationRisk?.brief?.top_driver)} · ${elevShort}`
          : simplifyTopDriver(locationRisk?.brief?.top_driver),
        onClick: () => onOpenPeta("semua"),
      },
      {
        id: "gempa_bumi",
        label: t(lang, "card_quake"),
        value:
          activeTsunamiCount > 0
            ? `${activeTsunamiCount} peringatan tsunami`
            : t(lang, "tsunami_safe"),
        sublabel: nearestEarthquake
          ? `Terdekat ${Math.round(nearestEarthquake.distanceKm)} km (M ${formatDecimalId(nearestEarthquake.magnitude, 1)})${terrain?.coastal_lowland ? " · Dataran rendah" : ""}`
          : `${enrichedEarthquakes.length} gempa tercatat${terrain?.coastal_lowland ? " · Dataran rendah" : ""}`,
        onClick: () => {
          const target = nearestEarthquake || enrichedEarthquakes[0];
          if (target) {
            setSelectedQuake(target);
            setSubview("gempa");
          }
        },
      },
      {
        id: "gerakan_tanah",
        label: t(lang, "card_weather"),
        value: rainInfo.label,
        sublabel: slopeShort ? `${rainInfo.sublabel} · ${slopeShort}` : rainInfo.sublabel,
        onClick: () => {
          if (enrichedLandslides[0]) {
            setSelectedLandslide(enrichedLandslides[0]);
            setSubview("longsor");
          }
        },
      },
      {
        id: "gunung_api",
        label: t(lang, "card_volcano"),
        value: nearestVolcano
          ? `${nearestVolcano.name}, ${Math.round(nearestVolcano.distanceKm)} km`
          : `${enrichedVolcanoes.length} gunung`,
        sublabel: windLabel,
        onClick: () => {
          if (nearestVolcano) {
            onSelectVolcano(nearestVolcano.id);
            setSubview("gunung");
          } else {
            setSubview("daftar");
          }
        },
      },
      {
        id: "kualitas_udara",
        label: t(lang, "card_air_quality"),
        value: aq?.available ? aq.aqi_category : lang === "en" ? "Loading..." : "Memeriksa...",
        sublabel: aq?.available
          ? `AQI ${aq.us_aqi} · PM10 ${formatDecimalId(aq.pm10, 1)} · SO₂ ${formatDecimalId(aq.sulphur_dioxide, 1)}`
          : lang === "en"
            ? "PM2.5, PM10 & sulfur data"
            : "Pantauan PM2.5, PM10 & SO₂",
        onClick: () => onOpenLab?.(),
      },
      {
        id: "debit_sungai",
        label: t(lang, "card_river_flood"),
        value: flood?.available
          ? flood.flood_level
          : lang === "en"
            ? "Loading..."
            : "Memeriksa...",
        sublabel: flood?.available
          ? `${formatDecimalId(flood.current_discharge_m3s, 1)} m³/s · Puncak 7h ${formatDecimalId(flood.forecast_7d_max_m3s, 1)} m³/s`
          : lang === "en"
            ? "Copernicus GloFAS river flow"
            : "Debit sungai Copernicus GloFAS",
        onClick: () => onOpenPeta("semua"),
      },
    ];
  }, [
    lang,
    locationRisk,
    citizenStatus.badgeText,
    activeTsunamiCount,
    nearestEarthquake,
    enrichedEarthquakes,
    rainInfo,
    enrichedLandslides,
    nearestVolcano,
    enrichedVolcanoes.length,
    onOpenPeta,
    onOpenLab,
    onSelectVolcano,
  ]);

  const chartColors = useMemo(() => {
    const read = (name, fallback) => {
      if (typeof window === "undefined") return fallback;
      const val = getComputedStyle(document.documentElement)
        .getPropertyValue(name)
        .trim();
      return val || fallback;
    };
    return {
      muted: read("--muted", "currentColor"),
      line: read("--line", "currentColor"),
      accent: read("--accent", "currentColor"),
      awas: read("--status-4", "currentColor"),
      ink: read("--ink", "currentColor"),
    };
  }, [theme]);

  const formatShortDateId = (raw, idx) => {
    const match = typeof raw === "string" ? raw.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
    if (!match) return `Hari ${idx + 1}`;
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthName = months[Number(match[2]) - 1];
    return monthName ? `${Number(match[3])} ${monthName}` : `Hari ${idx + 1}`;
  };

  const formatFullDateId = (raw, idx) => {
    const match = typeof raw === "string" ? raw.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
    if (!match) return `Hari ${idx + 1}`;
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthName = months[Number(match[2]) - 1];
    return monthName ? `${Number(match[3])} ${monthName} ${match[1]}` : `Hari ${idx + 1}`;
  };

  const trendOption = useMemo(() => {
    const cc = analytics?.analytics?.control_chart;
    const ewmaSeries = cc?.ewma_series || [];
    const rawSeries = cc?.raw_series || [];
    const dates = cc?.dates || [];
    const ucl = cc?.ucl;
    const labels = ewmaSeries.map((_, idx) => formatShortDateId(dates[idx], idx));
    const maxVal = Math.max(0, ...ewmaSeries, ...rawSeries, ucl ?? 0);
    const yMax = maxVal > 0 ? Math.ceil((maxVal * 1.15) / 5) * 5 : undefined;

    return {
      backgroundColor: "transparent",
      legend: {
        top: 0,
        left: 0,
        textStyle: { color: chartColors.muted, fontSize: 11 },
        itemWidth: 12,
        itemHeight: 8,
      },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          if (!Array.isArray(params) || params.length === 0) return "";
          const idx = params[0].dataIndex ?? 0;
          const title = formatFullDateId(dates[idx], idx);
          const lines = [`<div style="font-weight:700;margin-bottom:4px">${title}</div>`];
          const rawVal = rawSeries[idx];
          if (rawVal != null) {
            lines.push(
              `<div>Gempa Harian: <b>${Math.round(rawVal).toLocaleString("id-ID")} kejadian</b></div>`
            );
          }
          const ewmaVal = ewmaSeries[idx];
          if (ewmaVal != null) {
            lines.push(
              `<div>Tren EWMA: <b>${formatDecimalId(ewmaVal)} kejadian/hari</b></div>`
            );
          }
          if (ucl != null) {
            lines.push(
              `<div style="color:${chartColors.awas}">Batas Biasa (UCL): <b>${formatDecimalId(ucl)} kejadian/hari</b></div>`
            );
          }
          return lines.join("");
        },
      },
      grid: { left: 46, right: 98, top: 40, bottom: 28 },
      xAxis: {
        type: "category",
        data: labels,
        axisLabel: { color: chartColors.muted, fontSize: 11 },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: yMax,
        name: "Kejadian/hari",
        nameTextStyle: { color: chartColors.muted, fontSize: 11, align: "left" },
        axisLabel: { color: chartColors.muted, fontSize: 12 },
        splitLine: { lineStyle: { color: chartColors.line } },
      },
      series: [
        {
          name: "Gempa Harian",
          type: "bar",
          data: rawSeries,
          barMaxWidth: 16,
          itemStyle: {
            color: chartColors.accent,
            opacity: 0.22,
            borderRadius: [4, 4, 0, 0],
          },
        },
        {
          name: "Tren EWMA",
          type: "line",
          smooth: true,
          data: ewmaSeries,
          lineStyle: { color: chartColors.accent, width: 2.5 },
          itemStyle: { color: chartColors.accent },
          markLine: {
            silent: true,
            symbol: "none",
            data:
              ucl != null
                ? [
                    {
                      yAxis: ucl,
                      name: "Batas Biasa",
                      lineStyle: { color: chartColors.awas, type: "dashed" },
                      label: {
                        formatter: () => `Batas Biasa (${formatDecimalId(ucl)})`,
                        color: chartColors.awas,
                        fontSize: 11,
                      },
                    },
                  ]
                : [],
          },
        },
      ],
    };
  }, [analytics, chartColors]);

  const windRoseOption = useMemo(() => {
    const sectors = analytics?.analytics?.wind_rose?.sectors || {};
    const keys = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const values = keys.map((k) => sectors[k] || 0);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "item" },
      polar: { radius: "62%" },
      angleAxis: {
        type: "category",
        data: keys.map((k) => SECTOR_LABELS_ID[k]),
        startAngle: 90,
        axisLabel: { color: chartColors.muted, fontSize: 12, margin: 10 },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      radiusAxis: {
        splitNumber: 3,
        axisLabel: { color: chartColors.muted, fontSize: 12, margin: 4 },
        splitLine: { lineStyle: { color: chartColors.line } },
      },
      series: [
        {
          type: "bar",
          coordinateSystem: "polar",
          data: values,
          itemStyle: { color: chartColors.accent },
        },
      ],
    };
  }, [analytics, chartColors]);

  // Subview: 03_daftar_gunung_api
  if (subview === "daftar") {
    return (
      <div className="pb-8 space-y-4">
        <BackHeader
          title="Gunung api"
          subtitle="Katalog referensi gunung api aktif + data seismik terbuka"
          onBack={() => setSubview(null)}
        />
        <div className="px-4 sm:px-6 max-w-[820px] w-full mx-auto space-y-3.5">
          <label htmlFor="daftar-gunung-search" className="sr-only">
            Cari gunung api
          </label>
          <input
            id="daftar-gunung-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama gunung atau wilayah..."
            className="w-full px-3.5 py-2.5 min-h-[44px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSortBy("level")}
              className={`flex-1 py-2 min-h-[40px] rounded-[10px] border text-xs font-bold ${
                sortBy === "level"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                  : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)]"
              }`}
            >
              Level tertinggi
            </button>
            <button
              type="button"
              onClick={() => setSortBy("terdekat")}
              className={`flex-1 py-2 min-h-[40px] rounded-[10px] border text-xs font-bold ${
                sortBy === "terdekat"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                  : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)]"
              }`}
            >
              Terdekat
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 border-y border-[var(--line)] divide-y divide-[var(--line)]">
            {sortedVolcanoes.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onSelectVolcano(v.id);
                  setSubview("gunung");
                }}
                className="w-full text-left py-3.5 px-2 flex items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-base font-bold text-[var(--ink)] truncate">
                    {v.name}
                  </div>
                  <div className="text-xs text-[var(--muted)] truncate">
                    {v.region || v.id}
                    {v.distanceKm != null
                      ? `, ${formatDecimalId(v.distanceKm, 0)} km dari lokasi aktif`
                      : ""}
                  </div>
                </div>
                <StatusBadge level={v.level} label={v.status_label} />
              </button>
            ))}
          </div>

          <ComplianceBanner {...complianceProps} />
        </div>
      </div>
    );
  }

  // Subview: 04_detail_gunung_api
  if (subview === "gunung" && currentVolcano) {
    const zscore = analytics?.analytics?.zscore_percentile;
    const km = analytics?.analytics?.kaplan_meier;
    const wind = analytics?.analytics?.wind_rose;
    const vona = analytics?.analytics?.vona_distribution;
    const activity = describeActivityLevel(zscore?.z_score);
    const dominantWind = getDominantWindDirection(wind);
    const guidance = describeLevelGuidance(currentVolcano.level);

    return (
      <div className="pb-8 space-y-4">
        <BackHeader
          title={currentVolcano.name}
          subtitle={`Gunung api, ${currentVolcano.region || currentVolcano.id}`}
          onBack={() => setSubview(null)}
        />
        <div className="px-4 sm:px-6 max-w-[820px] w-full mx-auto space-y-4">
          {/* Official MAGMA Status Section */}
          <section className="border-y border-[var(--line)] py-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <span className="font-bold uppercase tracking-wider">
                Level referensi katalog (bukan live MAGMA v2)
              </span>
              <span className="font-mono">{currentVolcano.reported_at || "-"}</span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-[20px] bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center text-2xl font-extrabold">
                {["I", "II", "III", "IV"][(currentVolcano.level || 1) - 1] || "I"}
              </div>
              <div className="space-y-1">
                <StatusBadge
                  level={currentVolcano.level}
                  label={currentVolcano.status_label}
                />
                <div className="text-xs text-[var(--muted)]">
                  {currentVolcano.distanceKm != null
                    ? `${formatDecimalId(currentVolcano.distanceKm, 1)} km dari ${userLocation.label}`
                    : `Koordinat ${currentVolcano.lat}, ${currentVolcano.lon}`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-1 text-center text-xs font-bold">
              {[
                { lv: 1, label: "Normal" },
                { lv: 2, label: "Waspada" },
                { lv: 3, label: "Siaga" },
                { lv: 4, label: "Awas" },
              ].map((item) => {
                const active = Number(currentVolcano.level) === item.lv;
                return (
                  <div
                    key={item.lv}
                    className={`py-2 px-1 rounded-[10px] ${
                      active
                        ? "bg-[var(--ink)] text-[var(--surface)]"
                        : "bg-[var(--canvas)] text-[var(--muted)]"
                    }`}
                  >
                    {item.label}
                  </div>
                );
              })}
            </div>

            <p className="text-xs font-medium text-[var(--ink)] bg-[var(--canvas)] rounded-[10px] p-3">
              {guidance}
            </p>
          </section>

          {/* Plain-Language Pattern Comparison */}
          <section className="border-b border-[var(--line)] py-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Kondisi hari ini vs kebiasaan gunung
            </div>
            <h2 className="text-lg font-extrabold text-[var(--ink)] leading-snug">
              {activity.label}
            </h2>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              {activity.description}
            </p>

            {analytics?.analytics?.control_chart?.ewma_series?.length > 0 && (
              <div className="pt-1">
                <EChartBox option={trendOption} height={225} />
              </div>
            )}

            <p className="text-xs text-[var(--muted)]">
              Batang menunjukkan jumlah gempa vulkanik harian (bulat), garis gelap menunjukkan tren rata-rata tertimbang (EWMA), dan garis putus-putus merah adalah batas biasa (UCL) dalam {zscore?.sample_size ?? 0} hari terakhir. Bukan prakiraan dan bukan pengganti status resmi PVMBG.
            </p>
          </section>

          {/* Wind Direction & Past Duration in Everyday Language */}
          <section className="border-b border-[var(--line)] py-4 space-y-3">
            <h2 className="text-sm font-extrabold text-[var(--ink)]">
              Arah sebaran abu &amp; riwayat status
            </h2>
            {dominantWind ? (
              <>
                <p className="text-xs text-[var(--ink)]">
                  {vona?.mean_ash_height_m > 0 ? (
                    <>
                      Angin paling sering membawa abu ke arah{" "}
                      <strong>{dominantWind.label}</strong> dengan rata-rata
                      tinggi kolom abu{" "}
                      {formatDecimalId(vona.mean_ash_height_m, 0)} meter.
                    </>
                  ) : (
                    <>
                      Arah angin harian tercatat paling sering menuju{" "}
                      <strong>{dominantWind.label}</strong> (berdasarkan laporan
                      klimatologi PVMBG; belum ada laporan awan abu VONA).
                    </>
                  )}
                </p>
                {wind?.sectors && Object.keys(wind.sectors).length > 0 && (
                  <EChartBox option={windRoseOption} height={220} />
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                Belum ada laporan arah sebaran abu terbaru untuk gunung ini.
              </p>
            )}

            <div className="rounded-[10px] bg-[var(--canvas)] p-3 text-xs text-[var(--ink)]">
              {km?.median_duration_days != null
                ? `Pada catatan sebelumnya, status serupa bertahan sekitar ${formatDecimalId(
                    km.median_duration_days,
                    0
                  )} hari. Gambaran masa lalu, bukan perkiraan durasi saat ini.`
                : "Catatan lama perubahan status masa lalu belum mencukupi."}
            </div>
          </section>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onOpenPeta("gunung_api")}
              className="flex-1 min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] text-sm font-bold"
            >
              Lihat Peta KRB
            </button>
            <button
              type="button"
              onClick={() => onOpenDiskusi(currentVolcano.id)}
              className="flex-1 min-h-[44px] px-4 rounded-[10px] bg-[var(--surface)] border border-[var(--line-strong)] text-[var(--ink)] text-sm font-bold"
            >
              Diskusi Wilayah
            </button>
          </div>

          <ComplianceBanner {...complianceProps} />
        </div>
      </div>
    );
  }

  // Subview: 06_detail_gempa_bumi
  if (subview === "gempa" && selectedQuake) {
    return (
      <div className="pb-8 space-y-4">
        <BackHeader title="Gempa bumi" onBack={() => setSubview(null)} />
        <div className="px-4 sm:px-6 max-w-[820px] w-full mx-auto space-y-4">
          <section className="border-y border-[var(--line)] py-4 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Kejadian tercatat, {selectedQuake.reported_at}
            </span>
            <div className="flex items-center gap-3.5">
              <div className="w-20 h-20 rounded-[20px] bg-[var(--status-2)] text-[var(--status-2-ink)] text-2xl font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                {formatDecimalId(selectedQuake.magnitude, 1)}
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-[var(--gempa-ink)]">
                  Magnitudo (M)
                </div>
                <div className="text-lg font-extrabold text-[var(--ink)] leading-snug">
                  {selectedQuake.location}
                </div>
                {selectedQuake.distanceKm != null && (
                  <div className="text-xs text-[var(--muted)]">
                    {formatDecimalId(selectedQuake.distanceKm, 0)} km dari lokasi aktif
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Parameter resmi
            </h2>
            <div className="border-y border-[var(--line)] divide-y divide-[var(--line)] text-sm">
              <div className="flex justify-between gap-3 py-3.5">
                <span className="text-[var(--muted)]">Waktu</span>
                <strong className="text-right">{selectedQuake.reported_at}</strong>
              </div>
              <div className="flex justify-between gap-3 py-3.5">
                <span className="text-[var(--muted)]">Kedalaman</span>
                <strong className="text-right">{selectedQuake.depth_km} km</strong>
              </div>
              <div className="flex justify-between gap-3 py-3.5">
                <span className="text-[var(--muted)]">Koordinat</span>
                <strong className="font-mono text-right">
                  {selectedQuake.lat}, {selectedQuake.lon}
                </strong>
              </div>
              <div className="flex justify-between gap-3 py-3.5">
                <span className="text-[var(--muted)]">Dirasakan</span>
                <strong className="text-right">{selectedQuake.mmi}</strong>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Status tsunami (resmi)
            </h2>
            <div className="rounded-[16px] bg-[var(--tsunami-bg)] text-[var(--tsunami-ink)] p-4 space-y-1">
              <div className="text-lg font-extrabold">
                {selectedQuake.tsunami_status}
              </div>
              <div className="text-xs">Pernyataan resmi apa adanya.</div>
            </div>
          </section>

          <section className="border-b border-[var(--line)] py-4 space-y-2">
            <span className="inline-block rounded-full bg-[var(--info-bg)] text-[var(--info-ink)] px-2.5 py-1 text-xs font-bold">
              Catatan historis wilayah ini
            </span>
            <p className="text-base font-bold text-[var(--ink)] leading-snug">
              {selectedQuake.recent_90d_count != null
                ? `Tercatat ${selectedQuake.recent_90d_count} kejadian gempa di wilayah ini dalam 90 hari terakhir.`
                : "Catatan historis membantu melihat seberapa sering wilayah ini berguncang."}
            </p>
            <p className="text-xs text-[var(--muted)]">
              Perbandingan masa lalu, bukan prakiraan dan bukan status resmi.
            </p>
          </section>

          <button
            type="button"
            onClick={() => onOpenPeta("gempa_bumi")}
            className="w-full min-h-[44px] rounded-[16px] bg-[var(--surface)] border border-[var(--line-strong)] text-sm font-bold text-[var(--accent-hover)]"
          >
            Lihat di Peta Gempa Bumi
          </button>

          <ComplianceBanner {...complianceProps} />
        </div>
      </div>
    );
  }

  // Subview: 07_detail_tsunami
  if (subview === "tsunami" && tsunamiInfo) {
    return (
      <div className="pb-8 space-y-4">
        <BackHeader title="Tsunami" onBack={() => setSubview(null)} />
        <div className="px-4 sm:px-6 max-w-[820px] w-full mx-auto space-y-4">
          <section className="rounded-[20px] bg-[var(--tsunami-hero)] text-white p-5 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider">
              Status resmi saat ini
            </span>
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-[16px] bg-white/20 flex items-center justify-center shrink-0">
                <Check size={26} strokeWidth={2.2} color="#fff" aria-hidden="true" />
              </div>
              <span className="text-xl font-extrabold leading-snug">
                {tsunamiInfo.status_label}
              </span>
            </div>
            <span className="block text-xs">
              Pembaruan terakhir {tsunamiInfo.last_updated_label}
            </span>
          </section>

          <section className="rounded-[16px] bg-[var(--accent-soft)] p-4 flex gap-3 items-start text-[var(--ink)]">
            <AlertTriangle
              size={22}
              strokeWidth={2}
              aria-hidden="true"
              className="shrink-0 mt-0.5 text-[var(--accent-hover)]"
            />
            <p className="text-sm font-semibold leading-relaxed">
              {tsunamiInfo.guidance}
            </p>
          </section>

          {tsunamiInfo.history_30d && (
            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                Riwayat 30 hari
              </h2>
              <div className="border-y border-[var(--line)] divide-y divide-[var(--line)] text-sm">
                <div className="flex justify-between gap-3 py-3.5">
                  <span className="text-[var(--muted)]">Peringatan aktif</span>
                  <strong>{tsunamiInfo.history_30d.active_count}</strong>
                </div>
                <div className="flex justify-between gap-3 py-3.5">
                  <span className="text-[var(--muted)]">Peringatan terakhir</span>
                  <strong className="text-right">
                    {tsunamiInfo.history_30d.last_warning_note}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-3.5">
                  <span className="text-[var(--muted)]">
                    Gempa berpotensi tsunami
                  </span>
                  <strong>
                    {tsunamiInfo.history_30d.tsunamigenic_quakes} kejadian
                  </strong>
                </div>
              </div>
            </section>
          )}

          <button
            type="button"
            onClick={() => onOpenPeta("tsunami")}
            className="w-full border-y border-[var(--line)] py-4 min-h-[56px] flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-subtle)]/40"
          >
            <div>
              <div className="text-base font-bold text-[var(--ink)]">
                Peta tsunami resmi (WMS)
              </div>
              <div className="text-xs text-[var(--muted)]">
                Layer resmi PVMBG ditampilkan apa adanya
              </div>
            </div>
            <ChevronRight
              size={20}
              strokeWidth={2}
              aria-hidden="true"
              className="text-[var(--muted)] shrink-0"
            />
          </button>

          <ComplianceBanner {...complianceProps} />
        </div>
      </div>
    );
  }

  // Subview: 08_detail_gerakan_tanah
  if (subview === "longsor" && selectedLandslide) {
    return (
      <div className="pb-8 space-y-4">
        <BackHeader title="Gerakan tanah" onBack={() => setSubview(null)} />
        <div className="px-4 sm:px-6 max-w-[820px] w-full mx-auto space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-bold text-[var(--longsor-ink)] uppercase tracking-wider">
              Kejadian tercatat, {selectedLandslide.reported_at}
            </span>
            <h2 className="text-xl font-extrabold text-[var(--ink)]">
              {selectedLandslide.title}
            </h2>
            <p className="text-sm text-[var(--muted)]">
              {selectedLandslide.location}
            </p>
          </div>

          <section className="border-y border-[var(--line)] divide-y divide-[var(--line)] text-sm">
            <div className="flex justify-between gap-3 py-3.5">
              <span className="text-[var(--muted)]">Waktu</span>
              <strong className="text-right">
                {selectedLandslide.reported_at}
              </strong>
            </div>
            <div className="flex justify-between gap-3 py-3.5">
              <span className="text-[var(--muted)]">Jenis</span>
              <strong className="text-right">
                {selectedLandslide.movement_type}
              </strong>
            </div>
            <div className="flex justify-between gap-3 py-3.5">
              <span className="text-[var(--muted)]">Zona kerentanan</span>
              <strong className="text-right">
                {selectedLandslide.vulnerability_zone}
              </strong>
            </div>
            <div className="flex justify-between gap-3 py-3.5">
              <span className="text-[var(--muted)]">Dampak</span>
              <strong className="text-right">{selectedLandslide.impact}</strong>
            </div>
          </section>

          <section className="rounded-[16px] bg-[var(--longsor-bg)] p-4 space-y-1 text-[var(--ink)]">
            <strong className="text-sm font-extrabold">
              Rekomendasi resmi PVMBG (apa adanya)
            </strong>
            <p className="text-sm leading-relaxed">
              {selectedLandslide.recommendation}
            </p>
          </section>

          <button
            type="button"
            onClick={() => onOpenPeta("gerakan_tanah")}
            className="w-full border-y border-[var(--line)] py-4 min-h-[48px] text-left text-sm font-bold text-[var(--ink)] hover:bg-[var(--surface-subtle)]/40"
          >
            Lihat di peta kerentanan dan sebaran kejadian
          </button>

          <ComplianceBanner {...complianceProps} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 pt-4 pb-8 space-y-4">
      {/* Page Title & Nasional / Sekitar Saya Responsive Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
            Kejadian terkini
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Diperbarui {formatWibTimestamp(complianceProps?.updatedAt)}
          </p>
        </div>

        {/* Unified Nasional / Sekitar Saya + Single Location Chip */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto shrink-0">
          <div
            role="group"
            aria-label="Cakupan wilayah"
            className="bg-[var(--surface-subtle)] rounded-[14px] p-1 flex gap-1 flex-1 sm:flex-none sm:w-[230px]"
          >
            <button
              type="button"
              onClick={() => setScope("nasional")}
              aria-pressed={scope === "nasional"}
              className={`flex-1 min-h-[40px] rounded-[10px] text-xs sm:text-sm font-bold transition-colors ${
                scope === "nasional"
                  ? "bg-[var(--ink)] text-[var(--surface)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t(lang, "scope_national")}
            </button>
            <button
              type="button"
              onClick={() => setScope("sekitar")}
              aria-pressed={scope === "sekitar"}
              className={`flex-1 min-h-[40px] rounded-[10px] text-xs sm:text-sm font-bold transition-colors ${
                scope === "sekitar"
                  ? "bg-[var(--ink)] text-[var(--surface)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {t(lang, "scope_nearby")}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowLocDrawer((v) => !v)}
            aria-label="Kelola lokasi pantauan dan radius"
            aria-expanded={showLocDrawer}
            className={`min-h-[44px] px-3.5 rounded-[14px] border text-xs font-bold flex items-center gap-2 transition-colors max-w-full ${
              showLocDrawer
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]"
            }`}
          >
            <MapPin
              size={15}
              strokeWidth={2.2}
              aria-hidden="true"
              className="shrink-0 text-[var(--info-accent)]"
            />
            <span className="truncate">
              {locationStatus === "detecting"
                ? "Mendeteksi GPS..."
                : userLocation.label.split(",")[0]}
            </span>
            <span className="text-[var(--muted)] font-semibold shrink-0">
              · {radiusKm} km
            </span>
            <ChevronDown
              size={15}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 text-[var(--muted)] transition-transform ${
                showLocDrawer ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {/* Quick Saved Locations Strip when Sekitar saya is active */}
      {scope === "sekitar" && savedLocations.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={onUseGps}
            className={`flex-none px-3 py-1.5 min-h-[34px] rounded-full border text-xs font-semibold whitespace-nowrap ${
              userLocation.id === "gps"
                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)]"
            }`}
          >
            GPS Saya
          </button>
          {savedLocations.map((loc) => {
            const active = userLocation.label === loc.label;
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => onChangeLocation(loc)}
                className={`flex-none px-3 py-1.5 min-h-[34px] rounded-full border text-xs font-semibold whitespace-nowrap ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                    : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)]"
                }`}
              >
                {loc.label}
              </button>
            );
          })}
        </div>
      )}

      {showLocDrawer && (
        <section
          aria-label="Kelola lokasi pantauan dan radius"
          className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold uppercase tracking-wider text-[var(--muted)]">
                Lokasi Pantauan ({1 + savedLocations.length})
              </span>
              <div className="text-xs text-[var(--muted)] mt-0.5">
                Posisi aktif: <strong className="text-[var(--ink)]">{userLocation.label}</strong>
                {userLocation.id === "gps" &&
                  typeof userLocation.lat === "number" &&
                  typeof userLocation.lng === "number" && (
                    <span className="ml-1">
                      ({userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                      {userLocation.accuracyM ? ` · ±${userLocation.accuracyM} m` : ""})
                    </span>
                  )}
              </div>
            </div>
            <button
              type="button"
              onClick={onUseGps}
              className="px-3 py-1.5 min-h-[36px] rounded-[10px] border border-[var(--line-strong)] font-bold text-[var(--accent-hover)]"
            >
              {locationStatus === "detecting" ? "Mendeteksi..." : "Gunakan GPS"}
            </button>
          </div>

          {locationError && (
            <p role="status" className="text-xs text-[var(--gempa-ink)] bg-[var(--gempa-bg)] border border-[var(--status-2)] rounded-[10px] px-3 py-2">
              {locationError}
            </p>
          )}

          {/* Saved Watchlist Rows */}
          {savedLocations.length > 0 && (
            <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {savedLocations.map((loc) => {
                const active = userLocation.label === loc.label;
                return (
                  <div
                    key={loc.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onChangeLocation(loc);
                        setScope("sekitar");
                      }}
                      className="text-left flex-1 min-w-0 py-1"
                    >
                      <span
                        className={`block truncate font-bold ${
                          active ? "text-[var(--accent-hover)]" : "text-[var(--ink)]"
                        }`}
                      >
                        {loc.label}
                      </span>
                      <span className="text-[var(--muted)]">
                        {active ? "Sedang ditampilkan di Sekitar saya" : "Ketuk untuk fokus ke lokasi ini"}
                      </span>
                    </button>
                    {onRemoveSavedLocation && (
                      <button
                        type="button"
                        onClick={() => onRemoveSavedLocation(loc.id)}
                        className="px-2.5 py-1.5 min-h-[34px] rounded-[10px] border border-[var(--line-strong)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--status-4)]"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Watchlist Location Form */}
          {onAddSavedLocation && savedLocations.length < 5 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const picked = PRESET_CITIES.find((c) => c.id === watchCityId) || PRESET_CITIES[0];
                onAddSavedLocation({ nickname: watchNickname, city: picked });
                setWatchNickname("");
                setScope("sekitar");
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
            >
              <div className="sm:col-span-5">
                <label
                  htmlFor="watch-nickname"
                  className="block text-xs font-semibold text-[var(--muted)] mb-1"
                >
                  Label lokasi (opsional)
                </label>
                <input
                  id="watch-nickname"
                  type="text"
                  maxLength={32}
                  value={watchNickname}
                  onChange={(e) => setWatchNickname(e.target.value)}
                  placeholder="Contoh: Rumah Orang Tua"
                  className="w-full px-3 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                />
              </div>
              <div className="sm:col-span-4">
                <label
                  htmlFor="watch-city"
                  className="block text-xs font-semibold text-[var(--muted)] mb-1"
                >
                  Wilayah / kota
                </label>
                <select
                  id="watch-city"
                  value={watchCityId}
                  onChange={(e) => setWatchCityId(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink)]"
                >
                  {PRESET_CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className="w-full px-3 py-2 min-h-[40px] rounded-[10px] bg-[var(--ink)] text-[var(--surface)] text-xs font-bold"
                >
                  Simpan Lokasi
                </button>
              </div>
            </form>
          )}

          {/* Quick City Switch & Radius */}
          <div className="flex flex-wrap gap-1.5">
            {PRESET_CITIES.map((city) => (
              <button
                key={city.id}
                type="button"
                onClick={() => onChangeLocation(city)}
                className={`px-2.5 py-1.5 min-h-[34px] rounded-[10px] border text-xs font-semibold ${
                  userLocation.label === city.label
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)]"
                    : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--muted)]"
                }`}
              >
                {city.label.split(",")[0]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line)]">
            <span className="text-xs font-semibold text-[var(--muted)]">
              Radius:
            </span>
            {RADIUS_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRadius(r)}
                className={`px-2.5 py-1 rounded-[10px] border text-xs font-bold ${
                  radiusKm === r
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--muted)]"
                }`}
              >
                {r} km
              </button>
            ))}
            <div className="flex items-center gap-1 ml-auto">
              <input
                type="number"
                min={10}
                max={500}
                step={5}
                value={radiusKm}
                onChange={(e) => onChangeRadius(e.target.value)}
                aria-label="Radius kustom km"
                className="w-16 px-2 py-1 rounded-[8px] border border-[var(--line-strong)] bg-[var(--canvas)] text-xs font-bold text-[var(--ink)] text-right tabular-nums"
              />
              <span className="text-xs font-semibold text-[var(--muted)]">km</span>
            </div>
          </div>
        </section>
      )}

      {!showLocDrawer &&
        locationStatus === "granted" &&
        userLocation?.accuracyM > 2000 && (
          <div className="rounded-[12px] border border-[var(--status-2)] bg-[var(--gempa-bg)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--gempa-ink)]">
            <span>
              Lokasi perangkat akurat sekitar ±{(userLocation.accuracyM / 1000).toFixed(1)} km (perkiraan IP/Wi-Fi).
            </span>
            <button
              type="button"
              onClick={() => setShowLocDrawer(true)}
              className="font-bold underline hover:opacity-80"
            >
              Pilih kota manual
            </button>
          </div>
        )}

      {/* Hero Status Warga + Langkah Siaga Hari Ini (Warm Stone Editorial) */}
      <section
        aria-label="Ringkasan kondisi wilayah dan langkah siaga"
        className="rounded-[18px] border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${citizenStatus.dotClass}`}
                  aria-hidden="true"
                />
                <span>{userLocation.label}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)] leading-snug">
                {cityShort}: {citizenStatus.badgeText}
              </h2>
              <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[60ch]">
                {heroGuidance}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenPanduan}
                className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-sm font-bold transition-colors"
              >
                {t(lang, "hero_btn_guide")}
              </button>
              <a
                href={whatsAppShareUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-4 rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--ink)] text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                <Share2 size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t(lang, "hero_btn_wa")}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[var(--line)] bg-[var(--surface-subtle)] p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                {t(lang, "hero_steps_title")}
              </h3>
              <ol className="space-y-2.5 text-xs sm:text-sm text-[var(--ink)] leading-relaxed">
                {dailyActions.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[var(--surface)] border border-[var(--line-strong)] text-xs font-bold text-[var(--ink)] flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--muted)] mr-1">
                {t(lang, "hero_emergency_label")}
              </span>
              <a
                href="tel:112"
                className="min-h-[36px] px-2.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink)] inline-flex items-center gap-1.5 tabular-nums"
              >
                <Phone size={13} strokeWidth={2} aria-hidden="true" />
                112 Darurat
              </a>
              <a
                href="tel:115"
                className="min-h-[36px] px-2.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink)] inline-flex items-center gap-1.5 tabular-nums"
              >
                115 Basarnas
              </a>
              <a
                href="tel:117"
                className="min-h-[36px] px-2.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink)] inline-flex items-center gap-1.5 tabular-nums"
              >
                117 BNPB
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Citizen-Friendly Summary Cards */}
      <section aria-label="Ringkasan kondisi sekitar">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {hazardSummary.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="text-left rounded-[16px] border border-[var(--line)] hover:border-[var(--accent)] bg-[var(--surface)] p-4 flex items-start gap-3 min-w-0 min-h-[44px] transition-colors"
            >
              {card.id === "kondisi_lokasi" ? (
                <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <ShieldAlert size={20} strokeWidth={2} aria-hidden="true" />
                </div>
              ) : card.id === "kualitas_udara" ? (
                <div className="w-10 h-10 rounded-[12px] bg-[#EBF6FF] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Wind size={20} strokeWidth={2} aria-hidden="true" />
                </div>
              ) : card.id === "debit_sungai" ? (
                <div className="w-10 h-10 rounded-[12px] bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                  <Waves size={20} strokeWidth={2} aria-hidden="true" />
                </div>
              ) : (
                <HazardIconTile type={card.id} />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--muted)]">
                  {card.label}
                </div>
                <div className="text-sm sm:text-base font-extrabold text-[var(--ink)] leading-snug mt-0.5 tabular-nums">
                  {card.value}
                </div>
                <div className="text-xs text-[var(--muted)] leading-snug mt-0.5 tabular-nums">
                  {card.sublabel}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Responsive 2-Column Main Grid: Main Timeline First on Mobile, 8:4 on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Main Column: Timeline Header + Vertical Timeline */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--ink)]">
                {t(lang, "timeline_title")}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-xs font-bold text-[var(--muted)] tabular-nums">
                {totalTimelineItems}
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--muted)]">
              Semua bencana
            </span>
          </div>

          {/* Chronological 4-Hazard Vertical Timeline */}
          <section aria-label="Linimasa kejadian geologi" className="space-y-4">
            {timelineGroups.length === 0 ? (
              <EmptyState
                title="Tidak ada kejadian aktif saat ini"
                description={
                  scope === "sekitar"
                    ? `Tidak ada kejadian aktif tercatat dalam radius ${radiusKm} km.`
                    : "Tidak ada kejadian aktif yang tercatat saat ini."
                }
              />
            ) : (
              timelineGroups.map((group) => (
                <div key={group.dateGroup} className="space-y-1">
                  <div className="flex items-center gap-2 py-1.5">
                    <div className="w-14 shrink-0" />
                    <div className="w-9 shrink-0 flex justify-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-xs font-bold text-[var(--muted)] whitespace-nowrap">
                        {group.dateGroup}
                      </span>
                    </div>
                  </div>

                  <div>
                    {group.items.map((item, idx) => {
                      const isLast = idx === group.items.length - 1;
                      const nodeTone = !item.prominent
                        ? "bg-[var(--surface)] text-[var(--muted)] border-[var(--line-strong)]"
                        : item.hazardType === "gunung_api"
                          ? item.level >= 4
                            ? "bg-[var(--status-4)] text-white border-[var(--status-4)]"
                            : "bg-[var(--status-3)] text-white border-[var(--status-3)]"
                          : item.hazardType === "gempa_bumi"
                            ? "bg-[var(--status-2)] text-[var(--status-2-ink)] border-[var(--status-2)]"
                            : item.hazardType === "tsunami"
                              ? "bg-[var(--tsunami-hero)] text-white border-[var(--tsunami-hero)]"
                              : "bg-[var(--status-3)] text-white border-[var(--status-3)]";

                      const handleOpenItem = () => {
                        if (item.hazardType === "gunung_api") {
                          onSelectVolcano(item.raw.id);
                          setSubview("gunung");
                        } else if (item.hazardType === "gempa_bumi") {
                          setSelectedQuake(item.raw);
                          setSubview("gempa");
                        } else if (item.hazardType === "tsunami") {
                          setSubview("tsunami");
                        } else if (item.hazardType === "gerakan_tanah") {
                          setSelectedLandslide(item.raw);
                          setSubview("longsor");
                        }
                      };

                      return (
                        <div key={item.id} className="flex items-stretch gap-2">
                          {/* Time column */}
                          <div
                            className={`w-14 shrink-0 text-right pr-1 font-mono text-xs tabular-nums whitespace-nowrap ${
                              item.prominent
                                ? "pt-3.5 font-bold text-[var(--ink)]"
                                : "pt-2.5 font-medium text-[var(--muted)]"
                            }`}
                          >
                            {item.timeLabel}
                          </div>

                          {/* Vertical rail + circular hazard node */}
                          <div className="relative w-9 shrink-0 flex justify-center">
                            <span
                              aria-hidden="true"
                              className={`absolute top-0 w-px bg-[var(--line-strong)] ${
                                isLast ? "h-5" : "bottom-0"
                              }`}
                            />
                            <span
                              aria-hidden="true"
                              className={`relative z-10 rounded-full border flex items-center justify-center shrink-0 ${nodeTone} ${
                                item.prominent
                                  ? "w-8 h-8 mt-2.5"
                                  : "w-6 h-6 mt-2"
                              }`}
                            >
                              <HazardIcon
                                type={item.hazardType}
                                size={item.prominent ? 16 : 13}
                                strokeWidth={1.9}
                              />
                            </span>
                          </div>

                          {/* Event row button */}
                          <button
                            type="button"
                            onClick={handleOpenItem}
                            className={`flex-1 min-w-0 text-left flex items-center justify-between gap-2 transition-colors active:opacity-75 ${
                              item.prominent
                                ? "py-2.5 px-3 my-1 rounded-[12px] border border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]"
                                : "py-2 px-1.5 min-h-[40px] hover:bg-[var(--surface-subtle)]/40 rounded-[8px]"
                            }`}
                          >
                            {item.prominent ? (
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm sm:text-base font-extrabold text-[var(--ink)] leading-snug">
                                    {item.title}
                                  </span>
                                  {item.hazardType === "gunung_api" ? (
                                    <StatusBadge
                                      level={item.level}
                                      label={item.metaLabel}
                                    />
                                  ) : (
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                                        item.hazardType === "gempa_bumi"
                                          ? "bg-[var(--gempa-bg)] text-[var(--gempa-ink)]"
                                          : item.hazardType === "tsunami"
                                            ? "bg-[var(--tsunami-bg)] text-[var(--tsunami-ink)]"
                                            : "bg-[var(--longsor-bg)] text-[var(--longsor-ink)]"
                                      }`}
                                    >
                                      {item.hazardType === "gempa_bumi"
                                        ? `M ${formatDecimalId(item.raw?.magnitude, 1)}`
                                        : item.hazardType === "tsunami"
                                          ? "Peringatan"
                                          : "Tinggi"}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[var(--muted)] leading-snug">
                                  {item.subtitle}
                                </div>
                              </div>
                            ) : (
                              <div className="min-w-0 flex items-baseline justify-between gap-2 flex-1">
                                <span className="text-sm font-medium text-[var(--ink)] truncate">
                                  {item.compactTitle}
                                </span>
                                <span className="text-xs text-[var(--muted)] shrink-0">
                                  {item.metaLabel}
                                </span>
                              </div>
                            )}

                            <ChevronRight
                              size={16}
                              strokeWidth={2}
                              aria-hidden="true"
                              className="shrink-0 text-[var(--muted)]"
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>

        {/* Right Sidebar on Desktop / Bottom Stack on Mobile */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          {/* Card 1: Pantauan Terdekat & CTA Peta KRB */}
          <section
            aria-label="Pantauan terdekat dan Peta KRB"
            className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3"
          >
            <div className="space-y-0.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                {t(lang, "sidebar_nearby")}
              </div>
              <div className="text-base font-extrabold text-[var(--ink)] truncate">
                {nearbyAlert
                  ? `${nearbyAlert.name} · ${formatDecimalId(nearbyAlert.distanceKm, 0)} km`
                  : locationStatus === "detecting"
                    ? "Mendeteksi lokasi GPS..."
                    : userLocation.label}
              </div>
            </div>

            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {nearbyAlert
                ? `${nearbyAlert.status_label} dari posisi ${userLocation.label.split(",")[0]}. Cek koordinat Anda terhadap zona KRB resmi PVMBG.`
                : `Pantauan aktif radius ${radiusKm} km (${1 + savedLocations.length} lokasi). Buka peta untuk melihat 5 layer resmi PVMBG.`}
            </p>

            <button
              type="button"
              onClick={() => onOpenPeta("semua")}
              className="w-full min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <span>{t(lang, "sidebar_open_map")}</span>
            </button>

            {onOpenLab && (
              <button
                type="button"
                onClick={onOpenLab}
                className="w-full min-h-[44px] px-4 rounded-[10px] border border-[var(--line-strong)] hover:border-[var(--accent)] bg-[var(--surface-subtle)] text-xs font-bold text-[var(--ink)] flex items-center justify-center transition-colors"
              >
                <span>{t(lang, "sidebar_open_analysis")}</span>
              </button>
            )}
          </section>

          {/* Card 2: Legenda Level Status Gunung Api */}
          <section
            aria-label="Legenda level status gunung api"
            className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3"
          >
            <div className="text-xs font-bold text-[var(--muted)]">
              Level referensi gunung api (katalog SwaraBumi v2)
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="space-y-1">
                <div className="h-8 rounded-[10px] bg-[var(--status-1)] text-white text-lg font-extrabold flex items-center justify-center">
                  I
                </div>
                <span className="text-xs text-[var(--muted)] block">Normal</span>
              </div>
              <div className="space-y-1">
                <div className="h-8 rounded-[10px] bg-[var(--status-2)] text-[var(--status-2-ink)] text-lg font-extrabold flex items-center justify-center">
                  II
                </div>
                <span className="text-xs text-[var(--muted)] block">Waspada</span>
              </div>
              <div className="space-y-1">
                <div className="h-8 rounded-[10px] bg-[var(--status-3)] text-white text-lg font-extrabold flex items-center justify-center">
                  III
                </div>
                <span className="text-xs text-[var(--muted)] block">Siaga</span>
              </div>
              <div className="space-y-1">
                <div className="h-8 rounded-[10px] bg-[var(--status-4)] text-white text-lg font-extrabold flex items-center justify-center">
                  IV
                </div>
                <span className="text-xs text-[var(--muted)] block">Awas</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubview("daftar")}
              className="w-full min-h-[40px] rounded-[10px] border border-[var(--line)] hover:border-[var(--line-strong)] flex items-center justify-center text-xs sm:text-sm font-bold text-[var(--accent-hover)] transition-colors"
            >
              Lihat semua gunung api ({enrichedVolcanoes.length})
            </button>
          </section>

          <ComplianceBanner {...complianceProps} />
        </div>
      </div>
    </div>
  );
}
