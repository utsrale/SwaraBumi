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
  WMS_PROXY_URL,
  getAiRiskAssessment,
  getLocationAwareness,
  getRainRadar,
  getSpatialLisa,
} from "../services/api.js";
import { SECTOR_LABELS_ID } from "../utils/citizenTranslate.js";
import { formatDecimalId, haversineKm } from "../utils/geo.js";

const BASEMAPS = {
  jalan: {
    id: "jalan",
    labelId: "Jalan",
    labelEn: "Streets",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    options: {
      subdomains: "abcd",
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap &copy; CARTO",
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
  topo: {
    id: "topo",
    labelId: "Topografi",
    labelEn: "Topo",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    options: {
      maxZoom: 18,
      attribution: "Tiles &copy; Esri",
    },
  },
};

const WMS_CHIPS = [
  { layer: "pmbgi:KRB_GA_2023_KSP", label: "KRB Gunungapi" },
  { layer: "pmbgi:ga_rek", label: "Zona Rekomendasi" },
  { layer: "pmbgi:krb_gempa_bumi_indonesia", label: "KRB Gempa" },
  { layer: "pmbgi:krb_tsunami_indonesia", label: "KRB Tsunami" },
  { layer: "pmbgi:peta_potensi_tsunami_indonesia", label: "Potensi Tsunami" },
];

const WMS_FOR_FILTER = {
  gunung_api: "pmbgi:KRB_GA_2023_KSP",
  gempa_bumi: "pmbgi:krb_gempa_bumi_indonesia",
  tsunami: "pmbgi:krb_tsunami_indonesia",
};

const LAYER_LEGENDS = {
  "pmbgi:KRB_GA_2023_KSP": {
    title: "KRB Gunungapi (resmi PVMBG)",
    items: [
      { color: "#fef060", label: "KRB I", desc: "Potensi lahar & hujan abu" },
      { color: "#fbcfe8", label: "KRB II", desc: "Awan panas, lava & lontaran batu" },
      { color: "#fb7185", label: "KRB III", desc: "Dekat kawah, bahaya paling tinggi" },
    ],
  },
  "pmbgi:ga_rek": {
    title: "Zona Rekomendasi (resmi PVMBG)",
    items: [{ color: "#ef4444", label: "Zona Larangan", desc: "Radius aktivitas dibatasi PVMBG" }],
  },
  "pmbgi:krb_gempa_bumi_indonesia": {
    title: "KRB Gempa Bumi (resmi PVMBG)",
    items: [
      { color: "#00ffff", label: "Sangat Rendah", desc: "Guncangan < V MMI" },
      { color: "#00ff00", label: "Rendah", desc: "Guncangan V-VI MMI" },
      { color: "#ffff00", label: "Menengah", desc: "Guncangan VII MMI" },
      { color: "#ff00ff", label: "Tinggi", desc: "Guncangan > VII MMI" },
    ],
  },
  "pmbgi:krb_tsunami_indonesia": {
    title: "KRB Tsunami (resmi PVMBG)",
    items: [
      { color: "#22c55e", label: "Rendah", desc: "Potensi rendaman rendah" },
      { color: "#facc15", label: "Menengah", desc: "Potensi rendaman sedang" },
      { color: "#ef4444", label: "Tinggi", desc: "Potensi rendaman tinggi" },
    ],
  },
  "pmbgi:peta_potensi_tsunami_indonesia": {
    title: "Potensi Tsunami (resmi PVMBG)",
    items: [{ color: "#0284c7", label: "Koridor Pesisir", desc: "Potensi terlanda tsunami" }],
  },
};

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
  onChangeLocation,
  onUseGps,
  lang = "id",
  complianceProps,
}) {
  const [activeLayer, setActiveLayer] = useState(
    () => WMS_FOR_FILTER[initialFilter] || null
  );
  const [basemapId, setBasemapId] = useState("jalan");
  const [showQuakes, setShowQuakes] = useState(true);
  const [showRainRadar, setShowRainRadar] = useState(true);
  const [radarMeta, setRadarMeta] = useState(null);
  const [showLisa, setShowLisa] = useState(false);
  const [lisaGeojson, setLisaGeojson] = useState(null);
  const [lisaLoading, setLisaLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(true);
  const [legendOpen, setLegendOpen] = useState(true);
  const [wmsTileError, setWmsTileError] = useState(false);

  // Pin Pintar "Cek Titik Ini"
  const [pinPoint, setPinPoint] = useState(null); // { lat, lng }
  const [pinLoading, setPinLoading] = useState(false);
  const [pinData, setPinData] = useState(null); // { placeLabel, risk, krbNotes }
  const [pinSavedToast, setPinSavedToast] = useState(false);
  const inspectAbortRef = useRef(null);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const basemapLayerRef = useRef(null);
  const wmsLayerRef = useRef(null);
  const volcanoLayerRef = useRef(null);
  const quakeLayerRef = useRef(null);
  const radarLayerRef = useRef(null);
  const lisaLayerRef = useRef(null);
  const userMarkerRef = useRef(null);
  const pinMarkerRef = useRef(null);

  const activeLegend = LAYER_LEGENDS[activeLayer] || LAYER_LEGENDS["pmbgi:KRB_GA_2023_KSP"];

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
    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      if (inspectAbortRef.current) inspectAbortRef.current.abort();
      map.remove();
      mapRef.current = null;
      basemapLayerRef.current = null;
      wmsLayerRef.current = null;
      volcanoLayerRef.current = null;
      quakeLayerRef.current = null;
      radarLayerRef.current = null;
      lisaLayerRef.current = null;
      userMarkerRef.current = null;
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
    const cfg = BASEMAPS[basemapId] || BASEMAPS.jalan;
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

  // Toggle live RainViewer radar overlay (enabled by default)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (radarLayerRef.current) {
      radarLayerRef.current.remove();
      radarLayerRef.current = null;
    }
    if (!showRainRadar || !radarMeta?.tile_url_template) return;

    const radar = L.tileLayer(radarMeta.tile_url_template, {
      opacity: 0.55,
      zIndex: 350,
      maxNativeZoom: 7,
      maxZoom: 18,
      attribution: "Radar: RainViewer",
    });
    radar.addTo(map);
    radarLayerRef.current = radar;
  }, [showRainRadar, radarMeta]);

  // Update active PVMBG WMS layer (optional; off by default so WAF blocks don't trigger 502 on load)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (wmsLayerRef.current) {
      wmsLayerRef.current.remove();
      wmsLayerRef.current = null;
    }
    setWmsTileError(false);
    if (!activeLayer) return;

    const wms = L.tileLayer.wms(WMS_PROXY_URL, {
      layers: activeLayer,
      format: "image/png",
      transparent: true,
      version: "1.1.1",
      opacity: 0.72,
      attribution: "PVMBG",
    });
    wms.on("tileerror", () => setWmsTileError(true));
    wms.addTo(map);
    wmsLayerRef.current = wms;
  }, [activeLayer]);

  // Update volcano markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (volcanoLayerRef.current) {
      volcanoLayerRef.current.remove();
      volcanoLayerRef.current = null;
    }
    const group = L.layerGroup();
    (volcanoes || []).forEach((v) => {
      if (typeof v.lat !== "number" || typeof v.lon !== "number") return;
      const lvl = Number(v.level || 1);
      const color =
        lvl >= 4 ? "#dc2626" : lvl === 3 ? "#ea580c" : lvl === 2 ? "#d97706" : "#64748b";
      const marker = L.circleMarker([v.lat, v.lon], {
        radius: v.id === selectedId ? 8 : 6,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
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
  }, [volcanoes, selectedId, onSelectVolcano, inspectPoint]);

  // Update live earthquake markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (quakeLayerRef.current) {
      quakeLayerRef.current.remove();
      quakeLayerRef.current = null;
    }
    if (!showQuakes) return;
    const group = L.layerGroup();
    (geohazards?.earthquakes || []).forEach((eq) => {
      if (typeof eq.lat !== "number" || typeof eq.lon !== "number") return;
      const mag = Number(eq.magnitude || 3);
      const marker = L.circleMarker([eq.lat, eq.lon], {
        radius: Math.max(4, Math.min(13, (mag - 2.2) * 2.5)),
        color: eq.is_tsunamigenic ? "#dc2626" : "#0369a1",
        weight: 1.5,
        fillColor: eq.is_tsunamigenic ? "#ef4444" : "#38bdf8",
        fillOpacity: 0.5,
      }).bindTooltip(`M ${formatDecimalId(mag, 1)} · ${eq.location}`, { direction: "top" });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        inspectPoint(eq.lat, eq.lon);
      });
      marker.addTo(group);
    });
    group.addTo(map);
    quakeLayerRef.current = group;
  }, [geohazards, showQuakes, inspectPoint]);

  // Update user location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || typeof userLocation?.lat !== "number" || typeof userLocation?.lng !== "number") {
      return;
    }
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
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
  }, [userLocation]);

  // Toggle LISA Hotspot GeoJSON overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lisaLayerRef.current) {
      lisaLayerRef.current.remove();
      lisaLayerRef.current = null;
    }
    if (!showLisa) return;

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
  }, [showLisa, lisaGeojson, lisaLoading]);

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
    if (mapRef.current && userLocation?.lat && userLocation?.lng) {
      mapRef.current.flyTo([userLocation.lat, userLocation.lng], 10, { duration: 0.6 });
    }
  };

  return (
    <div className="relative w-full h-[calc(100vh-56px-62px)] md:h-[calc(100vh-56px)] min-h-[520px] overflow-hidden bg-[var(--surface-subtle)]">
      {/* Full-Bleed Map Canvas */}
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0" />

      {/* Top-Left Floating HUD: Search + Thematic Chips */}
      <div className="absolute top-3 left-3 right-3 sm:right-auto sm:w-[440px] lg:w-[520px] z-[450] space-y-2 pointer-events-none">
        <div className="pointer-events-auto rounded-[14px] border border-[var(--line)] bg-[var(--surface)]/95 shadow-sm p-2">
          <LocationSearchBox
            compact
            placeholder={t(lang, "map_search_placeholder")}
            locationStatus={locationStatus}
            onUseGps={() => {
              onUseGps?.();
              handleRecenterUser();
            }}
            onSelectLocation={(loc) => {
              inspectPoint(loc.lat, loc.lng, 11);
            }}
          />
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {WMS_CHIPS.map((chip) => {
            const active = activeLayer === chip.layer;
            return (
              <button
                key={chip.layer}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveLayer((prev) => (prev === chip.layer ? null : chip.layer))}
                className={`flex-none min-h-[34px] px-3 rounded-full border text-xs font-bold whitespace-nowrap shadow-sm transition-colors ${
                  active
                    ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={showRainRadar}
            onClick={() => setShowRainRadar((v) => !v)}
            className={`flex-none min-h-[34px] px-3 rounded-full border text-xs font-bold whitespace-nowrap shadow-sm transition-colors ${
              showRainRadar
                ? "bg-[#0284c7] border-[#0284c7] text-white"
                : "bg-[var(--surface)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]"
            }`}
          >
            {t(lang, "map_chip_radar")}
          </button>

          <button
            type="button"
            onClick={() => setShowQuakes((v) => !v)}
            className={`flex-none min-h-[34px] px-3 rounded-full border text-xs font-bold whitespace-nowrap shadow-sm transition-colors ${
              showQuakes
                ? "bg-[var(--ink)] border-[var(--ink)] text-[var(--surface)]"
                : "bg-[var(--surface)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]"
            }`}
          >
            {t(lang, "map_chip_quakes")}
          </button>

          <button
            type="button"
            onClick={() => setShowLisa((v) => !v)}
            className={`flex-none min-h-[34px] px-3 rounded-full border text-xs font-bold whitespace-nowrap shadow-sm transition-colors ${
              showLisa
                ? "bg-[var(--status-3)] border-[var(--status-3)] text-white"
                : "bg-[var(--surface)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]"
            }`}
          >
            {lisaLoading ? "..." : t(lang, "map_chip_lisa")}
          </button>
        </div>
      </div>

      {/* Bottom-Left Recenter GPS Button */}
      <button
        type="button"
        onClick={handleRecenterUser}
        aria-label="Fokus ke lokasi saya"
        title="Fokus ke lokasi saya"
        className="absolute left-3 bottom-24 z-[450] w-10 h-10 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] shadow-sm flex items-center justify-center"
      >
        <Crosshair size={18} aria-hidden="true" />
      </button>

      {/* Bottom-Left Basemap Switcher */}
      <div
        role="group"
        aria-label={lang === "en" ? "Basemap style" : "Pilihan tampilan peta"}
        className="absolute left-14 bottom-3 z-[450] inline-flex items-center rounded-[12px] border border-[var(--line)] bg-[var(--surface)]/95 p-1 gap-0.5 shadow-sm"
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

      {/* WMS Tile Error Notice */}
      {wmsTileError && (
        <div
          role="status"
          className="absolute left-14 bottom-16 z-[450] max-w-sm rounded-[10px] border border-[var(--status-2)] bg-[var(--surface)]/95 px-3 py-2 text-xs font-semibold text-[var(--ink)] shadow-sm"
        >
          Sebagian layer resmi PVMBG gagal dimuat sementara.
        </div>
      )}

      {/* Right Floating Drawer (Minimizable) */}
      {!drawerOpen ? (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="absolute top-3 right-3 z-[450] min-h-[40px] px-3.5 rounded-[12px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] shadow-sm inline-flex items-center gap-2 text-xs font-bold"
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
                        {citizenStatusLabel(pinData.risk.risk_level)}
                        <span className="ml-1.5 text-xs font-bold text-[var(--muted)] tabular-nums">
                          ({pinData.risk.risk_score}/100)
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

            {/* Collapsible Legend */}
            <div className="border-t border-[var(--line)] pt-3 space-y-2.5">
              <button
                type="button"
                onClick={() => setLegendOpen((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-extrabold text-[var(--ink)]"
              >
                <span>
                  {activeLayer
                    ? activeLegend.title
                    : lang === "en"
                      ? "Live Map Legend"
                      : "Legenda Peta Live"}
                </span>
                {legendOpen ? (
                  <ChevronDown size={15} aria-hidden="true" />
                ) : (
                  <ChevronRight size={15} aria-hidden="true" />
                )}
              </button>

              {legendOpen && (
                <div className="space-y-1.5">
                  {activeLayer ? (
                    activeLegend.items.map((item) => (
                      <div key={item.label} className="flex items-start gap-2 text-xs">
                        <span
                          className="w-3.5 h-3.5 rounded-[4px] border border-black/20 shrink-0 mt-0.5"
                          style={{ backgroundColor: item.color }}
                        />
                        <div>
                          <span className="font-bold text-[var(--ink)]">{item.label}</span>
                          <span className="text-[var(--muted)]">: {item.desc}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <>
                      <div className="flex items-start gap-2 text-xs">
                        <span className="w-3 h-3 rounded-full bg-[#ea580c] border border-white shrink-0 mt-0.5" />
                        <span className="text-[var(--muted)]">
                          <strong className="text-[var(--ink)]">
                            {lang === "en" ? "Active volcanoes" : "Gunung api"}
                          </strong>
                          : {lang === "en" ? "Reference catalog level I-III" : "Katalog referensi level I-III"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-xs">
                        <span className="w-3 h-3 rounded-full bg-[#38bdf8] border border-[#0369a1] shrink-0 mt-0.5" />
                        <span className="text-[var(--muted)]">
                          <strong className="text-[var(--ink)]">
                            {lang === "en" ? "Live earthquakes" : "Gempa live"}
                          </strong>
                          : {lang === "en" ? "Blue = normal, red = tsunami risk" : "Biru = biasa, merah = potensi tsunami"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-xs">
                        <span className="w-3 h-3 rounded-full bg-[#0284c7] border-2 border-white shrink-0 mt-0.5" />
                        <span className="text-[var(--muted)]">
                          <strong className="text-[var(--ink)]">
                            {lang === "en" ? "Inspect pin" : "Pin Cek Titik Ini"}
                          </strong>
                          : {lang === "en" ? "Selected map coordinate" : "Titik koordinat yang diklik"}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-xs">
                        <span className="w-3 h-3 rounded-[3px] bg-[#d7191c] shrink-0 mt-0.5" />
                        <span className="text-[var(--muted)]">
                          <strong className="text-[var(--ink)]">
                            {lang === "en" ? "LISA Hotspots" : "Hotspot LISA"}
                          </strong>
                          : {lang === "en" ? "Enable chip to show dense clusters" : "Aktifkan chip untuk melihat klaster padat"}
                        </span>
                      </div>
                      {showRainRadar && (
                        <div className="flex items-start gap-2 text-xs pt-1">
                          <span
                            className="w-3 h-3 rounded-[3px] shrink-0 mt-0.5"
                            style={{
                              background:
                                "linear-gradient(90deg, #38bdf8 0%, #facc15 55%, #ef4444 100%)",
                            }}
                          />
                          <span className="text-[var(--muted)]">
                            <strong className="text-[var(--ink)]">
                              {lang === "en" ? "Live Rain Radar" : "Radar Hujan Live"}
                            </strong>
                            : {radarMeta?.latest_wib_label ? `RainViewer (${radarMeta.latest_wib_label})` : "RainViewer"}
                          </span>
                        </div>
                      )}
                    </>
                  )}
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
