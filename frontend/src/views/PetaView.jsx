import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapPin } from "lucide-react";
import ComplianceBanner from "../components/ComplianceBanner.jsx";
import { WMS_PROXY_URL, getLocationAwareness } from "../services/api.js";
import { PRESET_CITIES, formatDecimalId, haversineKm } from "../utils/geo.js";

const WMS_FOR_FILTER = {
  gunung_api: "pmbgi:KRB_GA_2023_KSP",
  gempa_bumi: "pmbgi:krb_gempa_bumi_indonesia",
  tsunami: "pmbgi:krb_tsunami_indonesia",
};

const SHORT_LAYER_TITLES = {
  "pmbgi:KRB_GA_2023_KSP": "KRB Gunungapi",
  "pmbgi:ga_rek": "Zona Rekomendasi",
  "pmbgi:krb_gempa_bumi_indonesia": "Gempa bumi",
  "pmbgi:krb_tsunami_indonesia": "Tsunami",
  "pmbgi:peta_potensi_tsunami_indonesia": "Potensi Tsunami",
};

function getLayerCategory(layerId) {
  if (layerId === "pmbgi:krb_gempa_bumi_indonesia") return "gempa_bumi";
  if (
    layerId === "pmbgi:krb_tsunami_indonesia" ||
    layerId === "pmbgi:peta_potensi_tsunami_indonesia"
  ) {
    return "tsunami";
  }
  return "gunung_api";
}

const LAYER_GROUPS = [
  {
    id: "gunung_api",
    label: "Gunung Api",
    defaultLayer: "pmbgi:KRB_GA_2023_KSP",
    sublayers: [
      { layer: "pmbgi:KRB_GA_2023_KSP", label: "KRB Gunungapi" },
      { layer: "pmbgi:ga_rek", label: "Zona Rekomendasi" },
    ],
  },
  {
    id: "gempa_bumi",
    label: "Gempa Bumi",
    defaultLayer: "pmbgi:krb_gempa_bumi_indonesia",
    sublayers: [],
  },
  {
    id: "tsunami",
    label: "Tsunami",
    defaultLayer: "pmbgi:krb_tsunami_indonesia",
    sublayers: [
      { layer: "pmbgi:krb_tsunami_indonesia", label: "KRB Tsunami" },
      { layer: "pmbgi:peta_potensi_tsunami_indonesia", label: "Potensi Tsunami" },
    ],
  },
];

const LAYER_LEGENDS = {
  "pmbgi:KRB_GA_2023_KSP": {
    title: "KRB Gunungapi (resmi PVMBG)",
    interpretation:
      "Bidang penuh = zona aliran (lahar/awan panas); garis putus-putus = zona jatuhan (abu/lontaran batu). Semakin merah/mendekati kawah (KRB III), bahaya semakin tinggi.",
    items: [
      { color: "#fef060", label: "KRB I", desc: "Potensi lahar & hujan abu/lontaran batu" },
      { color: "#fbcfe8", label: "KRB II", desc: "Potensi awan panas, lava & lontaran batu pijar" },
      { color: "#fb7185", label: "KRB III", desc: "Dekat kawah, sering terlanda awan panas & gas beracun" },
    ],
  },
  "pmbgi:ga_rek": {
    title: "Zona Rekomendasi (resmi PVMBG)",
    interpretation:
      "Batas radius larangan aktivitas terkini yang direkomendasikan PVMBG (hanya tampil pada gunung dengan geometri radius aktif).",
    items: [
      {
        color: "#ef4444",
        label: "Zona Rekomendasi",
        desc: "Radius larangan aktivitas resmi PVMBG",
      },
    ],
  },
  "pmbgi:krb_gempa_bumi_indonesia": {
    title: "KRB Gempa Bumi (resmi PVMBG)",
    interpretation:
      "Klasifikasi potensi guncangan tanah: biru muda sangat ringan (< V MMI), hijau ringan, kuning sedang, dan magenta paling kuat (> VII MMI).",
    items: [
      { color: "#00ffff", label: "Sangat Rendah", desc: "Guncangan sangat ringan (< V MMI)" },
      { color: "#00ff00", label: "Rendah", desc: "Guncangan ringan (V–VI MMI)" },
      { color: "#ffff00", label: "Menengah", desc: "Guncangan sedang (VII MMI)" },
      { color: "#ff00ff", label: "Tinggi", desc: "Guncangan kuat (> VII MMI)" },
    ],
  },
  "pmbgi:krb_tsunami_indonesia": {
    title: "KRB Tsunami (resmi PVMBG)",
    interpretation:
      "Zona pesisir rawan landaan tsunami berdasarkan potensi tinggi gelombang/genangan: hijau (rendah), kuning (menengah), hingga magenta (tinggi).",
    items: [
      { color: "#00ff00", label: "Rendah", desc: "Pesisir terdampak ringan (< 1 m)" },
      { color: "#ffff00", label: "Menengah", desc: "Pesisir rawan genangan (1–3 m)" },
      { color: "#ff00ff", label: "Tinggi", desc: "Zona evakuasi prioritas (> 3 m)" },
    ],
  },
  "pmbgi:peta_potensi_tsunami_indonesia": {
    title: "Potensi Tsunami (resmi PVMBG)",
    swatchType: "line",
    interpretation:
      "Estimasi tinggi gelombang tsunami maksimum di garis pantai Indonesia (dalam satuan meter).",
    items: [
      { color: "#00ffff", label: "0 – 0,5 m", desc: "Sangat rendah" },
      { color: "#00ff00", label: "0,5 – 1 m", desc: "Rendah" },
      { color: "#ffff00", label: "1 – 2 m", desc: "Menengah" },
      { color: "#ff9900", label: "2 – 3 m", desc: "Menengah – tinggi" },
      { color: "#ff1a1a", label: "3 – 10 m", desc: "Tinggi" },
      { color: "#c41e1e", label: "10 – 20 m", desc: "Sangat tinggi" },
      { color: "#4a3228", label: "> 20 m", desc: "Ekstrem" },
    ],
  },
};

export default function PetaView({
  volcanoes,
  geohazards,
  selectedId,
  onSelectVolcano,
  hazardsDensity,
  wmsLayers,
  initialFilter = "semua",
  userLocation,
  locationStatus,
  locationError = "",
  onChangeLocation,
  onUseGps,
  theme,
  complianceProps,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const markersRef = useRef(null);
  const userMarkerRef = useRef(null);
  const wmsRef = useRef(null);

  const [activeLayer, setActiveLayer] = useState(
    () => WMS_FOR_FILTER[initialFilter] || "pmbgi:KRB_GA_2023_KSP"
  );
  const [showLocPicker, setShowLocPicker] = useState(false);
  const [locationInfo, setLocationInfo] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [selectedInspect, setSelectedInspect] = useState(null);
  const [wmsTileError, setWmsTileError] = useState(false);
  const [wmsLoadedAt, setWmsLoadedAt] = useState(null);

  const layerCategory = getLayerCategory(activeLayer);

  const selectedVolcano = useMemo(
    () => (volcanoes || []).find((v) => v.id === selectedId) || volcanoes?.[0],
    [volcanoes, selectedId]
  );

  const earthquakes = useMemo(
    () =>
      (geohazards?.earthquakes || []).map((eq) => ({
        ...eq,
        distanceKm: haversineKm(userLocation.lat, userLocation.lng, eq.lat, eq.lon),
      })),
    [geohazards, userLocation]
  );

  const tsunamiQuakes = useMemo(
    () =>
      earthquakes.filter((eq) => {
        const s = String(eq.tsunami_status || "").toLowerCase();
        return s && !s.includes("tidak");
      }),
    [earthquakes]
  );

  const activeTarget = useMemo(() => {
    if (layerCategory === "gunung_api") {
      return selectedVolcano
        ? {
            type: "volcano",
            lat: selectedVolcano.lat,
            lon: selectedVolcano.lon,
            item: selectedVolcano,
          }
        : null;
    }
    if (layerCategory === "gempa_bumi") {
      if (selectedInspect?.type === "earthquake" && selectedInspect.item) {
        return {
          type: "earthquake",
          lat: selectedInspect.item.lat,
          lon: selectedInspect.item.lon,
          item: selectedInspect.item,
        };
      }
      const nearestEq = [...earthquakes].sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      )[0];
      return nearestEq
        ? {
            type: "earthquake",
            lat: nearestEq.lat,
            lon: nearestEq.lon,
            item: nearestEq,
          }
        : null;
    }
    if (selectedInspect?.type === "earthquake" && selectedInspect.item) {
      return {
        type: "earthquake",
        lat: selectedInspect.item.lat,
        lon: selectedInspect.item.lon,
        item: selectedInspect.item,
      };
    }
    return tsunamiQuakes[0]
      ? {
          type: "earthquake",
          lat: tsunamiQuakes[0].lat,
          lon: tsunamiQuakes[0].lon,
          item: tsunamiQuakes[0],
        }
      : null;
  }, [layerCategory, selectedInspect, selectedVolcano, earthquakes, tsunamiQuakes]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;
    const map = L.map(mapContainerRef.current, { zoomControl: true }).setView(
      [-7.65, 110.6],
      7
    );
    mapRef.current = map;
    markersRef.current = L.layerGroup().addTo(map);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markersRef.current = null;
      userMarkerRef.current = null;
      wmsRef.current = null;
    };
  }, []);

  // Base map tiles (OpenStreetMap ODbL)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || tileRef.current) return;
    tileRef.current = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }
    ).addTo(map);
  }, [theme]);

  // Render markers strictly synchronized with the active hazard layer
  useEffect(() => {
    const map = mapRef.current;
    const group = markersRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const styles = getComputedStyle(document.documentElement);
    const readVar = (name) => styles.getPropertyValue(name).trim();
    const colorByLevel = {
      1: readVar("--status-1"),
      2: readVar("--status-2"),
      3: readVar("--status-3"),
      4: readVar("--status-4"),
    };
    const inkStroke = readVar("--ink");
    const surfaceStroke = readVar("--surface");
    const quakeColor = readVar("--status-2");

    if (layerCategory === "gunung_api") {
      (volcanoes || []).forEach((v) => {
        if (typeof v.lat !== "number" || typeof v.lon !== "number") return;
        const isSelected = activeTarget?.type === "volcano" && v.id === selectedId;
        const marker = L.circleMarker([v.lat, v.lon], {
          radius: isSelected ? 9 : 7,
          fillColor: colorByLevel[v.level] || colorByLevel[3],
          color: isSelected ? inkStroke : surfaceStroke,
          weight: isSelected ? 2.5 : 2,
          fillOpacity: 1,
        }).addTo(group);

        marker.on("click", () => {
          onSelectVolcano(v.id);
          setSelectedInspect(null);
        });
        marker.bindTooltip(`Gunung ${v.name} (${v.status_label})`, {
          direction: "top",
        });
      });
    } else if (layerCategory === "gempa_bumi") {
      earthquakes.forEach((eq) => {
        if (typeof eq.lat !== "number" || typeof eq.lon !== "number") return;
        const isSelected =
          activeTarget?.type === "earthquake" && activeTarget.item?.id === eq.id;
        const marker = L.circleMarker([eq.lat, eq.lon], {
          radius: isSelected
            ? 10
            : 6 + Math.min(4, Number(eq.magnitude || 2) * 0.5),
          fillColor: quakeColor,
          color: isSelected ? inkStroke : surfaceStroke,
          weight: isSelected ? 2.5 : 1.5,
          fillOpacity: 0.92,
        }).addTo(group);

        marker.on("click", () =>
          setSelectedInspect({ type: "earthquake", item: eq })
        );
        marker.bindTooltip(
          `Gempa M ${formatDecimalId(eq.magnitude, 1)}, ${eq.location}`,
          { direction: "top" }
        );
      });
    } else if (layerCategory === "tsunami") {
      tsunamiQuakes.forEach((eq) => {
        if (typeof eq.lat !== "number" || typeof eq.lon !== "number") return;
        const isSelected =
          activeTarget?.type === "earthquake" && activeTarget.item?.id === eq.id;
        const marker = L.circleMarker([eq.lat, eq.lon], {
          radius: isSelected ? 10 : 8,
          fillColor: readVar("--status-4"),
          color: isSelected ? inkStroke : surfaceStroke,
          weight: isSelected ? 2.5 : 2,
          fillOpacity: 0.95,
        }).addTo(group);

        marker.on("click", () =>
          setSelectedInspect({ type: "earthquake", item: eq })
        );
        marker.bindTooltip(
          `Berpotensi Tsunami: M ${formatDecimalId(eq.magnitude, 1)}, ${eq.location}`,
          { direction: "top" }
        );
      });
    }
  }, [
    layerCategory,
    volcanoes,
    earthquakes,
    tsunamiQuakes,
    selectedId,
    activeTarget,
    onSelectVolcano,
  ]);

  // Render user GPS marker + fit bounds without cluttering polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) map.removeLayer(userMarkerRef.current);

    const styles = getComputedStyle(document.documentElement);
    const infoAccent = styles.getPropertyValue("--info-accent").trim();
    const surfaceColor = styles.getPropertyValue("--surface").trim();

    userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
      radius: 7,
      fillColor: infoAccent,
      color: surfaceColor,
      weight: 2.5,
      fillOpacity: 1,
    })
      .addTo(map)
      .bindTooltip(`Lokasi saya (${userLocation.label})`, { direction: "top" });

    if (
      activeTarget &&
      typeof activeTarget.lat === "number" &&
      typeof activeTarget.lon === "number"
    ) {
      map.fitBounds(
        [
          [userLocation.lat, userLocation.lng],
          [activeTarget.lat, activeTarget.lon],
        ],
        { padding: [48, 48], maxZoom: 10, animate: true }
      );
    } else {
      map.setView([userLocation.lat, userLocation.lng], 8);
    }
  }, [userLocation, activeTarget]);

  // Automatically check location awareness whenever userLocation changes
  useEffect(() => {
    if (!userLocation) return undefined;
    let cancelled = false;
    setLocationLoading(true);
    getLocationAwareness(userLocation.lat, userLocation.lng)
      .then((resp) => {
        if (!cancelled) setLocationInfo(resp);
      })
      .catch((err) => {
        if (!cancelled) setLocationInfo({ error: err.message });
      })
      .finally(() => {
        if (!cancelled) setLocationLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userLocation, locationStatus]);

  // Sync active official WMS pmbgi:* layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    if (wmsRef.current) {
      map.removeLayer(wmsRef.current);
      wmsRef.current = null;
    }
    setWmsTileError(false);
    setWmsLoadedAt(null);
    if (!activeLayer) return undefined;

    const layer = L.tileLayer
      .wms(WMS_PROXY_URL, {
        layers: activeLayer,
        format: "image/png",
        transparent: true,
        opacity: 0.7,
        attribution: "MAGMA Indonesia, PVMBG",
      })
      .addTo(map);

    const handleTileLoad = () => {
      setWmsTileError(false);
      setWmsLoadedAt((prev) => prev || new Date().toISOString());
    };
    const handleTileError = () => {
      setWmsTileError(true);
    };

    layer.on("tileload", handleTileLoad);
    layer.on("tileerror", handleTileError);
    wmsRef.current = layer;

    return () => {
      layer.off("tileload", handleTileLoad);
      layer.off("tileerror", handleTileError);
      if (wmsRef.current === layer) {
        map.removeLayer(layer);
        wmsRef.current = null;
      }
    };
  }, [activeLayer]);

  const activeGroup =
    LAYER_GROUPS.find((g) => g.id === layerCategory) || LAYER_GROUPS[0];

  const activeLayerTitle =
    SHORT_LAYER_TITLES[activeLayer] ||
    (wmsLayers || []).find((l) => l.layer === activeLayer)?.title ||
    "KRB Gunungapi";

  const activeLegend =
    LAYER_LEGENDS[activeLayer] || LAYER_LEGENDS["pmbgi:KRB_GA_2023_KSP"];

  const activeTargetDistKm =
    activeTarget &&
    typeof activeTarget.lat === "number" &&
    typeof activeTarget.lon === "number"
      ? haversineKm(
          userLocation.lat,
          userLocation.lng,
          activeTarget.lat,
          activeTarget.lon
        )
      : null;

  return (
    <div className="px-4 sm:px-6 pt-4 pb-8 space-y-4">
      {/* Header: Title + 3 Clean Main Hazard Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
            Peta bahaya
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Layer resmi PVMBG ditampilkan apa adanya
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Kategori peta bahaya"
          className="bg-[var(--surface-subtle)] rounded-[14px] p-1 flex gap-1 w-full sm:w-auto"
        >
          {LAYER_GROUPS.map((group) => {
            const on = activeGroup.id === group.id;
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setActiveLayer(group.defaultLayer);
                  setSelectedInspect(null);
                }}
                className={`flex-1 sm:flex-none px-4 min-h-[40px] rounded-[10px] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                  on
                    ? "bg-[var(--ink)] text-[var(--surface)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Sub-layer Pills (only when Gunung Api or Tsunami has >1 layer) */}
      {activeGroup.sublayers.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--muted)]">
            Tampilan layer:
          </span>
          {activeGroup.sublayers.map((sub) => {
            const on = activeLayer === sub.layer;
            return (
              <button
                key={sub.layer}
                type="button"
                onClick={() => {
                  setActiveLayer(sub.layer);
                  setSelectedInspect(null);
                }}
                aria-pressed={on}
                className={`min-h-[34px] px-3 rounded-full border text-xs transition-colors ${
                  on
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                    : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] font-semibold hover:text-[var(--ink)]"
                }`}
              >
                {sub.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Split-View: Map (8 cols) + Single Unified Side Card (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Interactive Map Frame */}
        <div className="lg:col-span-8 isolate z-0 rounded-[16px] overflow-hidden relative border border-[var(--line)] bg-[var(--surface)]">
          <div
            ref={mapContainerRef}
            className="w-full h-[400px] sm:h-[480px] lg:h-[calc(100vh-225px)] lg:min-h-[520px]"
          />
          <div className="pointer-events-none absolute right-3 top-3 z-[400] bg-[var(--surface)]/95 border border-[var(--line)] rounded-full px-3 py-1.5 text-xs font-bold text-[var(--ink)] shadow-sm">
            {activeLayerTitle} · MAGMA Indonesia, PVMBG
          </div>
          {wmsTileError && (
            <div
              role="status"
              className="pointer-events-none absolute left-3 bottom-3 right-3 sm:right-auto sm:max-w-md z-[400] bg-[var(--gempa-bg)] border border-[var(--status-2)] rounded-[10px] px-3 py-2 text-xs font-semibold text-[var(--gempa-ink)]"
            >
              Sebagian tile layer resmi gagal dimuat atau sedang diperbarui; data kedaluwarsa tidak ditampilkan.
            </div>
          )}
        </div>

        {/* Right: Single Clean Card (Legend + Lokasi Saya) */}
        <aside
          aria-label="Legenda dan lokasi saya"
          className="lg:col-span-4 rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 divide-y divide-[var(--line)]"
        >
          {/* Section 1: Citizen-Friendly Legend Matched to Official PVMBG Colors */}
          <div className="pb-4 space-y-3">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                {activeLegend.title}
              </div>

              <div className="space-y-1.5">
                {activeLegend.items.map((item) => (
                  <div key={item.label} className="flex items-start gap-2.5 text-xs">
                    {activeLegend.swatchType === "line" ? (
                      <span
                        className="w-4 h-1 rounded-full shrink-0 mt-1.5"
                        style={{ backgroundColor: item.color }}
                      />
                    ) : (
                      <span
                        className="w-3.5 h-3.5 rounded-[4px] border border-black/20 shrink-0 mt-0.5"
                        style={{ backgroundColor: item.color }}
                      />
                    )}
                    <div className="min-w-0">
                      <span className="font-bold text-[var(--ink)]">{item.label}</span>
                      <span className="text-[var(--muted)]"> — {item.desc}</span>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-[var(--muted)] leading-relaxed pt-0.5">
                {activeLegend.interpretation}
              </p>
            </div>

            <div className="pt-2.5 border-t border-[var(--line)] space-y-1.5">
              <div className="text-xs font-bold text-[var(--muted)]">
                Titik pada peta
              </div>
              {layerCategory === "gunung_api" && (
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-1)] shrink-0" />
                    <span>Normal (I)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-2)] shrink-0" />
                    <span>Waspada (II)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-3)] shrink-0" />
                    <span>Siaga (III)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-4)] shrink-0" />
                    <span>Awas (IV)</span>
                  </div>
                </div>
              )}
              {layerCategory === "gempa_bumi" && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full bg-[var(--status-2)] shrink-0" />
                  <span>Episenter gempa terbaru ({earthquakes.length})</span>
                </div>
              )}
              {layerCategory === "tsunami" && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full bg-[var(--status-4)] shrink-0" />
                  <span>
                    {tsunamiQuakes.length > 0
                      ? `Gempa berpotensi tsunami (${tsunamiQuakes.length})`
                      : "Tidak ada gempa berpotensi tsunami"}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--info-accent)] shrink-0" />
                <span>Lokasi saya</span>
              </div>
            </div>
          </div>

          {/* Section 2: Compact Lokasi Saya */}
          <div className="pt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                <MapPin size={14} strokeWidth={2} className="text-[var(--info-accent)]" aria-hidden="true" />
                Lokasi saya
              </span>
              <button
                type="button"
                onClick={() => {
                  onUseGps();
                  setShowLocPicker((v) => !v);
                }}
                className="text-xs font-bold text-[var(--accent-hover)]"
              >
                {locationStatus === "detecting" ? "Mendeteksi..." : "Ubah / GPS"}
              </button>
            </div>

            <div>
              <div className="text-sm font-extrabold text-[var(--ink)]">
                {userLocation.label}
              </div>
              {userLocation.id === "gps" &&
                typeof userLocation.lat === "number" &&
                typeof userLocation.lng === "number" && (
                  <div className="text-xs text-[var(--muted)]">
                    {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                    {userLocation.accuracyM ? ` · ±${userLocation.accuracyM} m` : ""}
                  </div>
                )}
            </div>

            {locationError && (
              <p
                role="status"
                className="text-xs text-[var(--gempa-ink)] bg-[var(--gempa-bg)] border border-[var(--status-2)] rounded-[10px] px-2.5 py-1.5"
              >
                {locationError}
              </p>
            )}

            <div className="text-xs text-[var(--muted)] leading-relaxed">
              {locationLoading
                ? "Memeriksa posisi terhadap zona bahaya..."
                : locationInfo?.data?.note
                  ? `${locationInfo.data.note} `
                  : ""}
              {activeTargetDistKm != null
                ? `Jarak ke objek terpilih: ${formatDecimalId(activeTargetDistKm, 1)} km.`
                : "Ketuk titik di peta untuk melihat detail."}
            </div>

            {showLocPicker && (
              <div className="pt-2 border-t border-[var(--line)] grid grid-cols-2 gap-1.5">
                {PRESET_CITIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeLocation(c)}
                    className="px-2.5 py-2 min-h-[36px] text-left text-xs font-semibold rounded-[10px] border border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)]"
                  >
                    {c.label.split(",")[0]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      <ComplianceBanner {...complianceProps} />
    </div>
  );
}
