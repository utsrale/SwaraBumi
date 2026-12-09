"""VONA, spatial kernel density, and plain-language summary for Pola Gunung.

Owner: Orang 3 (Statistika 2 - VONA, Spasial & Ringkasan Warga).
"""

from __future__ import annotations

import math
import statistics
from typing import Any

from .config import settings

WIND_SECTORS = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")


def analyze_vona_distribution(vona_records: list[dict[str, Any]]) -> dict[str, Any]:
    """Summarize ash column height distribution and eruption intervals from VONA."""
    heights = [
        float(r["ash_height_m"]) for r in vona_records if r.get("ash_height_m") is not None
    ]
    n = len(heights)
    if n == 0:
        return {
            "mean_ash_height_m": None,
            "median_ash_height_m": None,
            "confidence_interval": None,
            "sample_size": 0,
            "disclaimer": settings.stats_disclaimer,
        }

    mean_h = statistics.mean(heights)
    median_h = statistics.median(heights)
    std_h = statistics.stdev(heights) if n > 1 else 0.0
    margin = 1.96 * (std_h / math.sqrt(n)) if n > 1 else 0.0
    ci = [round(mean_h - margin, 2), round(mean_h + margin, 2)] if n > 1 else None

    return {
        "mean_ash_height_m": round(mean_h, 2),
        "median_ash_height_m": round(median_h, 2),
        "confidence_interval": ci,
        "sample_size": n,
        "disclaimer": settings.stats_disclaimer,
    }


def compute_wind_rose(vona_records: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate ash dispersion directions into 8 compass sectors."""
    counts = {sector: 0 for sector in WIND_SECTORS}
    for record in vona_records:
        direction = str(record.get("wind_dir", "")).upper().strip()
        if direction in counts:
            counts[direction] += 1

    total = sum(counts.values())
    return {
        "sectors": counts,
        "confidence_interval": None,
        "sample_size": total,
        "disclaimer": settings.stats_disclaimer,
    }


def compute_kde_grid(points: list[dict[str, Any]]) -> dict[str, Any]:
    """Prepare weighted spatial points for density visualization.

    TODO (Orang 3): Implementasikan Gaussian KDE 2D dengan `scipy.stats.gaussian_kde`
    untuk menghitung kontur kepadatan gempa & gerakan tanah.
    """
    heat_points = [
        [float(p["lat"]), float(p["lon"]), float(p.get("weight", 1.0))]
        for p in points
        if "lat" in p and "lon" in p
    ]
    return {
        "points": heat_points,
        "confidence_interval": None,
        "sample_size": len(heat_points),
        "disclaimer": settings.stats_disclaimer,
    }


def build_citizen_summary(
    official_status: dict[str, Any], anomaly_metrics: dict[str, Any]
) -> dict[str, Any]:
    """Create a plain-language summary card without altering official MAGMA status."""
    z_score = anomaly_metrics.get("z_score")
    sample_size = anomaly_metrics.get("sample_size", 0)
    volcano_name = official_status.get("name", "Gunung Api")
    status_label = official_status.get("status_label", "Tidak diketahui")

    if z_score is None:
        comparison_text = "Data historis belum cukup untuk membandingkan pola harian."
    elif z_score >= 2.0:
        comparison_text = (
            f"Jumlah gempa vulkanik tercatat {z_score:.1f} simpangan baku di atas "
            f"rata-rata {sample_size} hari terakhir."
        )
    elif z_score <= -1.0:
        comparison_text = (
            f"Aktivitas tercatat {abs(z_score):.1f} simpangan baku di bawah "
            f"rata-rata {sample_size} hari terakhir."
        )
    else:
        comparison_text = (
            f"Aktivitas berada dalam rentang kebiasaan normal "
            f"(Z-score {z_score:.1f}, n={sample_size})."
        )

    return {
        "volcano_name": volcano_name,
        "official_status_label": status_label,
        "summary_text": comparison_text,
        "sample_size": sample_size,
        "disclaimer": settings.stats_disclaimer,
    }
