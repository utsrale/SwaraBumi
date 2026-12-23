import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Info,
  Layers,
  MapPin,
  X,
} from "lucide-react";
import ComplianceBanner from "../components/ComplianceBanner.jsx";
import LocationSearchBox from "../components/LocationSearchBox.jsx";
import { t } from "../utils/i18n.js";
import {
  getAiRiskAssessment,
  getLocationAwareness,
  getRainRadar,
  getSpatialLisa,
} from "../services/api.js";
import { SECTOR_LABELS_ID } from "../utils/citizenTranslate.js";
import { formatDecimalId, haversineKm } from "../utils/geo.js";

const BASEMAPS = {
  osm: {
    id: "osm",
    labelId: "Peta",
    labelEn: "Map",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap",
    },
  },
  rbi: {
    id: "rbi",
    labelId: "Rupabumi BIG",
    labelEn: "BIG RBI",
    url: "https://geoservices.big.go.id/rbi/rest/services/BASEMAP/Rupabumi_Indonesia/MapServer/tile/{z}/{y}/{x}?blankTile=false",
    options: {
      maxZoom: 18,
      attribution: "&copy; BIG Rupabumi Indonesia",
    },
  },
  satelit: {
    id: "satelit",
    labelId: "Satelit",
    labelEn: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    options: {
      maxZoom: 18,
      attribution: "Tiles &copy; Esri",
    },
  },
};

const MAP_MODES = [
  { id: "radar", labelId: "Radar Hujan", labelEn: "Rain Radar" },
  { id: "gempa", labelId: "Gempa Live", labelEn: "Live Quakes" },
  { id: "gunung", labelId: "Gunung Api", labelEn: "Volcanoes" },
  { id: "lisa", labelId: "Hotspot LISA", labelEn: "LISA Hotspots" },
];

function resolveInitialMode(filter) {
  if (filter === "gunung_api") return "gunung";
  if (filter === "gempa_bumi" || filter === "tsunami") return "gempa";
  return "radar";
}

function formatTitleCase(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function citizenStatusLabel(riskLevel) {
  const lower = String(riskLevel || "").toLowerCase();
  if (lower.includes("sangat tinggi")) return "Siaga";
  if (lower.includes("tinggi")) return "Waspada tinggi";
  if (lower.includes("sedang")) return "Waspada ringan";
  if (lower.includes("rendah")) return "Kondisi tenang";
  return "Memeriksa...";
}

function citizenRainLabel(weather) {
  if (!weather) return "Data hujan belum tersedia";
  const p7 = Number(weather.past_7d_rain_mm || 0);
  const f3 = Number(weather.forecast_3d_rain_mm || 0);
  if (p7 >= 100 || f3 >= 40) return "Hujan tinggi (waspada lereng & sungai)";
  if (p7 >= 40 || f3 >= 15) return "Hujan sedang minggu ini";
  return "Hujan ringan / relatif reda";
}

export default function PetaView({
  volcanoes = [],
  geohazards = null,
  selectedId,
  onSelectVolcano,
  initialFilter = "semua",
  userLocation,
  locationStatus,
  locationError = "",
  onChangeLocation,
  onUseGps,
  lang = "id",
  complianceProps,
}) {
  const [activeMode, setActiveMode] = useState(() => resolveInitialMode(initialFilter));
  const [basemapId, setBasemapId] = useState("osm");
  const [radarMeta, setRadarMeta] = useState(null);
  const [lisaGeojson, setLisaGeojson] = useState(null);
  const [lisaLoading, setLisaLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(() =>
    typeof window === "undefined" ? true : window.innerWidth >= 1024
  );
  const [legendOpen, setLegendOpen] = useState(true);

  useEffect(() => {
    setActiveMode(resolveInitialMode(initialFilter));
  }, [initialFilter]);

  // Pin Pintar "Cek Titik Ini"
  const [pinPoint, setPinPoint] = useState(null); // { lat, lng }
  const [pinLoading, setPinLoading] = useState(false);
  const [pinData, setPinData] = useState(null); // { placeLabel, risk, krbNotes }
  const [pinSavedToast, setPinSavedToast] = useState(false);
  const inspectAbortRef = useRef(null);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const basemapLayerRef = useRef(null);
  const volcanoLayerRef = useRef(null);
  const quakeLayerRef = useRef(null);
  const radarLayerRef = useRef(null);
  const lisaLayerRef = useRef(null);
  const userMarkerRef = useRef(null);
  const accuracyCircleRef = useRef(null);
  const pinMarkerRef = useRef(null);
  const pendingGpsFlyRef = useRef(false);

  const inspectPoint = useCallback(async (lat, lng, flyZoom = null) => {
    if (inspectAbortRef.current) {
      inspectAbortRef.current.abort();
    }
    const controller = new AbortController();
    inspectAbortRef.current = controller;

    setPinPoint({ lat, lng });
    setPinLoading(true);
    setPinData(null);
    setPinSavedToast(false);
    setDrawerOpen(true);

    if (mapRef.current) {
      if (flyZoom != null) {
        mapRef.current.flyTo([lat, lng], flyZoom, { duration: 0.6 });
      }
      if (pinMarkerRef.current) {
        pinMarkerRef.current.setLatLng([lat, lng]);
      } else {
        pinMarkerRef.current = L.circleMarker([lat, lng], {
          radius: 9,
          color: "#ffffff",
          weight: 3,
          fillColor: "#0284c7",
          fillOpacity: 1,
        }).addTo(mapRef.current);
      }
    }

    try {
      const [locResp, riskResp] = await Promise.all([
        getLocationAwareness(lat, lng, controller.signal).catch(() => null),
        getAiRiskAssessment(lat, lng, controller.signal).catch(() => null),
      ]);
      if (controller.signal.aborted) return;

      const d = locResp?.data?.data || locResp?.data || {};
      const kab = formatTitleCase(d.kab_kota || d.kabupaten);
      const prov = formatTitleCase(d.provinsi);
      const placeLabel = [kab, prov].filter(Boolean).join(", ") || "Titik Peta Terpilih";

      const krbNotes = [];
      if (d.volcano?.namobj) krbNotes.push(`KRB Gunungapi: ${formatTitleCase(d.volcano.namobj)}`);
      if (d.earthquake) krbNotes.push("Zona rawan gempa bumi PVMBG");
      if (d.tsunami) krbNotes.push("Zona rawan tsunami PVMBG");
      if (d.landslide || d.gerakan_tanah) krbNotes.push("Zona gerakan tanah PVMBG");

      setPinData({
        placeLabel,
        krbNotes,
        risk: riskResp,
      });
    } finally {
      if (!controller.signal.aborted) {
        setPinLoading(false);
      }
    }
  }, []);

  // Init Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;
    const initLat = userLocation?.lat ?? -7.5;
    const initLng = userLocation?.lng ?? 110.4;

    const map = L.map(mapContainerRef.current, {
      center: [initLat, initLng],
      zoom: 6,
      minZoom: 4,
      maxZoom: 15,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomleft" }).addTo(map);

    map.on("click", (e) => {
      inspectPoint(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    const resizeTimer = setTimeout(() => {
      if (mapRef.current && mapRef.current._loaded) {
        mapRef.current.invalidateSize();
      }
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      if (inspectAbortRef.current) inspectAbortRef.current.abort();
      map.remove();
      mapRef.current = null;
      basemapLayerRef.current = null;
      volcanoLayerRef.current = null;
      quakeLayerRef.current = null;
      radarLayerRef.current = null;
      lisaLayerRef.current = null;
      userMarkerRef.current = null;
      accuracyCircleRef.current = null;
      pinMarkerRef.current = null;
    };
  }, [inspectPoint]);

  // Switch active basemap (CARTO Voyager / Esri Satellite Hybrid / Esri Topo)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (basemapLayerRef.current) {
      basemapLayerRef.current.remove();
      basemapLayerRef.current = null;
    }
    const cfg = BASEMAPS[basemapId] || BASEMAPS.osm;
    const group = L.layerGroup();
    L.tileLayer(cfg.url, { ...cfg.options, zIndex: 1 }).addTo(group);
    if (cfg.overlayUrl) {
      L.tileLayer(cfg.overlayUrl, {
        maxZoom: cfg.options.maxZoom,
        zIndex: 250,
        opacity: 0.9,
      }).addTo(group);
    }
    group.addTo(map);
    basemapLayerRef.current = group;
  }, [basemapId]);

  // Fetch live RainViewer radar metadata once on mount
  useEffect(() => {
    const controller = new AbortController();
    getRainRadar(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && res?.data?.available) {
          setRadarMeta(res.data);
        }
      })
      .catch(() => {
        // Non-blocking
      });
    return () => controller.abort();
  }, []);

  // Toggle live RainViewer radar overlay (only when activeMode === "radar")
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (radarLayerRef.current) {
      radarLayerRef.current.remove();
      radarLayerRef.current = null;
    }
    if (activeMode !== "radar" || !radarMeta?.tile_url_template) return;

    const radar = L.tileLayer(radarMeta.tile_url_template, {
      opacity: 0.6,
      zIndex: 350,
      maxNativeZoom: 7,
      maxZoom: 18,
      attribution: "Radar: RainViewer",
    });
    radar.addTo(map);
    radarLayerRef.current = radar;
  }, [activeMode, radarMeta]);

  // Update volcano markers (only when activeMode === "gunung")
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (volcanoLayerRef.current) {
      volcanoLayerRef.current.remove();
      volcanoLayerRef.current = null;
    }
    if (activeMode !== "gunung") return;
    const group = L.layerGroup();
    (volcanoes || []).forEach((v) => {
      if (typeof v.lat !== "number" || typeof v.lon !== "number") return;
      const lvl = Number(v.level || 1);
      const color =
        lvl >= 4 ? "#dc2626" : lvl === 3 ? "#ea580c" : lvl === 2 ? "#d97706" : "#64748b";
      const marker = L.circleMarker([v.lat, v.lon], {
        radius: v.id === selectedId ? 9 : 7,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.94,
      }).bindTooltip(`${v.name}`, { direction: "top" });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectVolcano?.(v.id);
        inspectPoint(v.lat, v.lon, 9);
      });
      marker.addTo(group);
    });
    group.addTo(map);
    volcanoLayerRef.current = group;
  }, [activeMode, volcanoes, selectedId, onSelectVolcano, inspectPoint]);

  // Update live earthquake markers (only when activeMode === "gempa")
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (quakeLayerRef.current) {
      quakeLayerRef.current.remove();
      quakeLayerRef.current = null;
    }
    if (activeMode !== "gempa") return;
    const group = L.layerGroup();
    (geohazards?.earthquakes || []).forEach((eq) => {
      if (typeof eq.lat !== "number" || typeof eq.lon !== "number") return;
      const mag = Number(eq.magnitude || 3);
      const marker = L.circleMarker([eq.lat, eq.lon], {
        radius: Math.max(5, Math.min(14, (mag - 2.2) * 2.6)),
        color: eq.is_tsunamigenic ? "#dc2626" : "#0369a1",
        weight: 1.5,
        fillColor: eq.is_tsunamigenic ? "#ef4444" : "#38bdf8",
        fillOpacity: 0.58,
      }).bindTooltip(`M ${formatDecimalId(mag, 1)} · ${eq.location}`, { direction: "top" });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        inspectPoint(eq.lat, eq.lon);
      });
      marker.addTo(group);
    });
    group.addTo(map);
    quakeLayerRef.current = group;
  }, [activeMode, geohazards, inspectPoint]);

  // Update user location marker & accuracy circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || typeof userLocation?.lat !== "number" || typeof userLocation?.lng !== "number") {
      return;
    }
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
      userMarkerRef.current.setTooltipContent(`Lokasi Anda: ${userLocation.label}`);
    } else {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 7,
        color: "#0284c7",
        weight: 2.5,
        fillColor: "#ffffff",
        fillOpacity: 1,
      })
        .bindTooltip(`Lokasi Anda: ${userLocation.label}`, { direction: "top" })
        .addTo(map);
    }

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }
    if (
      userLocation.id === "gps" &&
      typeof userLocation.accuracyM === "number" &&
      userLocation.accuracyM > 20 &&
      userLocation.accuracyM <= 3000
    ) {
      accuracyCircleRef.current = L.circle([userLocation.lat, userLocation.lng], {
        radius: userLocation.accuracyM,
        color: "#0284c7",
        weight: 1,
        fillColor: "#38bdf8",
        fillOpacity: 0.12,
      }).addTo(map);
    }

    if (pendingGpsFlyRef.current && userLocation.id === "gps" && map._loaded) {
      map.flyTo([userLocation.lat, userLocation.lng], 13, { duration: 0.7 });
      pendingGpsFlyRef.current = false;
    }
  }, [userLocation]);

  // Toggle LISA Hotspot GeoJSON overlay (only when activeMode === "lisa")
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lisaLayerRef.current) {
      lisaLayerRef.current.remove();
      lisaLayerRef.current = null;
    }
    if (activeMode !== "lisa") return;

    if (!lisaGeojson && !lisaLoading) {
      setLisaLoading(true);
      getSpatialLisa({ days: 30, minMag: 4.0 })
        .then((res) => setLisaGeojson(res?.geojson || null))
        .catch(() => {})
        .finally(() => setLisaLoading(false));
      return;
    }
    if (!lisaGeojson) return;

    const layer = L.geoJSON(lisaGeojson, {
      style: (feat) => {
        const props = feat?.properties || {};
        const isNs = props.cluster === "NS";
        return {
          color: isNs ? "#64748b" : "#0f172a",
          weight: isNs ? 0.5 : 1.4,
          fillColor: props.color || "#94a3b8",
          fillOpacity: isNs ? 0.16 : 0.48,
        };
      },
      onEachFeature: (feat, fLayer) => {
        const p = feat?.properties || {};
        fLayer.bindTooltip(`${p.cluster_label || p.cluster} (${p.event_count} gempa)`);
      },
    }).addTo(map);
    lisaLayerRef.current = layer;
  }, [activeMode, lisaGeojson, lisaLoading]);

  const pinNearestVolcano = useMemo(() => {
    if (!pinPoint || !volcanoes?.length) return null;
    return [...volcanoes]
      .map((v) => ({
        ...v,
        distKm: haversineKm(pinPoint.lat, pinPoint.lng, v.lat, v.lon),
      }))
      .sort((a, b) => (a.distKm ?? 99999) - (b.distKm ?? 99999))[0];
  }, [pinPoint, volcanoes]);

  const handleRecenterUser = () => {
    if (
      mapRef.current &&
      mapRef.current._loaded &&
      userLocation?.lat &&
      userLocation?.lng
    ) {
      mapRef.current.flyTo([userLocation.lat, userLocation.lng], 10, { duration: 0.6 });
    }
  };

  return (
    <div className="relative w-full h-[calc(100dvh-56px-72px)] md:h-[calc(100vh-56px)] min-h-[480px] overflow-hidden bg-[var(--surface-subtle)]">
      {/* Full-Bleed Map Canvas */}
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0" />

      {/* Top-Left Floating HUD: Search + Thematic Chips */}
      <div className="absolute top-3 left-3 right-3 sm:right-auto sm:w-[440px] lg:w-[520px] z-[450] space-y-2 pointer-events-none">
        <div className="pointer-events-auto rounded-[14px] border border-[var(--line)] bg-[var(--surface)]/95 shadow-sm p-2">
          <LocationSearchBox
            compact
            placeholder={t(lang, "map_search_placeholder")}
            locationStatus={locationStatus}
            locationError={locationError}
            onUseGps={() => {
              pendingGpsFlyRef.current = true;
              onUseGps?.();
            }}
            onSelectLocation={(loc) => {
              inspectPoint(loc.lat, loc.lng, 11);
            }}
          />
        </div>

        <div
          role="radiogroup"
          aria-label={lang === "en" ? "Map data layer" : "Mode lapisan peta"}
          className="pointer-events-auto flex flex-wrap sm:flex-nowrap items-center gap-1.5 pb-0.5"
        >
          {MAP_MODES.map((mode) => {
            const active = activeMode === mode.id;
            const label =
              mode.id === "lisa" && lisaLoading
                ? "..."
                : lang === "en"
                  ? mode.labelEn
                  : mode.labelId;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveMode(mode.id)}
                className={`flex-none min-h-[34px] px-3.5 rounded-full border text-xs font-bold whitespace-nowrap shadow-sm transition-colors ${
                  active
                    ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-Left Recenter GPS Button */}
      <button
        type="button"
        onClick={handleRecenterUser}
        aria-label="Fokus ke lokasi saya"
        title="Fokus ke lokasi saya"
        className="absolute left-3 bottom-28 md:bottom-24 z-[450] w-10 h-10 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] shadow-sm flex items-center justify-center"
      >
        <Crosshair size={18} aria-hidden="true" />
      </button>

      {/* Bottom-Left Basemap Switcher */}
      <div
        role="group"
        aria-label={lang === "en" ? "Basemap style" : "Pilihan tampilan peta"}
        className="absolute left-14 bottom-4 md:bottom-3 z-[450] inline-flex items-center rounded-[12px] border border-[var(--line)] bg-[var(--surface)]/95 p-1 gap-0.5 shadow-sm"
      >
        {Object.values(BASEMAPS).map((bm) => {
          const active = basemapId === bm.id;
          return (
            <button
              key={bm.id}
              type="button"
              aria-pressed={active}
              onClick={() => setBasemapId(bm.id)}
              className={`min-h-[30px] px-2.5 rounded-[8px] text-xs font-bold whitespace-nowrap transition-colors ${
                active
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {lang === "en" ? bm.labelEn : bm.labelId}
            </button>
          );
        })}
      </div>

      {/* Right Floating Drawer (Minimizable) */}
      {!drawerOpen ? (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="absolute bottom-16 right-3 md:top-3 md:bottom-auto z-[450] min-h-[40px] px-3.5 rounded-[12px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] shadow-sm inline-flex items-center gap-2 text-xs font-bold"
        >
          <Layers size={15} className="text-[var(--accent)]" aria-hidden="true" />
          <span>{t(lang, "map_info_legend")}</span>
        </button>
      ) : (
        <aside
          aria-label="Panel cek titik dan legenda peta"
          className="absolute top-28 lg:top-3 right-3 bottom-3 w-[calc(100%-24px)] sm:w-[340px] z-[450] rounded-[16px] border border-[var(--line)] bg-[var(--surface)]/96 shadow-md flex flex-col overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin size={16} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-extrabold text-[var(--ink)] truncate">
                {pinPoint ? t(lang, "map_inspect_title") : t(lang, "map_info_legend")}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup sementara panel peta"
              className="w-8 h-8 rounded-[8px] hover:bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-center shrink-0"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          {/* Drawer Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Pin Pintar Card */}
            {!pinPoint ? (
              <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--ink)] leading-relaxed flex gap-2.5">
                <Info size={16} className="text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t(lang, "map_inspect_hint")}</span>
              </div>
            ) : pinLoading ? (
              <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface-subtle)] p-4 text-xs font-semibold text-[var(--muted)]">
                Memeriksa data PVMBG &amp; cuaca di ({pinPoint.lat.toFixed(3)}, {pinPoint.lng.toFixed(3)})...
              </div>
            ) : (
              <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 space-y-3">
                <div>
                  <div className="text-sm font-extrabold text-[var(--ink)]">
                    {pinData?.placeLabel || "Titik Peta Terpilih"}
                  </div>
                  <div className="text-[11px] text-[var(--muted)] tabular-nums">
                    {pinPoint.lat.toFixed(4)}, {pinPoint.lng.toFixed(4)}
                  </div>
                </div>

                {pinData?.risk && (
                  <div className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-2.5 space-y-2">
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--muted)]">
                        Kondisi sekitar
                      </div>
                      <div className="text-sm font-extrabold text-[var(--accent)]">
                        {citizenStatusLabel(pinData.risk.risk_level)}{" "}
                        <span className="text-xs font-bold text-[var(--muted)] tabular-nums">
                          ({formatDecimalId(pinData.risk.risk_score, 1)}/100)
                        </span>
                      </div>
                      <div className="text-xs text-[var(--ink)]">
                        {citizenRainLabel(pinData.risk.weather)}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-[var(--line)] text-xs">
                      {pinData.risk.terrain?.available && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[var(--muted)]">
                            {t(lang, "terrain_elevation")} &amp; lereng
                          </span>
                          <span className="font-bold text-[var(--ink)] text-right tabular-nums">
                            {formatDecimalId(pinData.risk.terrain.elevation_m, 0)} mdpl ·{" "}
                            {pinData.risk.terrain.slope_class} (
                            {formatDecimalId(pinData.risk.terrain.slope_deg, 1)}°)
                          </span>
                        </div>
                      )}
                      {pinData.risk.terrain?.coastal_lowland && (
                        <div className="text-[11px] font-semibold text-[var(--status-3)]">
                          Dataran rendah pantai (≤ 15 mdpl): kenali jalur evakuasi tinggi.
                        </div>
                      )}
                      {pinData.risk.air_quality?.available && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[var(--muted)]">Udara &amp; abu</span>
                          <span className="font-bold text-[var(--ink)] text-right tabular-nums">
                            {pinData.risk.air_quality.aqi_category} (AQI{" "}
                            {pinData.risk.air_quality.us_aqi}, PM10{" "}
                            {formatDecimalId(pinData.risk.air_quality.pm10, 1)}, SO₂{" "}
                            {formatDecimalId(pinData.risk.air_quality.sulphur_dioxide, 1)})
                          </span>
                        </div>
                      )}
                      {pinData.risk.flood?.available && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[var(--muted)]">Debit sungai</span>
                          <span className="font-bold text-[var(--ink)] text-right tabular-nums">
                            {pinData.risk.flood.flood_level} (
                            {formatDecimalId(pinData.risk.flood.current_discharge_m3s, 1)} m³/s,
                            7h {formatDecimalId(pinData.risk.flood.forecast_7d_max_m3s, 1)})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {pinData?.krbNotes?.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[var(--muted)]">
                      Cakupan Zona PVMBG
                    </div>
                    <ul className="space-y-1 text-xs text-[var(--ink)]">
                      {pinData.krbNotes.map((note, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {pinNearestVolcano && (
                  <div className="text-xs text-[var(--muted)]">
                    Gunung terdekat:{" "}
                    <strong className="text-[var(--ink)]">
                      {pinNearestVolcano.name} ({Math.round(pinNearestVolcano.distKm)} km)
                    </strong>
                    {pinData?.risk?.weather?.dominant_wind_sector &&
                      SECTOR_LABELS_ID[pinData.risk.weather.dominant_wind_sector] && (
                        <span>
                          , angin ke{" "}
                          {SECTOR_LABELS_ID[pinData.risk.weather.dominant_wind_sector]}
                        </span>
                      )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onChangeLocation?.({
                      id: `pin-${pinPoint.lat.toFixed(3)}-${pinPoint.lng.toFixed(3)}`,
                      label: pinData?.placeLabel || "Titik Peta",
                      lat: pinPoint.lat,
                      lng: pinPoint.lng,
                    });
                    setPinSavedToast(true);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {pinSavedToast ? (
                    <>
                      <Check size={14} aria-hidden="true" />
                      {t(lang, "map_primary_saved")}
                    </>
                  ) : (
                    <span>{t(lang, "map_set_primary")}</span>
                  )}
                </button>
              </div>
            )}

            {/* Collapsible Focused Legend (matches activeMode) */}
            <div className="border-t border-[var(--line)] pt-3 space-y-2.5">
              <button
                type="button"
                onClick={() => setLegendOpen((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-extrabold text-[var(--ink)]"
              >
                <span>
                  {activeMode === "radar"
                    ? lang === "en"
                      ? "Legend: Live Rain Radar"
                      : "Legenda: Radar Hujan Live"
                    : activeMode === "gempa"
                      ? lang === "en"
                        ? "Legend: Live Earthquakes"
                        : "Legenda: Gempa Live"
                      : activeMode === "gunung"
                        ? lang === "en"
                          ? "Legend: Active Volcanoes"
                          : "Legenda: Gunung Api"
                        : lang === "en"
                          ? "Legend: LISA Hotspots"
                          : "Legenda: Hotspot LISA"}
                </span>
                {legendOpen ? (
                  <ChevronDown size={15} aria-hidden="true" />
                ) : (
                  <ChevronRight size={15} aria-hidden="true" />
                )}
              </button>

              {legendOpen && (
                <div className="space-y-1.5">
                  {activeMode === "radar" && (
                    <div className="flex items-start gap-2 text-xs">
                      <span
                        className="w-3.5 h-3.5 rounded-[4px] shrink-0 mt-0.5"
                        style={{
                          background:
                            "linear-gradient(90deg, #38bdf8 0%, #facc15 55%, #ef4444 100%)",
                        }}
                      />
                      <span className="text-[var(--muted)]">
                        <strong className="text-[var(--ink)]">
                          {lang === "en" ? "Light to heavy rain" : "Hujan ringan hingga lebat"}
                        </strong>
                        {radarMeta?.latest_wib_label ? (
                          <span className="whitespace-nowrap">
                            {" "}· RainViewer ({radarMeta.latest_wib_label})
                          </span>
                        ) : (
                          " · RainViewer"
                        )}
                      </span>
                    </div>
                  )}

                  {activeMode === "gempa" && (
                    <>
                      <div className="flex items-start gap-2 text-xs">
                        <span className="w-3 h-3 rounded-full bg-[#38bdf8] border border-[#0369a1] shrink-0 mt-0.5" />
                        <span className="text-[var(--muted)]">
                          <strong className="text-[var(--ink)]">
                            {lang === "en" ? "Normal quake" : "Gempa biasa"}
                          </strong>
                          : {lang === "en" ? "Circle size = magnitude" : "Ukuran titik sesuai magnitudo"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-xs">
                        <span className="w-3 h-3 rounded-full bg-[#ef4444] border border-[#dc2626] shrink-0 mt-0.5" />
                        <span className="text-[var(--muted)]">
                          <strong className="text-[var(--ink)]">
                            {lang === "en" ? "Tsunami risk" : "Potensi tsunami"}
                          </strong>
                          : {lang === "en" ? "Follow official BMKG notice" : "Ikuti arahan resmi BMKG"}
                        </span>
                      </div>
                    </>
                  )}

                  {activeMode === "gunung" && (
                    <>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-full bg-[#dc2626] border border-white shrink-0" />
                        <span><strong className="text-[var(--ink)]">Level IV</strong> (Awas)</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-full bg-[#ea580c] border border-white shrink-0" />
                        <span><strong className="text-[var(--ink)]">Level III</strong> (Siaga)</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-full bg-[#d97706] border border-white shrink-0" />
                        <span><strong className="text-[var(--ink)]">Level II</strong> (Waspada)</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-full bg-[#64748b] border border-white shrink-0" />
                        <span><strong className="text-[var(--ink)]">Level I</strong> (Normal)</span>
                      </div>
                    </>
                  )}

                  {activeMode === "lisa" && (
                    <>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-[3px] bg-[#d7191c] shrink-0" />
                        <span><strong className="text-[var(--ink)]">HH</strong>: {lang === "en" ? "Dense hotspot cluster" : "Klaster sangat sering gempa"}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-[3px] bg-[#fdae61] shrink-0" />
                        <span><strong className="text-[var(--ink)]">HL / LH</strong>: {lang === "en" ? "Local outlier" : "Aktivitas menonjol lokal"}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-[3px] bg-[#2c7bb6] shrink-0" />
                        <span><strong className="text-[var(--ink)]">LL</strong>: {lang === "en" ? "Low activity cluster" : "Jarang gempa"}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span className="w-3 h-3 rounded-[3px] bg-[#94a3b8] shrink-0" />
                        <span><strong className="text-[var(--ink)]">NS</strong>: {lang === "en" ? "Normal / not significant" : "Aktivitas normal"}</span>
                      </div>
                    </>
                  )}

                  <div className="flex items-start gap-2 text-xs pt-1 border-t border-[var(--line)]">
                    <span className="w-3 h-3 rounded-full bg-[#0284c7] border-2 border-white shrink-0 mt-0.5" />
                    <span className="text-[var(--muted)]">
                      <strong className="text-[var(--ink)]">
                        {lang === "en" ? "Inspect pin" : "Pin Cek Titik Ini"}
                      </strong>
                      : {lang === "en" ? "Click any map point" : "Klik titik mana saja di peta"}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {complianceProps && <ComplianceBanner {...complianceProps} />}
          </div>
        </aside>
      )}
    </div>
  );
}
