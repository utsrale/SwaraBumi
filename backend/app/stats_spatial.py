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
    """Compute 2D Gaussian KDE over weighted spatial points (EPSG:4326)."""
    clean_pts = [
        (float(p["lat"]), float(p["lon"]), max(0.05, float(p.get("weight", 1.0))))
        for p in points
        if "lat" in p and "lon" in p and p["lat"] is not None and p["lon"] is not None
    ]
    if not clean_pts:
        return {
            "points": [],
            "grid": [],
            "bandwidth": None,
            "crs": "EPSG:4326",
            "confidence_interval": None,
            "sample_size": 0,
            "disclaimer": settings.stats_disclaimer,
        }

    heat_points = [[lat, lon, w] for lat, lon, w in clean_pts]
    grid_cells: list[dict[str, Any]] = []
    bandwidth: float | None = None

    if len(clean_pts) >= 5:
        try:
            import numpy as np
            from scipy.stats import gaussian_kde

            lats = np.array([p[0] for p in clean_pts], dtype=float)
            lons = np.array([p[1] for p in clean_pts], dtype=float)
            weights = np.array([p[2] for p in clean_pts], dtype=float)
            if np.std(lats) > 1e-4 and np.std(lons) > 1e-4:
                coords = np.vstack([lons, lats])
                kde = gaussian_kde(coords, weights=weights)
                bandwidth = round(float(kde.factor), 4)
                densities = kde(coords)
                max_d = float(np.max(densities)) if densities.size else 1.0
                if max_d > 0:
                    norm_d = densities / max_d
                    heat_points = [
                        [round(float(lat), 4), round(float(lon), 4), round(float(d), 4)]
                        for lat, lon, d in zip(lats, lons, norm_d)
                    ]

                # Coarse evaluation grid over Indonesia bounds for contour/summary
                lon_grid = np.linspace(max(94.5, float(lons.min()) - 0.5), min(141.5, float(lons.max()) + 0.5), 14)
                lat_grid = np.linspace(max(-11.0, float(lats.min()) - 0.5), min(6.5, float(lats.max()) + 0.5), 10)
                xx, yy = np.meshgrid(lon_grid, lat_grid)
                grid_coords = np.vstack([xx.ravel(), yy.ravel()])
                z = kde(grid_coords)
                z_max = float(np.max(z)) if z.size else 1.0
                if z_max > 0:
                    for g_lon, g_lat, g_val in zip(xx.ravel(), yy.ravel(), z / z_max):
                        if g_val >= 0.08:
                            grid_cells.append(
                                {
                                    "lat": round(float(g_lat), 3),
                                    "lon": round(float(g_lon), 3),
                                    "density": round(float(g_val), 4),
                                }
                            )
        except Exception:
            pass

    return {
        "points": heat_points,
        "grid": grid_cells,
        "bandwidth": bandwidth,
        "crs": "EPSG:4326",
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
