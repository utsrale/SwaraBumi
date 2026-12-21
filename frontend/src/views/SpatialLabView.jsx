import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Activity,
  AlertTriangle,
  Download,
  FlaskConical,
  Layers,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import ComplianceBanner from "../components/ComplianceBanner.jsx";
import EChartBox from "../components/EChartBox.jsx";
import {
  getAiAnomalies,
  getAiRiskAssessment,
  getSpatialExportUrl,
  getSpatialLisa,
  getSpatialSeismicity,
} from "../services/api.js";

const LISA_LEGEND = [
  { key: "HH", label: "High-High (Hotspot)", color: "#d7191c" },
  { key: "LL", label: "Low-Low (Coldspot)", color: "#2c7bb6" },
  { key: "HL", label: "High-Low (Outlier)", color: "#fdae61" },
  { key: "LH", label: "Low-High (Outlier)", color: "#abd9e9" },
  { key: "NS", label: "Tidak Signifikan", color: "#94a3b8" },
];

export default function SpatialLabView({
  userLocation,
  theme = "light",
  cvdMode = false,
  complianceProps,
}) {
  const [days, setDays] = useState(30);
  const [minMag, setMinMag] = useState(4.0);
  const [weightType, setWeightType] = useState("knn");
  const [briefMode, setBriefMode] = useState("warga"); // "warga" | "analis"

  const [lisaData, setLisaData] = useState(null);
  const [edaData, setEdaData] = useState(null);
  const [anomalyData, setAnomalyData] = useState(null);
  const [riskData, setRiskData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const geoLayerRef = useRef(null);

  const chartColors = useMemo(() => {
    const dark = theme === "dark";
    return {
      ink: dark ? "#f1f5f9" : "#0f172a",
      muted: dark ? "#94a3b8" : "#475569",
      line: dark ? "#334155" : "#e2e8f0",
      accent: cvdMode ? "#0072b2" : "#0f766e",
      warn: cvdMode ? "#e69f00" : "#d97706",
      danger: cvdMode ? "#d55e00" : "#dc2626",
      blue: "#2563eb",
    };
  }, [theme, cvdMode]);

  const userLat = Number(userLocation?.lat ?? -7.716);
  const userLng = Number(userLocation?.lng ?? userLocation?.lon ?? 110.355);

  // Fetch Spatial Analytics + Local AI datasets
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    (async () => {
      try {
        const [lisaRes, edaRes, anomRes, riskRes] = await Promise.all([
          getSpatialLisa({ days, minMag, weightType, k: 6, distanceKm: 350 }, controller.signal),
          getSpatialSeismicity({ days, minMag: Math.min(minMag, 3.5) }, controller.signal),
          getAiAnomalies({ days, minMag: Math.min(minMag, 3.5), contamination: 0.08 }, controller.signal),
          getAiRiskAssessment(userLat, userLng, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setLisaData(lisaRes);
        setEdaData(edaRes);
        setAnomalyData(anomRes);
        setRiskData(riskRes);
      } catch (err) {
        if (err.name === "AbortError") return;
        setError(err.message || "Gagal memuat data Lab Spasial & AI.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [days, minMag, weightType, userLat, userLng, reloadTick]);

  // Initialize Leaflet LISA Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: [-2.2, 118.0],
      zoom: 4,
      minZoom: 4,
      maxZoom: 10,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      if (geoLayerRef.current) {
        geoLayerRef.current.remove();
        geoLayerRef.current = null;
      }
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update LISA GeoJSON polygons on map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !lisaData?.geojson) return;

    if (geoLayerRef.current) {
      geoLayerRef.current.remove();
      geoLayerRef.current = null;
    }

    const layer = L.geoJSON(lisaData.geojson, {
      style: (feature) => {
        const props = feature?.properties || {};
        const isNs = props.cluster === "NS";
        return {
          color: isNs ? "#64748b" : "#0f172a",
          weight: isNs ? 0.6 : 1.5,
          fillColor: props.color || "#94a3b8",
          fillOpacity: isNs ? 0.35 : 0.72,
        };
      },
      onEachFeature: (feature, fLayer) => {
        const p = feature?.properties || {};
        fLayer.bindPopup(
          `<div style="font-size:12px;line-height:1.45">
            <strong>${p.cluster_label || p.cluster}</strong><br/>
            Sel: <code>${p.cell_id}</code> (${p.lat}, ${p.lon})<br/>
            Jumlah Gempa: <b>${p.event_count}</b> | Maks: <b>M ${p.max_magnitude}</b><br/>
            Local Moran's I: <b>${p.local_moran_i}</b> (p=${p.p_value})
          </div>`
        );
      },
    }).addTo(map);

    geoLayerRef.current = layer;
  }, [lisaData]);

  // ECharts: Daily Seismic EWMA & CUSUM
  const controlChartOption = useMemo(() => {
    const dates = edaData?.daily_series?.dates || [];
    const counts = edaData?.daily_series?.counts || [];
    const cc = edaData?.daily_series?.control_chart || {};
    const ewma = cc.ewma_series || [];
    const ucl = cc.ucl;

    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: {
        top: 4,
        textStyle: { color: chartColors.muted, fontSize: 11 },
      },
      grid: { left: 42, right: 20, top: 38, bottom: 26 },
      xAxis: {
        type: "category",
        data: dates.map((d) => d.slice(5)),
        axisLabel: { color: chartColors.muted, fontSize: 10 },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      yAxis: {
        type: "value",
        min: 0,
        axisLabel: { color: chartColors.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: chartColors.line } },
      },
      series: [
        {
          name: "Gempa/Hari",
          type: "bar",
          data: counts,
          barMaxWidth: 14,
          itemStyle: { color: chartColors.accent, opacity: 0.35, borderRadius: [3, 3, 0, 0] },
        },
        {
          name: "EWMA",
          type: "line",
          smooth: true,
          data: ewma,
          lineStyle: { color: chartColors.accent, width: 2.5 },
          itemStyle: { color: chartColors.accent },
          markLine:
            ucl != null
              ? {
                  silent: true,
                  symbol: "none",
                  data: [
                    {
                      yAxis: ucl,
                      lineStyle: { color: chartColors.danger, type: "dashed" },
                      label: { formatter: `UCL (${ucl})`, color: chartColors.danger, fontSize: 10 },
                    },
                  ],
                }
              : undefined,
        },
      ],
    };
  }, [edaData, chartColors]);

  // ECharts: Gutenberg-Richter Magnitude Distribution
  const gutenbergOption = useMemo(() => {
    const bins = edaData?.gutenberg_richter?.bins || [];
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: {
        top: 4,
        textStyle: { color: chartColors.muted, fontSize: 11 },
      },
      grid: { left: 42, right: 44, top: 38, bottom: 26 },
      xAxis: {
        type: "category",
        data: bins.map((b) => b.bin_label),
        axisLabel: { color: chartColors.muted, fontSize: 10 },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      yAxis: [
        {
          type: "value",
          name: "Jumlah",
          nameTextStyle: { color: chartColors.muted, fontSize: 10 },
          axisLabel: { color: chartColors.muted, fontSize: 10 },
          splitLine: { lineStyle: { color: chartColors.line } },
        },
        {
          type: "value",
          name: "log10(N>=M)",
          nameTextStyle: { color: chartColors.muted, fontSize: 10 },
          axisLabel: { color: chartColors.muted, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Frekuensi",
          type: "bar",
          data: bins.map((b) => b.count),
          itemStyle: { color: chartColors.blue, opacity: 0.45, borderRadius: [3, 3, 0, 0] },
        },
        {
          name: "log10(N>=M)",
          type: "line",
          yAxisIndex: 1,
          data: bins.map((b) => b.log10_cumulative),
          lineStyle: { color: chartColors.warn, width: 2.5 },
          itemStyle: { color: chartColors.warn },
        },
      ],
    };
  }, [edaData, chartColors]);

  // ECharts: Open-Meteo 7d + Forecast Rainfall
  const rainfallOption = useMemo(() => {
    const daily = riskData?.weather?.daily || {};
    const dates = daily.dates || [];
    const rain = daily.precipitation_mm || [];
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 40, right: 16, top: 20, bottom: 24 },
      xAxis: {
        type: "category",
        data: dates.map((d) => d.slice(5)),
        axisLabel: { color: chartColors.muted, fontSize: 10 },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      yAxis: {
        type: "value",
        name: "mm",
        nameTextStyle: { color: chartColors.muted, fontSize: 10 },
        axisLabel: { color: chartColors.muted, fontSize: 10 },
        splitLine: { lineStyle: { color: chartColors.line } },
      },
      series: [
        {
          name: "Curah Hujan (mm)",
          type: "bar",
          data: rain,
          itemStyle: { color: chartColors.blue, borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [riskData, chartColors]);

  const globalMoran = lisaData?.global_moran;
  const qc = lisaData?.qc;
  const gr = edaData?.gutenberg_richter;
  const summaryCounts = lisaData?.summary_counts || {};
  const anomalies = anomalyData?.anomalies || [];

  return (
    <div className="px-4 sm:px-6 py-5 space-y-6 pb-20 md:pb-10">
      {/* Header & Controls */}
      <section className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] text-xs font-bold text-[var(--accent)]">
              <FlaskConical size={14} aria-hidden="true" />
              Dual-Mode: Spatial Analytics & Local AI Workbench
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)]">
              Lab Spasial &amp; Skor Risiko Multi-Bahaya
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] max-w-2xl">
              Pipeline GIS (CRS QC, Spatial Weights, Global Moran&apos;s I, LISA Hotspot, Gutenberg-Richter) &amp;
              Machine Learning lokal (Isolation Forest &amp; Explainable Risk Scorer) berbasis data terbuka permanen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getSpatialExportUrl("geojson", days, minMag)}
              download
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-xs font-bold text-[var(--ink)] hover:border-[var(--accent)]"
            >
              <Download size={14} aria-hidden="true" />
              GeoJSON (QGIS)
            </a>
            <a
              href={getSpatialExportUrl("csv", days, minMag)}
              download
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-xs font-bold text-[var(--ink)] hover:border-[var(--accent)]"
            >
              <Download size={14} aria-hidden="true" />
              CSV (AI Scored)
            </a>
            <a
              href={getSpatialExportUrl("markdown", days, minMag)}
              download
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] text-xs font-bold"
            >
              <Download size={14} aria-hidden="true" />
              Laporan MD
            </a>
          </div>
        </div>

        {/* Parameter Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--line)]">
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            Jendela Waktu:
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] font-bold"
            >
              <option value={14}>14 Hari</option>
              <option value={30}>30 Hari</option>
              <option value={60}>60 Hari</option>
              <option value={90}>90 Hari</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            Bobot Spasial (W):
            <select
              value={weightType}
              onChange={(e) => setWeightType(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] font-bold"
            >
              <option value="knn">k-Nearest Neighbors (k=6)</option>
              <option value="distance_band">Distance Band (350 km)</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            Min. Magnitudo LISA:
            <select
              value={minMag}
              onChange={(e) => setMinMag(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] font-bold"
            >
              <option value={3.5}>M 3.5+</option>
              <option value={4.0}>M 4.0+</option>
              <option value={4.5}>M 4.5+</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={loading}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-xs font-bold text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {loading ? "Menghitung..." : "Hitung Ulang"}
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-[12px] border border-[var(--status-4)] bg-[var(--surface)] p-4 flex items-center gap-3 text-sm text-[var(--status-4)]">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[14px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="text-xs font-semibold text-[var(--muted)]">Global Moran&apos;s I</div>
          <div className="text-2xl font-extrabold text-[var(--ink)] mt-1 tabular-nums">
            {globalMoran ? globalMoran.I : "—"}
          </div>
          <div className="text-xs text-[var(--muted)] mt-1">
            {globalMoran ? `p = ${globalMoran.p_value} · ${globalMoran.pattern}` : "Memuat..."}
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="text-xs font-semibold text-[var(--muted)]">Hotspot LISA (HH)</div>
          <div className="text-2xl font-extrabold text-[var(--status-4)] mt-1 tabular-nums">
            {summaryCounts.HH ?? "—"} <span className="text-sm font-semibold text-[var(--muted)]">sel</span>
          </div>
          <div className="text-xs text-[var(--muted)] mt-1">
            Outlier HL/LH: {(summaryCounts.HL ?? 0) + (summaryCounts.LH ?? 0)} · Coldspot LL: {summaryCounts.LL ?? 0}
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="text-xs font-semibold text-[var(--muted)]">Gutenberg-Richter b-value</div>
          <div className="text-2xl font-extrabold text-[var(--ink)] mt-1 tabular-nums">
            {gr?.b_value ?? "—"}
          </div>
          <div className="text-xs text-[var(--muted)] mt-1">
            {gr?.mc != null ? `Mc = M ${gr.mc} (±${gr.b_std_err})` : "Menghitung katalog..."}
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="text-xs font-semibold text-[var(--muted)]">GIS Data QC ({qc?.crs || "EPSG:4326"})</div>
          <div className="text-2xl font-extrabold text-[var(--ink)] mt-1 tabular-nums">
            {qc ? `${qc.valid_count}/${qc.total_raw}` : "—"}
          </div>
          <div className="text-xs text-[var(--muted)] mt-1">
            Anomali Isolation Forest: {anomalyData?.anomaly_count ?? 0} event
          </div>
        </div>
      </section>

      {/* Section 1: LISA Map + Explainable Risk Scorer */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LISA Map */}
        <div className="lg:col-span-7 rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers size={18} className="text-[var(--accent)]" aria-hidden="true" />
              <h2 className="text-base font-extrabold text-[var(--ink)]">
                Peta Klaster Spasial LISA (p &lt; 0.05)
              </h2>
            </div>
            <span className="text-xs text-[var(--muted)]">
              Grid {lisaData?.weights?.n_units ?? 0} sel · {lisaData?.weights?.weight_type || weightType}
            </span>
          </div>

          <div
            ref={mapContainerRef}
            className="w-full h-[340px] rounded-[12px] border border-[var(--line)] overflow-hidden z-10"
          />

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
            {LISA_LEGEND.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-sm inline-block border border-black/20"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {/* Explainable Location Risk + Deterministic AI Brief */}
        <div className="lg:col-span-5 rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin size={18} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[var(--ink)] truncate">
                  Skor Risiko Lokasi (XAI)
                </h2>
                <p className="text-xs text-[var(--muted)] truncate">
                  {userLocation?.label || "Lokasi Aktif"} ({userLat.toFixed(2)}, {userLng.toFixed(2)})
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                {riskData ? `${riskData.risk_score}` : "—"}
                <span className="text-xs font-semibold text-[var(--muted)]">/100</span>
              </div>
              <div className="text-xs font-bold text-[var(--accent)]">
                {riskData?.risk_level || "Memuat"}
              </div>
            </div>
          </div>

          {/* 4 Factor Bars */}
          <div className="space-y-2.5">
            {(riskData?.factors || []).map((f) => (
              <div key={f.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink)]">
                    {f.label} ({Math.round(f.weight * 100)}%)
                  </span>
                  <span className="font-bold text-[var(--muted)] tabular-nums">
                    {f.score}/100
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${Math.min(100, Math.max(4, f.score))}%` }}
                  />
                </div>
                <div className="text-[11px] text-[var(--muted)]">{f.detail}</div>
              </div>
            ))}
          </div>

          {/* Deterministic AI Brief Toggle */}
          {riskData?.brief && (
            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface-subtle)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--ink)]">
                  Ringkasan AI Lokal (Deterministik)
                </span>
                <div className="inline-flex rounded-[8px] border border-[var(--line)] bg-[var(--surface)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBriefMode("warga")}
                    className={`px-2 py-0.5 rounded-[6px] font-bold ${
                      briefMode === "warga"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "text-[var(--muted)]"
                    }`}
                  >
                    Warga
                  </button>
                  <button
                    type="button"
                    onClick={() => setBriefMode("analis")}
                    className={`px-2 py-0.5 rounded-[6px] font-bold ${
                      briefMode === "analis"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "text-[var(--muted)]"
                    }`}
                  >
                    Analis
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink)]">
                {briefMode === "warga"
                  ? riskData.brief.citizen_brief
                  : riskData.brief.analyst_brief}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: EDA Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity size={16} className="text-[var(--accent)]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-[var(--ink)]">
              Kontrol EWMA &amp; CUSUM Seismik Harian
            </h3>
          </div>
          <EChartBox option={controlChartOption} height={240} />
        </div>

        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity size={16} className="text-[var(--accent)]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-[var(--ink)]">
              Kurva Gutenberg-Richter (Magnitudo)
            </h3>
          </div>
          <EChartBox option={gutenbergOption} height={240} />
        </div>

        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity size={16} className="text-[var(--accent)]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-[var(--ink)]">
              Curah Hujan 7h Lalu &amp; Prakiraan 7h (Open-Meteo)
            </h3>
          </div>
          <EChartBox option={rainfallOption} height={240} />
        </div>
      </section>

      {/* Section 3: Isolation Forest Anomalies */}
      <section className="rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={18} className="text-[var(--status-3)]" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-[var(--ink)]">
              Deteksi Anomali Multivariat — Isolation Forest (scikit-learn)
            </h2>
          </div>
          <span className="text-xs text-[var(--muted)]">
            {anomalyData?.anomaly_count ?? 0} anomali dari {anomalyData?.sample_size ?? 0} event
          </span>
        </div>

        {anomalies.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            Belum ada kejadian gempa yang terdeteksi sebagai anomali multivariat pada jendela filter saat ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 pr-3 font-bold">Lokasi</th>
                  <th className="py-2 pr-3 font-bold">Mag / Kedalaman</th>
                  <th className="py-2 pr-3 font-bold">Gunung Terdekat</th>
                  <th className="py-2 pr-3 font-bold">Skor Anomali</th>
                  <th className="py-2 font-bold">Penjelasan Fitur Dominan</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.slice(0, 8).map((ev) => (
                  <tr key={ev.id} className="border-b border-[var(--line)] last:border-0">
                    <td className="py-2.5 pr-3 font-semibold text-[var(--ink)]">
                      {ev.location}
                      <div className="text-[11px] font-normal text-[var(--muted)]">{ev.reported_at}</div>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums text-[var(--ink)]">
                      <b>M {ev.magnitude}</b> · {ev.depth_km} km
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--muted)]">{ev.nearest_volcano}</td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded-full bg-[var(--gempa-bg)] text-[var(--gempa-ink)] font-bold tabular-nums">
                        {ev.anomaly_score}
                      </span>
                    </td>
                    <td className="py-2.5 text-[var(--ink)]">{ev.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {complianceProps && <ComplianceBanner {...complianceProps} />}
    </div>
  );
}
