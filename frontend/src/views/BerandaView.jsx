import React, { useMemo, useState } from "react";
import ComplianceBanner from "../components/ComplianceBanner.jsx";
import EChartBox from "../components/EChartBox.jsx";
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

const RADIUS_OPTIONS = [50, 100, 250];
const HAZARD_FILTERS = [
  { id: "semua", label: "Semua" },
  { id: "gunung_api", label: "Gunung api" },
  { id: "gempa_bumi", label: "Gempa bumi" },
  { id: "tsunami", label: "Tsunami" },
  { id: "gerakan_tanah", label: "Gerakan tanah" },
];

function BackHeader({ title, subtitle, onBack }) {
  return (
    <div className="px-4 sm:px-6 pt-4 flex items-center gap-3 max-w-[820px] w-full mx-auto">
      <button
        type="button"
        onClick={onBack}
        aria-label="Kembali ke Beranda"
        className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--line-strong)]"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 6-6 6 6 6" />
        </svg>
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

function VolcanoIconTile() {
  return (
    <div className="w-11 h-11 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 20 9.5 8h5L21 20z" />
        <path d="M9.5 8 8 4.5M12 7V3.5M14.5 8 16 4.5" />
      </svg>
    </div>
  );
}

function QuakeIconTile() {
  return (
    <div className="w-11 h-11 rounded-[10px] bg-[var(--gempa-bg)] text-[var(--gempa-ink)] flex items-center justify-center shrink-0">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2.5 12h4l2-6 3.5 12 2.5-9 1.5 3h5.5" />
      </svg>
    </div>
  );
}

function TsunamiIconTile() {
  return (
    <div className="w-11 h-11 rounded-[10px] bg-[var(--tsunami-bg)] text-[var(--tsunami-ink)] flex items-center justify-center shrink-0">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2.5 11c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-1 3-1.5" />
        <path d="M2.5 17c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-1 3-1.5" />
      </svg>
    </div>
  );
}

function LandslideIconTile() {
  return (
    <div className="w-11 h-11 rounded-[10px] bg-[var(--longsor-bg)] text-[var(--longsor-ink)] flex items-center justify-center shrink-0">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 7l18 11" />
        <path d="M3 20h18" />
      </svg>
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
}) {
  const [scope, setScope] = useState("nasional");
  const [hazardFilter, setHazardFilter] = useState("semua");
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
        hazardFilter,
        scope,
      }),
    [
      sortedVolcanoes,
      enrichedEarthquakes,
      tsunamiInfo,
      enrichedLandslides,
      hazardFilter,
      scope,
    ]
  );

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

  const trendOption = useMemo(() => {
    const cc = analytics?.analytics?.control_chart;
    const seriesData = cc?.ewma_series || [];
    const labels = seriesData.map((_, idx) => `H-${seriesData.length - idx}`);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 42, right: 78, top: 24, bottom: 28 },
      xAxis: {
        type: "category",
        data: labels,
        axisLabel: { color: chartColors.muted, fontSize: 12 },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: chartColors.muted, fontSize: 12 },
        splitLine: { lineStyle: { color: chartColors.line } },
      },
      series: [
        {
          name: "Aktivitas Harian",
          type: "line",
          smooth: true,
          data: seriesData,
          lineStyle: { color: chartColors.accent, width: 2.5 },
          itemStyle: { color: chartColors.accent },
          markLine: {
            silent: true,
            symbol: "none",
            data: cc?.ucl != null
              ? [
                  {
                    yAxis: cc.ucl,
                    name: "Batas Biasa",
                    lineStyle: { color: chartColors.awas, type: "dashed" },
                    label: { formatter: "Batas Biasa", color: chartColors.awas },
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
          subtitle="Daftar resmi MAGMA Indonesia, PVMBG"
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
                Status resmi MAGMA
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
                <EChartBox option={trendOption} height={210} />
              </div>
            )}

            <p className="text-xs text-[var(--muted)]">
              Grafik menunjukkan garis rata-rata harian dibandingkan batas kebiasaan gunung ini ({zscore?.sample_size ?? 0} hari terakhir). Bukan prakiraan dan bukan pengganti status resmi PVMBG.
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
                  Angin paling sering membawa abu ke arah{" "}
                  <strong>{dominantWind.label}</strong>
                  {vona?.mean_ash_height_m != null
                    ? ` dengan rata-rata tinggi kolom abu ${formatDecimalId(
                        vona.mean_ash_height_m,
                        0
                      )} meter.`
                    : "."}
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
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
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
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--accent-hover)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0 mt-0.5"
            >
              <path d="M12 3.5 2.5 20h19z" />
              <path d="M12 10v4.5M12 17.5h.01" />
            </svg>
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
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--muted)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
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

        {/* Nasional / Sekitar Saya Segmented Control + NERV-style + Watchlist Button */}
        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
          <div
            role="group"
            aria-label="Cakupan wilayah"
            className="bg-[var(--surface-subtle)] rounded-[16px] p-1 flex gap-1 flex-1 md:w-[300px]"
          >
            <button
              type="button"
              onClick={() => setScope("nasional")}
              aria-pressed={scope === "nasional"}
              className={`flex-1 min-h-[44px] rounded-[10px] text-sm font-bold transition-colors ${
                scope === "nasional"
                  ? "bg-[var(--ink)] text-[var(--surface)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              Nasional
            </button>
            <button
              type="button"
              onClick={() => setScope("sekitar")}
              aria-pressed={scope === "sekitar"}
              className={`flex-1 min-h-[44px] rounded-[10px] text-sm font-bold transition-colors ${
                scope === "sekitar"
                  ? "bg-[var(--ink)] text-[var(--surface)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              Sekitar saya
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowLocDrawer((v) => !v)}
            aria-label="Tambah atau kelola lokasi pantauan"
            aria-expanded={showLocDrawer}
            title="Tambah lokasi pantauan"
            className="w-11 h-11 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] shrink-0 flex items-center justify-center transition-colors"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {showLocDrawer ? (
                <path d="M18 6 6 18M6 6l12 12" />
              ) : (
                <path d="M12 5v14M5 12h14" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Radius & GPS Bar when Sekitar saya is selected */}
      {scope === "sekitar" && (
        <div className="border-y border-[var(--line)] py-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold text-[var(--ink)] min-w-0 truncate">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--info-accent)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0"
              >
                <path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z" />
                <circle cx="12" cy="10" r="2.3" />
              </svg>
              <span className="truncate">
                Radius {radiusKm} km,{" "}
                {locationStatus === "detecting"
                  ? "Mendeteksi GPS..."
                  : userLocation.label.split(",")[0]}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowLocDrawer((v) => !v)}
              className="font-bold text-[var(--accent-hover)] shrink-0 min-h-[32px] px-1"
            >
              {showLocDrawer ? "Tutup" : "Ubah"}
            </button>
          </div>

          {savedLocations.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-1">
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
        </div>
      )}

      {showLocDrawer && (
        <section
          aria-label="Kelola lokasi pantauan dan radius"
          className="border-y border-[var(--line)] py-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold uppercase tracking-wider text-[var(--muted)]">
                Lokasi Pantauan ({1 + savedLocations.length})
              </span>
              <div className="text-xs text-[var(--muted)] mt-0.5">
                Posisi aktif: <strong className="text-[var(--ink)]">{userLocation.label}</strong>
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

          {locationStatus === "denied" && (
            <p className="text-xs text-[var(--muted)]">
              Izin GPS tidak aktif. Pilih atau simpan lokasi keluarga/kota pantauan di bawah ini.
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
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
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
                    ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                    : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--muted)]"
                }`}
              >
                {r} km
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Responsive 2-Column Main Grid on Desktop/Tablet (8:4 Editorial) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column on Desktop: Posisi Aktif + Legenda + Atribusi */}
        <div className="lg:col-span-4 lg:order-2 space-y-4 lg:sticky lg:top-20">
          {/* Posisi Anda & Pintas Peta KRB */}
          <section
            aria-label="Posisi Anda dan Peta KRB"
            className="border-y border-[var(--line)] py-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Posisi aktif ({1 + savedLocations.length} lokasi dipantau)
                </div>
                <div className="text-base font-extrabold text-[var(--ink)] truncate mt-0.5">
                  {locationStatus === "detecting"
                    ? "Mendeteksi lokasi GPS..."
                    : userLocation.label}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLocDrawer((v) => !v)}
                className="text-xs font-bold text-[var(--accent-hover)] min-h-[32px] px-1 shrink-0"
              >
                {showLocDrawer ? "Tutup" : "Ubah"}
              </button>
            </div>

            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {nearbyAlert
                ? `Terdekat: ${nearbyAlert.name} (${formatDecimalId(nearbyAlert.distanceKm, 0)} km). Cek posisi koordinat Anda terhadap zona KRB resmi PVMBG.`
                : `Pantauan aktif radius ${radiusKm} km. Buka peta untuk melihat 5 layer resmi PVMBG.`}
            </p>

            <button
              type="button"
              onClick={() => onOpenPeta(hazardFilter)}
              className="w-full min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <span>Cek posisi di Peta KRB</span>
            </button>
          </section>

          <ComplianceBanner {...complianceProps} />

          {/* Desktop Legend Section (hidden on mobile where it sits at bottom) */}
          <section
            aria-label="Legenda level status gunung api"
            className="hidden lg:block border-y border-[var(--line)] py-4 space-y-2.5"
          >
            <div className="text-xs font-bold text-[var(--muted)]">
              Level status gunung api (resmi MAGMA)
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
              className="w-full min-h-[44px] flex items-center justify-center text-sm font-bold text-[var(--accent-hover)]"
            >
              Lihat semua gunung api ({enrichedVolcanoes.length})
            </button>
          </section>
        </div>

        {/* Left Column on Desktop: Filters + Vertical Timeline */}
        <div className="lg:col-span-8 lg:order-1 lg:border-r lg:border-[var(--line)] lg:pr-6 space-y-4 min-w-0">

          {/* 5 Hazard Filter Pills */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
            {HAZARD_FILTERS.map((f) => {
              const on = hazardFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHazardFilter(f.id)}
                  aria-pressed={on}
                  className={`flex-none rounded-full px-4 py-2 min-h-[40px] border text-xs whitespace-nowrap transition-colors ${
                    on
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-bold"
                      : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] font-semibold hover:text-[var(--ink)]"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

      {/* Chronological 4-Hazard Vertical Timeline (NERV-inspired) */}
      <section aria-label="Linimasa kejadian geologi" className="space-y-4">
        {timelineGroups.length === 0 ? (
          <EmptyState
            title="Belum ada kejadian pada filter ini"
            description={`Tidak ada kejadian tercatat dalam radius ${radiusKm} km untuk kategori yang dipilih.`}
          />
        ) : (
          timelineGroups.map((group) => (
            <div key={group.dateGroup} className="space-y-1">
              <div className="flex items-center gap-2 py-1.5">
                <div className="w-12 shrink-0" />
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
                        className={`w-12 shrink-0 text-right pr-1 font-mono text-xs tabular-nums ${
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
                              ? "w-8 h-8 mt-2"
                              : "w-6 h-6 mt-2"
                          }`}
                        >
                          {item.hazardType === "gunung_api" && (
                            <svg
                              width={item.prominent ? 16 : 12}
                              height={item.prominent ? 16 : 12}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M3 20 9.5 8h5L21 20z" />
                            </svg>
                          )}
                          {item.hazardType === "gempa_bumi" && (
                            <svg
                              width={item.prominent ? 16 : 12}
                              height={item.prominent ? 16 : 12}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M2.5 12h4l2-6 3.5 12 2.5-9 1.5 3h5.5" />
                            </svg>
                          )}
                          {item.hazardType === "tsunami" && (
                            <svg
                              width={item.prominent ? 16 : 12}
                              height={item.prominent ? 16 : 12}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M2.5 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
                              <path d="M2.5 17c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
                            </svg>
                          )}
                          {item.hazardType === "gerakan_tanah" && (
                            <svg
                              width={item.prominent ? 16 : 12}
                              height={item.prominent ? 16 : 12}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M3 7l18 11" />
                              <path d="M3 20h18" />
                            </svg>
                          )}
                        </span>
                      </div>

                      {/* Event row button */}
                      <button
                        type="button"
                        onClick={handleOpenItem}
                        className={`flex-1 min-w-0 text-left flex items-center justify-between gap-2 transition-colors active:opacity-75 ${
                          item.prominent
                            ? "py-3 px-2.5 my-0.5 border-y border-[var(--line)] bg-[var(--surface)]/70 hover:bg-[var(--surface)]"
                            : "py-2 px-1.5 min-h-[40px] hover:bg-[var(--surface-subtle)]/40"
                        }`}
                      >
                        {item.prominent ? (
                          <div className="min-w-0 flex items-center gap-3 flex-1">
                            <span
                              className={`shrink-0 min-w-[44px] px-2 py-1 rounded-[10px] text-center text-sm font-extrabold tabular-nums tracking-tight ${
                                item.hazardType === "gunung_api"
                                  ? item.level >= 4
                                    ? "bg-[var(--status-4)] text-white"
                                    : "bg-[var(--status-3)] text-white"
                                  : item.hazardType === "gempa_bumi"
                                    ? "bg-[var(--status-2)] text-[var(--status-2-ink)]"
                                    : item.hazardType === "tsunami"
                                      ? "bg-[var(--tsunami-hero)] text-white"
                                      : "bg-[var(--longsor-bg)] text-[var(--longsor-ink)]"
                              }`}
                            >
                              {item.hazardType === "gunung_api"
                                ? ["I", "II", "III", "IV"][item.level - 1] || "III"
                                : item.hazardType === "gempa_bumi"
                                  ? `M ${formatDecimalId(item.raw?.magnitude, 1)}`
                                  : item.hazardType === "tsunami"
                                    ? "TSN"
                                    : "TINGGI"}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm sm:text-base font-extrabold text-[var(--ink)] leading-snug">
                                  {item.title}
                                </span>
                                {item.hazardType === "gunung_api" && (
                                  <StatusBadge
                                    level={item.level}
                                    label={item.metaLabel}
                                  />
                                )}
                              </div>
                              <div className="text-xs text-[var(--muted)] leading-snug">
                                {item.subtitle}
                              </div>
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

                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--muted)"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          className="shrink-0"
                        >
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Mobile Legend Section (bottom on < lg) */}
      <section
        aria-label="Legenda level status gunung api mobile"
        className="lg:hidden border-y border-[var(--line)] py-4 space-y-2.5"
      >
        <div className="text-xs font-bold text-[var(--muted)]">
          Level status gunung api (resmi MAGMA)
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
          className="w-full min-h-[44px] flex items-center justify-center text-sm font-bold text-[var(--accent-hover)]"
        >
          Lihat semua gunung api ({enrichedVolcanoes.length})
        </button>
      </section>
        </div>
      </div>
    </div>
  );
}
