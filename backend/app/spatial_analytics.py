"""Spatial Analytics & Econometrics engine for SwaraBumi v2.

Implements GIS data quality control (EPSG:4326), row-standardized spatial weights
(k-NN and Haversine distance-band), Global Moran's I, Local Indicators of Spatial
Association (LISA) with Monte Carlo permutation testing, and Gutenberg-Richter EDA.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
import math
from typing import Any

import numpy as np

from .config import settings
from .stats_timeseries import compute_control_chart
from .volcano_catalog import haversine_km

LISA_PALETTE: dict[str, dict[str, str]] = {
    "HH": {"label": "High-High (Hotspot)", "color": "#d7191c"},
    "LL": {"label": "Low-Low (Coldspot)", "color": "#2c7bb6"},
    "HL": {"label": "High-Low (Outlier Tinggi)", "color": "#fdae61"},
    "LH": {"label": "Low-High (Outlier Rendah)", "color": "#abd9e9"},
    "NS": {"label": "Tidak Signifikan (p >= 0.05)", "color": "#94a3b8"},
}


def validate_spatial_points(
    events: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Run GIS QC on earthquake points: CRS bounds (EPSG:4326), null check, deduplication."""
    clean: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    dropped = 0
    duplicates = 0

    for ev in events:
        ev_id = str(ev.get("id") or "")
        if ev_id and ev_id in seen_ids:
            duplicates += 1
            continue
        try:
            lat = float(ev["lat"])
            lon = float(ev["lon"])
            mag = float(ev["magnitude"])
            depth = float(ev.get("depth_km", 10.0))
        except (KeyError, TypeError, ValueError):
            dropped += 1
            continue

        if not (
            math.isfinite(lat)
            and math.isfinite(lon)
            and math.isfinite(mag)
            and -12.0 <= lat <= 7.0
            and 94.0 <= lon <= 142.0
        ):
            dropped += 1
            continue

        if ev_id:
            seen_ids.add(ev_id)

        item = dict(ev)
        item["lat"] = round(lat, 4)
        item["lon"] = round(lon, 4)
        item["magnitude"] = round(mag, 2)
        item["depth_km"] = round(max(0.0, depth), 1)
        item["log_energy"] = round(float(ev.get("log_energy", 1.5 * mag + 4.8)), 3)
        clean.append(item)

    qc = {
        "crs": "EPSG:4326",
        "bounds": {"min_lat": -12.0, "max_lat": 7.0, "min_lon": 94.0, "max_lon": 142.0},
        "total_raw": len(events),
        "valid_count": len(clean),
        "dropped_count": dropped,
        "duplicate_count": duplicates,
    }
    return clean, qc


def aggregate_to_grid(
    events: list[dict[str, Any]], grid_deg: float = 1.5
) -> list[dict[str, Any]]:
    """Aggregate point events into uniform grid_deg x grid_deg cells with polygon rings."""
    step = max(0.5, min(float(grid_deg), 3.0))
    buckets: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)

    for ev in events:
        row_idx = math.floor((float(ev["lat"]) + 12.0) / step)
        col_idx = math.floor((float(ev["lon"]) - 94.0) / step)
        buckets[(row_idx, col_idx)].append(ev)

    cells: list[dict[str, Any]] = []
    for (row_idx, col_idx), items in sorted(buckets.items()):
        min_lat = round(-12.0 + row_idx * step, 4)
        max_lat = round(min_lat + step, 4)
        min_lon = round(94.0 + col_idx * step, 4)
        max_lon = round(min_lon + step, 4)
        centroid_lat = round((min_lat + max_lat) / 2.0, 4)
        centroid_lon = round((min_lon + max_lon) / 2.0, 4)

        mags = [float(i["magnitude"]) for i in items]
        depths = [float(i["depth_km"]) for i in items]
        energies = [10.0 ** (float(i["log_energy"]) - 10.0) for i in items]
        # Energy-weighted seismic intensity per cell
        target_val = round(len(items) + math.log1p(sum(energies)), 4)

        cells.append(
            {
                "cell_id": f"G_{row_idx}_{col_idx}",
                "lat": centroid_lat,
                "lon": centroid_lon,
                "polygon": [
                    [
                        [min_lon, min_lat],
                        [max_lon, min_lat],
                        [max_lon, max_lat],
                        [min_lon, max_lat],
                        [min_lon, min_lat],
                    ]
                ],
                "event_count": len(items),
                "max_magnitude": round(max(mags), 2),
                "mean_depth_km": round(sum(depths) / len(depths), 1),
                "total_log_energy": round(sum(float(i["log_energy"]) for i in items), 2),
                "target_value": target_val,
            }
        )
    return cells


def build_spatial_weights(
    cells: list[dict[str, Any]],
    weight_type: str = "knn",
    k: int = 6,
    distance_km: float = 350.0,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Build row-standardized spatial weights matrix W (k-NN or Haversine distance-band)."""
    n = len(cells)
    if n == 0:
        return np.zeros((0, 0), dtype=float), {
            "weight_type": weight_type,
            "n_units": 0,
            "row_standardized": True,
            "mean_neighbors": 0.0,
            "islands": 0,
        }

    dist = np.zeros((n, n), dtype=float)
    for i in range(n):
        for j in range(i + 1, n):
            d = haversine_km(
                float(cells[i]["lat"]),
                float(cells[i]["lon"]),
                float(cells[j]["lat"]),
                float(cells[j]["lon"]),
            )
            dist[i, j] = d
            dist[j, i] = d

    w = np.zeros((n, n), dtype=float)
    mode = weight_type.lower().strip()
    if mode == "distance_band":
        thresh = max(50.0, float(distance_km))
        for i in range(n):
            for j in range(n):
                if i != j and dist[i, j] <= thresh:
                    w[i, j] = 1.0
    else:
        mode = "knn"
        k_eff = min(max(1, int(k)), max(1, n - 1))
        for i in range(n):
            order = np.argsort(dist[i])
            neighbors = [idx for idx in order if idx != i][:k_eff]
            for j in neighbors:
                w[i, j] = 1.0

    row_sums = w.sum(axis=1)
    islands = int(np.sum(row_sums == 0))
    for i in range(n):
        if row_sums[i] > 0:
            w[i, :] = w[i, :] / row_sums[i]

    neighbor_counts = np.sum(w > 0, axis=1)
    meta = {
        "weight_type": mode,
        "k": int(k) if mode == "knn" else None,
        "distance_km": float(distance_km) if mode == "distance_band" else None,
        "n_units": n,
        "row_standardized": True,
        "mean_neighbors": round(float(np.mean(neighbor_counts)), 2),
        "islands": islands,
    }
    return w, meta


def compute_global_moran(
    y: np.ndarray,
    w: np.ndarray,
    permutations: int = 199,
    seed: int = 42,
) -> dict[str, Any]:
    """Compute Global Moran's I with deterministic Monte Carlo permutation test."""
    n = len(y)
    s0 = float(np.sum(w))
    if n < 3 or s0 <= 0:
        return {
            "I": 0.0,
            "expected_I": 0.0,
            "z_score": 0.0,
            "p_value": 1.0,
            "permutations": 0,
            "pattern": "Data terlalu sedikit untuk uji Moran's I",
        }

    z = y - float(np.mean(y))
    denom = float(np.sum(z * z))
    if denom <= 1e-12:
        return {
            "I": 0.0,
            "expected_I": round(-1.0 / (n - 1), 4),
            "z_score": 0.0,
            "p_value": 1.0,
            "permutations": 0,
            "pattern": "Varians nol (seragam di seluruh sel)",
        }

    wz = w @ z
    moran_i = float((n / s0) * (np.sum(z * wz) / denom))
    expected_i = -1.0 / (n - 1)

    rng = np.random.default_rng(seed)
    sims = np.empty(permutations, dtype=float)
    for p in range(permutations):
        z_perm = rng.permutation(z)
        sims[p] = (n / s0) * (np.sum(z_perm * (w @ z_perm)) / denom)

    sim_mean = float(np.mean(sims))
    sim_std = float(np.std(sims))
    z_score = (moran_i - sim_mean) / sim_std if sim_std > 1e-12 else 0.0
    p_value = float((np.sum(np.abs(sims - sim_mean) >= abs(moran_i - sim_mean)) + 1) / (permutations + 1))

    if p_value < 0.05 and moran_i > expected_i:
        pattern = "Terkelompok Signifikan (Clustered)"
    elif p_value < 0.05 and moran_i < expected_i:
        pattern = "Tersebar Signifikan (Dispersed)"
    else:
        pattern = "Pola Spasial Acak (Random)"

    return {
        "I": round(moran_i, 4),
        "expected_I": round(expected_i, 4),
        "z_score": round(z_score, 3),
        "p_value": round(p_value, 4),
        "permutations": permutations,
        "pattern": pattern,
    }


def compute_lisa_analysis(
    events: list[dict[str, Any]],
    weight_type: str = "knn",
    k: int = 6,
    distance_km: float = 350.0,
    grid_deg: float = 1.5,
    permutations: int = 199,
) -> dict[str, Any]:
    """Run full Spatial Analytics pipeline: QC -> Grid -> W -> Moran's I -> LISA GeoJSON."""
    clean_events, qc = validate_spatial_points(events)
    cells = aggregate_to_grid(clean_events, grid_deg=grid_deg)
    w, weights_meta = build_spatial_weights(
        cells, weight_type=weight_type, k=k, distance_km=distance_km
    )

    n = len(cells)
    y = np.array([float(c["target_value"]) for c in cells], dtype=float)
    global_moran = compute_global_moran(y, w, permutations=permutations)

    summary_counts = {"HH": 0, "LL": 0, "HL": 0, "LH": 0, "NS": 0}
    features: list[dict[str, Any]] = []

    if n >= 3 and np.std(y) > 1e-12:
        z = (y - float(np.mean(y))) / float(np.std(y))
        wz = w @ z
        local_i = z * wz

        rng = np.random.default_rng(42)
        p_vals = np.ones(n, dtype=float)
        # Vectorized conditional permutation approximation
        perm_matrix = np.empty((permutations, n), dtype=float)
        for p in range(permutations):
            z_perm = rng.permutation(z)
            perm_matrix[p] = z_perm * (w @ z_perm)

        for i in range(n):
            p_vals[i] = (
                np.sum(np.abs(perm_matrix[:, i]) >= abs(local_i[i])) + 1
            ) / (permutations + 1)

        for i, cell in enumerate(cells):
            p_i = float(p_vals[i])
            if p_i < 0.05:
                if z[i] >= 0 and wz[i] >= 0:
                    cluster = "HH"
                elif z[i] < 0 and wz[i] < 0:
                    cluster = "LL"
                elif z[i] >= 0 and wz[i] < 0:
                    cluster = "HL"
                else:
                    cluster = "LH"
            else:
                cluster = "NS"

            summary_counts[cluster] += 1
            style = LISA_PALETTE[cluster]
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Polygon", "coordinates": cell["polygon"]},
                    "properties": {
                        "cell_id": cell["cell_id"],
                        "lat": cell["lat"],
                        "lon": cell["lon"],
                        "event_count": cell["event_count"],
                        "max_magnitude": cell["max_magnitude"],
                        "mean_depth_km": cell["mean_depth_km"],
                        "target_value": cell["target_value"],
                        "z_score": round(float(z[i]), 3),
                        "spatial_lag_z": round(float(wz[i]), 3),
                        "local_moran_i": round(float(local_i[i]), 4),
                        "p_value": round(p_i, 4),
                        "cluster": cluster,
                        "cluster_label": style["label"],
                        "color": style["color"],
                    },
                }
            )
    else:
        for cell in cells:
            summary_counts["NS"] += 1
            style = LISA_PALETTE["NS"]
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Polygon", "coordinates": cell["polygon"]},
                    "properties": {
                        "cell_id": cell["cell_id"],
                        "lat": cell["lat"],
                        "lon": cell["lon"],
                        "event_count": cell["event_count"],
                        "max_magnitude": cell["max_magnitude"],
                        "mean_depth_km": cell["mean_depth_km"],
                        "target_value": cell["target_value"],
                        "z_score": 0.0,
                        "spatial_lag_z": 0.0,
                        "local_moran_i": 0.0,
                        "p_value": 1.0,
                        "cluster": "NS",
                        "cluster_label": style["label"],
                        "color": style["color"],
                    },
                }
            )

    return {
        "qc": qc,
        "weights": weights_meta,
        "global_moran": global_moran,
        "summary_counts": summary_counts,
        "palette": LISA_PALETTE,
        "geojson": {
            "type": "FeatureCollection",
            "crs_name": "EPSG:4326",
            "features": features,
        },
        "disclaimer": settings.stats_disclaimer,
    }


def compute_seismic_eda(
    events: list[dict[str, Any]], days: int = 30
) -> dict[str, Any]:
    """Compute Gutenberg-Richter b-value, depth breakdown, and daily EWMA/CUSUM."""
    clean_events, qc = validate_spatial_points(events)
    n = len(clean_events)

    today = datetime.now(timezone.utc).date()
    date_keys = [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]
    daily_counts_map = {d: 0 for d in date_keys}

    mags: list[float] = []
    depths: list[float] = []
    depth_cats = {"Dangkal (<70 km)": 0, "Menengah (70-300 km)": 0, "Dalam (>300 km)": 0}
    scatter: list[dict[str, Any]] = []

    for ev in clean_events:
        mag = float(ev["magnitude"])
        depth = float(ev["depth_km"])
        mags.append(mag)
        depths.append(depth)
        day_str = str(ev.get("occurred_at") or "")[:10]
        if day_str in daily_counts_map:
            daily_counts_map[day_str] += 1

        if depth < 70:
            cat = "Dangkal (<70 km)"
        elif depth <= 300:
            cat = "Menengah (70-300 km)"
        else:
            cat = "Dalam (>300 km)"
        depth_cats[cat] += 1

        if len(scatter) < 250:
            scatter.append(
                {
                    "id": ev.get("id"),
                    "magnitude": mag,
                    "depth_km": depth,
                    "category": cat,
                    "location": ev.get("location"),
                }
            )

    daily_values = [float(daily_counts_map[d]) for d in date_keys]
    control_chart = compute_control_chart(daily_values)

    # Gutenberg-Richter b-value via Aki-Utsu MLE
    b_value: float | None = None
    b_std_err: float | None = None
    mc = round(min(mags), 1) if mags else None
    mag_bins: list[dict[str, Any]] = []
    if n >= 5 and mc is not None:
        mean_m = sum(mags) / n
        denom = mean_m - (mc - 0.05)
        if denom > 0.05:
            b_val = math.log10(math.e) / denom
            b_value = round(b_val, 3)
            b_std_err = round(2.30 * (b_val**2) * (float(np.std(mags)) / math.sqrt(n)), 3)

        bin_edges = np.arange(math.floor(mc * 2) / 2.0, math.ceil(max(mags) * 2) / 2.0 + 0.5, 0.5)
        for edge in bin_edges:
            lo = round(float(edge), 1)
            hi = round(lo + 0.5, 1)
            cnt = sum(1 for m in mags if lo <= m < hi)
            cum_cnt = sum(1 for m in mags if m >= lo)
            if cum_cnt > 0:
                mag_bins.append(
                    {
                        "bin_label": f"{lo:.1f}-{hi:.1f}",
                        "min_mag": lo,
                        "count": cnt,
                        "cumulative_count": cum_cnt,
                        "log10_cumulative": round(math.log10(cum_cnt), 3),
                    }
                )

    return {
        "qc": qc,
        "sample_size": n,
        "gutenberg_richter": {
            "mc": mc,
            "b_value": b_value,
            "b_std_err": b_std_err,
            "bins": mag_bins,
        },
        "depth_breakdown": depth_cats,
        "depth_magnitude_scatter": scatter,
        "daily_series": {
            "dates": date_keys,
            "counts": [int(v) for v in daily_values],
            "control_chart": control_chart,
        },
        "summary_stats": {
            "max_magnitude": round(max(mags), 2) if mags else None,
            "mean_magnitude": round(sum(mags) / n, 2) if n else None,
            "median_depth_km": round(float(np.median(depths)), 1) if depths else None,
        },
        "disclaimer": settings.stats_disclaimer,
    }
