import React, { useEffect, useState } from "react";
import ComplianceBanner from "./components/ComplianceBanner.jsx";
import { getVolcanoAnalytics, getVolcanoes } from "./services/api.js";

export default function App() {
  const [activeTab, setActiveTab] = useState("citizen");
  const [volcanoList, setVolcanoList] = useState(null);
  const [selectedId, setSelectedId] = useState("MER");
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getVolcanoes(), getVolcanoAnalytics(selectedId)])
      .then(([listData, analyticsData]) => {
        if (!active) return;
        setVolcanoList(listData);
        setAnalytics(analyticsData);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  return (
    <main className="container">
      <header>
        <h1>Pola Gunung</h1>
        <p>Dasbor analisis statistik deskriptif aktivitas gunung api berbasis data MAGMA Indonesia.</p>
      </header>

      <ComplianceBanner
        source={volcanoList?.source}
        updatedAt={volcanoList?.updated_at}
        isStale={volcanoList?.is_stale}
        disclaimer={volcanoList?.disclaimer}
      />

      {error && <p role="alert">Gagal memuat data: {error}</p>}
      {loading && <p>Memuat data...</p>}

      {!loading && volcanoList && (
        <>
          <div>
            <label htmlFor="volcano-select">Pilih Gunung Api: </label>
            <select
              id="volcano-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {volcanoList.data.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.status_label}
                </option>
              ))}
            </select>
          </div>

          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${activeTab === "citizen" ? "active" : ""}`}
              onClick={() => setActiveTab("citizen")}
            >
              Ringkasan Warga
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "analyst" ? "active" : ""}`}
              onClick={() => setActiveTab("analyst")}
            >
              Analitik Mendalam (BPBD &amp; Peneliti)
            </button>
          </div>

          {activeTab === "citizen" && analytics && (
            <section className="card-grid">
              <article className="card">
                <h2>Status Resmi MAGMA</h2>
                <p><strong>{analytics.official_status.name}</strong></p>
                <p>{analytics.official_status.status_label}</p>
                <small>Dilaporkan: {analytics.official_status.reported_at}</small>
              </article>

              <article className="card">
                <h2>Ringkasan Pola Historis</h2>
                <p>{analytics.citizen_summary.summary_text}</p>
                <small>{analytics.stats_disclaimer}</small>
              </article>
            </section>
          )}

          {activeTab === "analyst" && analytics && (
            <section>
              <div className="card-grid">
                <article className="card">
                  <h3>Z-Score &amp; Persentil</h3>
                  <p>Z-Score: {analytics.analytics.zscore_percentile.z_score}</p>
                  <p>Persentil: {analytics.analytics.zscore_percentile.percentile}%</p>
                  <p>Ukuran sampel (n): {analytics.analytics.zscore_percentile.sample_size}</p>
                  <small>{analytics.stats_disclaimer}</small>
                </article>
                <article className="card">
                  <h3>VONA &amp; Tinggi Kolom Abu</h3>
                  <p>Rata-rata: {analytics.analytics.vona_distribution.mean_ash_height_m} m</p>
                  <p>Ukuran sampel (n): {analytics.analytics.vona_distribution.sample_size}</p>
                  <small>{analytics.stats_disclaimer}</small>
                </article>
              </div>

              <div className="slot-box">
                Slot Grafik Apache ECharts (Control Chart EWMA/CUSUM, Kaplan-Meier, Mawar Angin)
              </div>
              <div className="slot-box">
                Slot Peta Kepadatan Leaflet + OpenStreetMap (Gempa Bumi, Tsunami &amp; Layer KRB Resmi)
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
