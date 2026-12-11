"""Smoke tests for Pola Gunung statistical helpers, MAGMA v2 parsers, and compliance fields."""

from app.config import settings
from app.magma_client import (
    WMS_STATIC_LAYERS,
    _mock_geohazard_feed,
    get_wms_catalog,
    is_allowed_wms_layer,
    parse_earthquake_coords,
    parse_var_quake_count,
    parse_wind_direction,
)
from app.stats_spatial import analyze_vona_distribution, build_citizen_summary
from app.stats_timeseries import compute_control_chart, compute_zscore_percentile


def test_zscore_percentile_includes_sample_size_and_disclaimer() -> None:
    result = compute_zscore_percentile([10.0, 12.0, 11.0, 13.0, 20.0])
    assert result["sample_size"] == 5
    assert result["z_score"] is not None
    assert result["confidence_interval"] is not None
    assert result["disclaimer"] == settings.stats_disclaimer


def test_control_chart_returns_limits() -> None:
    result = compute_control_chart([10.0, 12.0, 14.0, 15.0, 18.0])
    assert result["sample_size"] == 5
    assert result["ucl"] is not None
    assert result["lcl"] is not None
    assert len(result["ewma_series"]) == 5


def test_citizen_summary_preserves_official_status() -> None:
    official = {"name": "Merapi", "status_label": "Level III (Siaga)"}
    zscore = compute_zscore_percentile([10.0, 11.0, 10.0, 25.0])
    summary = build_citizen_summary(official, zscore)
    assert summary["official_status_label"] == "Level III (Siaga)"
    assert summary["disclaimer"] == settings.stats_disclaimer


def test_vona_distribution_handles_records() -> None:
    result = analyze_vona_distribution(
        [{"ash_height_m": 1000}, {"ash_height_m": 1500}, {"ash_height_m": 1200}]
    )
    assert result["sample_size"] == 3
    assert result["mean_ash_height_m"] is not None


def test_parse_var_quake_count() -> None:
    lines = [
        "4 kali gempa Hembusan dengan amplitudo 7.0-19.0 mm.",
        "1 kali gempa Tremor Menerus dengan amplitudo 1.0-18.0 mm.",
    ]
    assert parse_var_quake_count(lines) == 5
    assert parse_var_quake_count([]) == 0


def test_parse_wind_direction() -> None:
    assert parse_wind_direction("Ash cloud moving from north to northwest.") == "NW"
    assert parse_wind_direction("Sebaran abu ke arah tenggara.") == "SE"
    assert parse_wind_direction("No wind direction reported.") is None


def test_parse_earthquake_coords() -> None:
    coords = parse_earthquake_coords(
        "Episenter gempa bumi terletak pada koordinat 4,4 LS – 132,49 BT."
    )
    assert coords == (-4.4, 132.49)
    assert parse_earthquake_coords("Lokasi tidak tercantum.") is None


def test_is_allowed_wms_layer_allowlist() -> None:
    for item in WMS_STATIC_LAYERS:
        assert is_allowed_wms_layer(item["layer"])
    assert not is_allowed_wms_layer("pmbgi:zkgt_indonesia")
    assert not is_allowed_wms_layer("pmbgi:prakiraan_2026_12")
    assert not is_allowed_wms_layer("stakeholder_pvmbg:Jabar_Zonasi")
    assert not is_allowed_wms_layer("pmbgi:unknown_layer")


def test_get_wms_catalog_has_official_layers() -> None:
    catalog = get_wms_catalog()
    layer_ids = [item["layer"] for item in catalog]
    assert len(catalog) == 5
    assert "pmbgi:KRB_GA_2023_KSP" in layer_ids
    assert "pmbgi:krb_gempa_bumi_indonesia" in layer_ids
    assert "pmbgi:krb_tsunami_indonesia" in layer_ids


def test_mock_geohazard_feed_has_all_hazard_types() -> None:
    feed = _mock_geohazard_feed()
    assert len(feed["earthquakes"]) >= 3
    assert feed["tsunami"]["active_warnings"] == 0
    assert len(feed["landslides"]) >= 2
