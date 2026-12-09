"""Smoke tests for Pola Gunung statistical helpers and compliance fields."""

from app.config import settings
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
