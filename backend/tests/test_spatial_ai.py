"""Tests for SwaraBumi v2 Spatial Analytics, 2D KDE, Local AI/ML, and FastAPI v2 endpoints."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
from typing import Any

from fastapi.testclient import TestClient
import numpy as np
import pytest

from app.ai_engine import (
    build_deterministic_brief,
    build_markdown_report,
    compute_location_risk,
    detect_seismic_anomalies,
)
from app.main import app
from app.open_data_hub import compute_slope_from_stencil, open_data_hub
from app.spatial_analytics import (
    aggregate_to_grid,
    build_spatial_weights,
    compute_global_moran,
    compute_lisa_analysis,
    compute_seismic_eda,
    validate_spatial_points,
)
from app.stats_spatial import compute_kde_grid
from app.stats_timeseries import compute_control_chart


def _sample_events(count: int = 24) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    events: list[dict[str, Any]] = []
    # Cluster 1: Java / Sunda
    for i in range(count // 2):
        dt = now - timedelta(days=i % 14)
        events.append(
            {
                "id": f"EV-J-{i}",
                "title": f"M {4.1 + (i % 5) * 0.3:.1f} Jawa",
                "location": "Selatan Jawa",
                "lat": -8.1 + (i % 4) * 0.35,
                "lon": 110.2 + (i % 3) * 0.4,
                "magnitude": 4.1 + (i % 5) * 0.3,
                "depth_km": 15.0 + (i % 4) * 12.0,
                "log_energy": 1.5 * (4.1 + (i % 5) * 0.3) + 4.8,
                "occurred_at": dt.isoformat(),
                "reported_at": dt.strftime("%d %b %Y %H:%M WIB"),
                "timestamp_ms": int(dt.timestamp() * 1000),
            }
        )
    # Cluster 2: Maluku / Sulawesi
    for i in range(count - count // 2):
        dt = now - timedelta(days=(i + 2) % 20)
        events.append(
            {
                "id": f"EV-M-{i}",
                "title": f"M {4.4 + (i % 4) * 0.4:.1f} Maluku",
                "location": "Laut Maluku",
                "lat": 1.2 + (i % 4) * 0.45,
                "lon": 126.5 + (i % 3) * 0.5,
                "magnitude": 4.4 + (i % 4) * 0.4,
                "depth_km": 20.0 + (i % 5) * 35.0,
                "log_energy": 1.5 * (4.4 + (i % 4) * 0.4) + 4.8,
                "occurred_at": dt.isoformat(),
                "reported_at": dt.strftime("%d %b %Y %H:%M WIB"),
                "timestamp_ms": int(dt.timestamp() * 1000),
            }
        )
    return events


def test_validate_spatial_points_qc_filters_invalid_and_duplicates() -> None:
    raw = [
        {"id": "A1", "lat": -7.5, "lon": 110.4, "magnitude": 4.5, "depth_km": 12},
        {"id": "A1", "lat": -7.5, "lon": 110.4, "magnitude": 4.5, "depth_km": 12},
        {"id": "OUT", "lat": 45.0, "lon": 10.0, "magnitude": 5.0, "depth_km": 10},
        {"id": "NULL", "lat": None, "lon": 110.0, "magnitude": 4.0},
    ]
    clean, qc = validate_spatial_points(raw)
    assert qc["crs"] == "EPSG:4326"
    assert qc["total_raw"] == 4
    assert qc["valid_count"] == 1
    assert qc["duplicate_count"] == 1
    assert qc["dropped_count"] == 2
    assert len(clean) == 1


def test_spatial_weights_and_global_moran() -> None:
    events = _sample_events(30)
    clean, _ = validate_spatial_points(events)
    cells = aggregate_to_grid(clean, grid_deg=1.5)
    assert len(cells) >= 4

    w_knn, meta_knn = build_spatial_weights(cells, weight_type="knn", k=3)
    assert meta_knn["row_standardized"] is True
    assert np.allclose(w_knn.sum(axis=1), 1.0, atol=1e-6)

    w_dist, meta_dist = build_spatial_weights(cells, weight_type="distance_band", distance_km=400.0)
    assert meta_dist["weight_type"] == "distance_band"
    assert w_dist.shape == (len(cells), len(cells))

    y = np.array([c["target_value"] for c in cells], dtype=float)
    moran = compute_global_moran(y, w_knn, permutations=99)
    assert -1.5 <= moran["I"] <= 1.5
    assert 0.0 < moran["p_value"] <= 1.0


def test_compute_lisa_returns_valid_geojson() -> None:
    events = _sample_events(30)
    lisa = compute_lisa_analysis(events, weight_type="knn", k=4, grid_deg=1.5, permutations=99)
    geojson = lisa["geojson"]
    assert geojson["type"] == "FeatureCollection"
    assert geojson["crs_name"] == "EPSG:4326"
    assert len(geojson["features"]) > 0
    for feat in geojson["features"]:
        assert feat["geometry"]["type"] == "Polygon"
        assert feat["properties"]["cluster"] in {"HH", "LL", "HL", "LH", "NS"}


def test_kde_grid_and_cusum_control_chart() -> None:
    pts = [
        {"lat": -7.5, "lon": 110.4, "weight": 2.0},
        {"lat": -7.6, "lon": 110.5, "weight": 2.5},
        {"lat": -7.7, "lon": 110.3, "weight": 1.8},
        {"lat": -8.1, "lon": 112.9, "weight": 2.2},
        {"lat": -8.2, "lon": 113.0, "weight": 3.0},
        {"lat": -6.9, "lon": 107.6, "weight": 1.5},
    ]
    kde = compute_kde_grid(pts)
    assert kde["crs"] == "EPSG:4326"
    assert kde["sample_size"] == 6
    assert kde["bandwidth"] is not None

    cc = compute_control_chart([2.0, 3.0, 2.0, 4.0, 10.0, 12.0, 14.0])
    assert len(cc["cusum_pos"]) == 7
    assert len(cc["cusum_neg"]) == 7
    assert cc["cusum_threshold"] is not None


def test_seismic_eda_and_isolation_forest_and_risk_scorer() -> None:
    events = _sample_events(24)
    eda = compute_seismic_eda(events, days=30)
    assert eda["sample_size"] == 24
    assert eda["gutenberg_richter"]["b_value"] is not None

    anom = detect_seismic_anomalies(events, contamination=0.1)
    assert anom["sample_size"] == 24
    assert anom["anomaly_count"] >= 1
    assert "explanation" in anom["anomalies"][0]

    weather = {
        "past_7d_rain_mm": 85.0,
        "forecast_3d_rain_mm": 40.0,
        "max_daily_rain_mm": 32.0,
        "dominant_wind_sector": "NW",
        "daily": {"dates": ["2026-12-20"], "precipitation_mm": [12.0]},
    }
    pvmbg = {"success": True, "data": {"provinsi": "JAWA TENGAH", "volcano": {"namobj": "MERAPI"}}}
    risk = compute_location_risk(-7.55, 110.44, pvmbg, events, weather)
    assert 0.0 <= risk["risk_score"] <= 100.0
    assert abs(sum(f["weight"] for f in risk["factors"]) - 1.0) < 1e-6

    brief = build_deterministic_brief(risk, anomaly_summary=anom)
    assert len(brief["citizen_brief"]) > 20
    assert len(brief["recommended_actions"]) >= 2

    lisa = compute_lisa_analysis(events, permutations=49)
    md = build_markdown_report(lisa, eda, anom, days=30)
    assert "# Laporan Analisis Spasial & AI Kebencanaan" in md


def test_v2_fastapi_endpoints_with_mocked_open_hub(monkeypatch: pytest.MonkeyPatch) -> None:
    events = _sample_events(24)
    now_iso = datetime.now(timezone.utc).isoformat()

    async def fake_usgs(days: int = 30, min_magnitude: float = 3.5) -> dict[str, Any]:
        return {
            "source": "USGS FDSN",
            "updated_at": now_iso,
            "is_stale": False,
            "disclaimer": "test",
            "data": events,
        }

    async def fake_weather(lat: float, lng: float) -> dict[str, Any]:
        return {
            "source": "Open-Meteo",
            "updated_at": now_iso,
            "is_stale": False,
            "disclaimer": "test",
            "data": {
                "lat": lat,
                "lng": lng,
                "past_7d_rain_mm": 64.0,
                "forecast_3d_rain_mm": 22.0,
                "forecast_7d_rain_mm": 45.0,
                "max_daily_rain_mm": 24.0,
                "dominant_wind_sector": "SE",
                "wind_sectors": ["SE", "E"],
                "daily": {"dates": ["2026-12-20"], "precipitation_mm": [10.0]},
            },
        }

    async def fake_pvmbg(lat: float, lng: float) -> dict[str, Any]:
        return {
            "source": "PVMBG",
            "updated_at": now_iso,
            "is_stale": False,
            "disclaimer": "test",
            "data": {"success": True, "data": {"provinsi": "DI YOGYAKARTA"}},
        }

    monkeypatch.setattr(open_data_hub, "get_usgs_earthquakes", fake_usgs)
    monkeypatch.setattr(open_data_hub, "get_weather_risk", fake_weather)
    monkeypatch.setattr(open_data_hub, "get_pvmbg_location", fake_pvmbg)

    client = TestClient(app)

    r_lisa = client.get("/api/spatial/lisa?days=30&min_mag=3.5&weight_type=knn")
    assert r_lisa.status_code == 200
    assert r_lisa.json()["geojson"]["type"] == "FeatureCollection"

    r_eda = client.get("/api/spatial/seismicity?days=30&min_mag=3.5")
    assert r_eda.status_code == 200
    assert "gutenberg_richter" in r_eda.json()

    r_anom = client.get("/api/ai/anomalies?days=30&min_mag=3.5")
    assert r_anom.status_code == 200
    assert r_anom.json()["sample_size"] == 24

    r_risk = client.get("/api/ai/risk-assessment?lat=-7.7956&lng=110.3695")
    assert r_risk.status_code == 200
    assert "risk_score" in r_risk.json()
    assert "brief" in r_risk.json()

    r_geo = client.get("/api/spatial/export?format=geojson&days=30")
    assert r_geo.status_code == 200
    assert json.loads(r_geo.text)["type"] == "FeatureCollection"

    r_csv = client.get("/api/spatial/export?format=csv&days=30")
    assert r_csv.status_code == 200
    assert "anomaly_score" in r_csv.text

    r_md = client.get("/api/spatial/export?format=markdown&days=30")
    assert r_md.status_code == 200
    assert "Global Moran's I" in r_md.text


def test_slope_stencil_and_six_factor_risk_scorer(monkeypatch: pytest.MonkeyPatch) -> None:
    flat = compute_slope_from_stencil([10.0, 10.0, 10.0, 10.0, 10.0], lat=-7.8)
    assert flat["available"] is True
    assert flat["slope_deg"] == 0.0
    assert flat["slope_class"] == "Datar"
    assert flat["coastal_lowland"] is True

    steep = compute_slope_from_stencil([500.0, 560.0, 440.0, 530.0, 470.0], lat=-7.5)
    assert steep["available"] is True
    assert steep["slope_deg"] > 30.0
    assert steep["slope_class"] == "Sangat curam"
    assert steep["coastal_lowland"] is False

    events = _sample_events(24)
    weather = {
        "past_7d_rain_mm": 60.0,
        "forecast_3d_rain_mm": 30.0,
        "max_daily_rain_mm": 25.0,
        "dominant_wind_sector": "SE",
        "daily": {"dates": ["2026-12-20"], "precipitation_mm": [10.0]},
    }
    pvmbg = {"success": True, "data": {"provinsi": "DI YOGYAKARTA"}}
    base_risk = compute_location_risk(-7.55, 110.44, pvmbg, events, weather)
    assert len(base_risk["factors"]) == 6
    assert abs(sum(f["weight"] for f in base_risk["factors"]) - 1.0) < 1e-6

    elevated_risk = compute_location_risk(
        -7.55,
        110.44,
        pvmbg,
        events,
        weather,
        air_quality={
            "available": True,
            "pm2_5": 95.0,
            "pm10": 140.0,
            "sulphur_dioxide": 55.0,
            "us_aqi": 170,
            "aqi_category": "Tidak sehat",
        },
        terrain=steep,
        flood={
            "available": True,
            "current_discharge_m3s": 28.0,
            "median_30d_m3s": 10.0,
            "forecast_7d_max_m3s": 35.0,
            "anomaly_ratio": 3.5,
            "flood_level": "Tinggi",
        },
    )
    assert elevated_risk["risk_score"] > base_risk["risk_score"]
    assert elevated_risk["data_completeness"]["air_quality"] is True
    assert elevated_risk["data_completeness"]["terrain"] is True
    assert elevated_risk["data_completeness"]["flood"] is True

    async def fake_radar() -> dict[str, Any]:
        return {
            "source": "RainViewer",
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "is_stale": False,
            "disclaimer": "test",
            "data": {
                "available": True,
                "tile_url_template": "https://tilecache.rainviewer.com/v2/radar/abc/256/{z}/{x}/{y}/2/1_1.png",
                "latest_wib_label": "20:00 WIB",
                "frames": [],
            },
        }

    monkeypatch.setattr(open_data_hub, "get_rain_radar", fake_radar)
    client = TestClient(app)
    r_radar = client.get("/api/weather/radar")
    assert r_radar.status_code == 200
    assert r_radar.json()["data"]["available"] is True
    assert "tilecache.rainviewer.com" in r_radar.json()["data"]["tile_url_template"]
