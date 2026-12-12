import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet.heat";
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
  const heatRef = useRef(null);
  const userMarkerRef = useRef(null);
  const lineRef = useRef(null);
  const wmsRef = useRef(null);

  const [activeLayer, setActiveLayer] = useState(
    () => WMS_FOR_FILTER[initialFilter] || "pmbgi:KRB_GA_2023_KSP"
  );
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showLocPicker, setShowLocPicker] = useState(false);
  const [locationInfo, setLocationInfo] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [selectedInspect, setSelectedInspect] = useState(null);
  const [wmsTileError, setWmsTileError] = useState(false);
  const [wmsLoadedAt, setWmsLoadedAt] = useState(null);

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

  const landslides = useMemo(
    () =>
      (geohazards?.landslides || []).map((ls) => ({
        ...ls,
        distanceKm: haversineKm(userLocation.lat, userLocation.lng, ls.lat, ls.lon),
      })),
    [geohazards, userLocation]
  );

  const activeTarget = useMemo(() => {
    if (selectedInspect?.type === "earthquake" && selectedInspect.item) {
      return {
        type: "earthquake",
        lat: selectedInspect.item.lat,
        lon: selectedInspect.item.lon,
        item: selectedInspect.item,
      };
    }
    if (selectedInspect?.type === "landslide" && selectedInspect.item) {
      return {
        type: "landslide",
        lat: selectedInspect.item.lat,
        lon: selectedInspect.item.lon,
        item: selectedInspect.item,
      };
    }
    return selectedVolcano
      ? {
          type: "volcano",
          lat: selectedVolcano.lat,
          lon: selectedVolcano.lon,
          item: selectedVolcano,
        }
      : null;
  }, [selectedInspect, selectedVolcano]);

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
      heatRef.current = null;
      userMarkerRef.current = null;
      lineRef.current = null;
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

  // Render markers for volcanoes, earthquakes, landslides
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
    const landslideColor = readVar("--longsor-ink");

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

    earthquakes.forEach((eq) => {
      if (typeof eq.lat !== "number" || typeof eq.lon !== "number") return;
      const isSelected =
        activeTarget?.type === "earthquake" && activeTarget.item?.id === eq.id;
      const marker = L.circleMarker([eq.lat, eq.lon], {
        radius: isSelected ? 9 : 6 + Math.min(4, Number(eq.magnitude || 2) * 0.5),
        fillColor: quakeColor,
        color: isSelected ? inkStroke : surfaceStroke,
        weight: isSelected ? 2.5 : 1.5,
        fillOpacity: 0.9,
      }).addTo(group);

      marker.on("click", () =>
        setSelectedInspect({ type: "earthquake", item: eq })
      );
      marker.bindTooltip(
        `Gempa M ${formatDecimalId(eq.magnitude, 1)}, ${eq.location}`,
        { direction: "top" }
      );
    });

    landslides.forEach((ls) => {
      if (typeof ls.lat !== "number" || typeof ls.lon !== "number") return;
      const isSelected =
        activeTarget?.type === "landslide" && activeTarget.item?.id === ls.id;
      const marker = L.circleMarker([ls.lat, ls.lon], {
        radius: isSelected ? 8 : 6,
        fillColor: landslideColor,
        color: isSelected ? inkStroke : surfaceStroke,
        weight: isSelected ? 2.5 : 1.5,
        fillOpacity: 0.9,
      }).addTo(group);

      marker.on("click", () =>
        setSelectedInspect({ type: "landslide", item: ls })
      );
      marker.bindTooltip(`Gerakan Tanah: ${ls.title}`, { direction: "top" });
    });
  }, [
    volcanoes,
    earthquakes,
    landslides,
    selectedId,
    activeTarget,
    onSelectVolcano,
  ]);

  // Render user GPS marker + dashed connection line + fit bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) map.removeLayer(userMarkerRef.current);
    if (lineRef.current) {
      map.removeLayer(lineRef.current);
      lineRef.current = null;
    }

    const styles = getComputedStyle(document.documentElement);
    const infoAccent = styles.getPropertyValue("--info-accent").trim();
    const surfaceColor = styles.getPropertyValue("--surface").trim();
    const accentColor = styles.getPropertyValue("--accent").trim();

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
      lineRef.current = L.polyline(
        [
          [userLocation.lat, userLocation.lng],
          [activeTarget.lat, activeTarget.lon],
        ],
        {
          color: accentColor,
          weight: 2,
          dashArray: "6 6",
          opacity: 0.85,
        }
      ).addTo(map);

      map.fitBounds(
        [
          [userLocation.lat, userLocation.lng],
          [activeTarget.lat, activeTarget.lon],
        ],
        { padding: [48, 48], maxZoom: 10, animate: true }
      );
    } else {
      map.setView([userLocation.lat, userLocation.lng], 9);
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

  // Sync Leaflet.heat layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (heatRef.current) {
      map.removeLayer(heatRef.current);
      heatRef.current = null;
    }
    const pts = hazardsDensity?.density?.points || [];
    if (showHeatmap && pts.length > 0 && typeof L.heatLayer === "function") {
      heatRef.current = L.heatLayer(pts, {
        radius: 26,
        blur: 18,
        maxZoom: 12,
      }).addTo(map);
    }
  }, [hazardsDensity, showHeatmap]);

  const activeLayerTitle =
    SHORT_LAYER_TITLES[activeLayer] ||
    (wmsLayers || []).find((l) => l.layer === activeLayer)?.title ||
    "KRB Gunungapi";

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
      {/* Header (exact 09_peta_bahaya_krb_gunungapi) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
            Peta bahaya
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Layer resmi PVMBG, ditampilkan apa adanya
          </p>
        </div>

        {/* Horizontal Pill Selector for Official WMS Layers */}
        <nav aria-label="Layer peta" className="flex flex-wrap gap-2">
          {(wmsLayers?.length > 0
            ? wmsLayers
            : [
                { layer: "pmbgi:KRB_GA_2023_KSP", title: "KRB Gunungapi" },
                { layer: "pmbgi:ga_rek", title: "Zona Rekomendasi" },
                { layer: "pmbgi:krb_gempa_bumi_indonesia", title: "Gempa bumi" },
                { layer: "pmbgi:krb_tsunami_indonesia", title: "Tsunami" },
                {
                  layer: "pmbgi:peta_potensi_tsunami_indonesia",
                  title: "Potensi Tsunami",
                },
              ]
          ).map((item) => {
            const on = activeLayer === item.layer;
            const label = SHORT_LAYER_TITLES[item.layer] || item.title;
            return (
              <button
                key={item.layer}
                type="button"
                onClick={() => setActiveLayer(item.layer)}
                aria-current={on ? "page" : undefined}
                className={`min-h-[40px] px-3.5 rounded-full border text-xs transition-colors ${
                  on
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                    : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] font-semibold hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            aria-pressed={showHeatmap}
            className={`min-h-[40px] px-3.5 rounded-full border text-xs transition-colors ${
              showHeatmap
                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)] font-bold"
                : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] font-semibold"
            }`}
          >
            Sebaran Gempa
          </button>
        </nav>
      </div>

      {/* Full-Width Interactive Map Frame */}
      <div className="space-y-4">
        <div className="rounded-[16px] overflow-hidden relative border border-[var(--line)]">
          <div
            ref={mapContainerRef}
            className="w-full h-[380px] sm:h-[480px] lg:h-[65vh] lg:min-h-[480px] lg:max-h-[680px]"
          />
          <div className="pointer-events-none absolute left-3 top-3 z-[400] bg-[var(--surface)] border border-[var(--line)] rounded-full px-3 py-1.5 text-xs font-bold text-[var(--ink)]">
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

        {/* 2-Column Info Bar Below Map: Lokasi Saya (left) + Legenda (right) */}
        <div className="grid grid-cols-1 md:grid-cols-12 border-y border-[var(--line)] divide-y md:divide-y-0 md:divide-x divide-[var(--line)]">
          {/* Lokasi Saya Section */}
          <section
            aria-label="Lokasi saya"
            className="md:col-span-7 py-4 md:pr-6 space-y-3"
          >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[var(--info-bg)] text-[var(--info-accent)] flex items-center justify-center shrink-0">
            <MapPin size={20} strokeWidth={1.9} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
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
            <div className="text-base font-extrabold text-[var(--ink)]">
              {userLocation.label}
            </div>
            {userLocation.id === "gps" &&
              typeof userLocation.lat === "number" &&
              typeof userLocation.lng === "number" && (
                <div className="text-xs font-semibold text-[var(--muted)]">
                  Koordinat: {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                  {userLocation.accuracyM ? ` · ±${userLocation.accuracyM} m` : ""}
                </div>
              )}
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
                ? "Memeriksa posisi terhadap zona bahaya PVMBG..."
                : locationInfo?.data?.note
                  ? `${locationInfo.data.note} `
                  : ""}
              {activeTargetDistKm != null
                ? `Jarak ke objek terpilih: ${formatDecimalId(
                    activeTargetDistKm,
                    1
                  )} km. `
                : ""}
              Di luar zona bukan berarti bebas risiko. Tetap ikuti arahan BPBD.
            </div>
          </div>
        </div>

        {showLocPicker && (
          <div className="pt-2.5 border-t border-[var(--line)] grid grid-cols-2 gap-1.5">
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
      </section>

          {/* Legend Section */}
          <section
            aria-label="Legenda peta resmi"
            className="md:col-span-5 py-4 md:pl-6 space-y-2.5"
          >
        <div className="text-xs font-bold text-[var(--muted)]">
          {activeLayer === "pmbgi:KRB_GA_2023_KSP" || activeLayer === "pmbgi:ga_rek"
            ? "Kawasan rawan bencana gunung api (resmi PVMBG)"
            : `Tingkat kerawanan ${activeLayerTitle} (resmi PVMBG)`}
        </div>
        {activeLayer === "pmbgi:KRB_GA_2023_KSP" ||
        activeLayer === "pmbgi:ga_rek" ? (
          <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-[10px] bg-[var(--status-2)] shrink-0" />
              <span>KRB I</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-[10px] bg-[var(--accent)] shrink-0" />
              <span>KRB II</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-[10px] bg-[var(--status-4)] shrink-0" />
              <span>KRB III</span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-[10px] bg-[var(--status-2)] shrink-0" />
              <span>Rendah</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-[10px] bg-[var(--accent)] shrink-0" />
              <span>Menengah</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded-[10px] bg-[var(--status-4)] shrink-0" />
              <span>Tinggi</span>
            </div>
          </div>
        )}
          </section>
        </div>

        <ComplianceBanner {...complianceProps} />
      </div>
    </div>
  );
}
