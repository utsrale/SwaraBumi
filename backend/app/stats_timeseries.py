"""Time-series & status duration statistics for Pola Gunung.

Owner: Orang 2 (Statistika 1 - Runtun Waktu & Status).
"""

from __future__ import annotations

import math
import statistics
from typing import Any

from .config import settings


def compute_zscore_percentile(values: list[float], window: int = 90) -> dict[str, Any]:
    """Compare the latest observation against the historical window."""
    if not values:
        return {
            "latest_value": None,
            "mean": None,
            "std": None,
            "z_score": None,
            "percentile": None,
            "confidence_interval": None,
            "sample_size": 0,
            "disclaimer": settings.stats_disclaimer,
        }

    series = values[-window:]
    n = len(series)
    latest = float(series[-1])
    mean_val = statistics.mean(series)
    std_val = statistics.stdev(series) if n > 1 else 0.0
    z_score = (latest - mean_val) / std_val if std_val > 0 else 0.0
    rank = sum(1 for v in series if v <= latest)
    percentile = round((rank / n) * 100.0, 2)

    margin = 1.96 * (std_val / math.sqrt(n)) if n > 1 else 0.0
    ci = [round(mean_val - margin, 3), round(mean_val + margin, 3)] if n > 1 else None

    return {
        "latest_value": latest,
        "mean": round(mean_val, 3),
        "std": round(std_val, 3),
        "z_score": round(z_score, 3),
        "percentile": percentile,
        "confidence_interval": ci,
        "sample_size": n,
        "disclaimer": settings.stats_disclaimer,
    }


def compute_control_chart(
    values: list[float], method: str = "ewma", alpha: float = 0.25
) -> dict[str, Any]:
    """Compute EWMA and two-sided CUSUM control chart statistics."""
    n = len(values)
    if n < 2:
        return {
            "method": method,
            "center_line": None,
            "ucl": None,
            "lcl": None,
            "ewma_series": [],
            "cusum_pos": [],
            "cusum_neg": [],
            "cusum_threshold": None,
            "cusum_alarms": [],
            "confidence_interval": None,
            "sample_size": n,
            "disclaimer": settings.stats_disclaimer,
        }

    mean_val = statistics.mean(values)
    std_val = statistics.stdev(values)
    ewma_series: list[float] = []
    prev = mean_val
    for val in values:
        current = alpha * val + (1.0 - alpha) * prev
        ewma_series.append(round(current, 3))
        prev = current

    # Two-sided tabular CUSUM (k = 0.5 * std, h = 4.0 * std)
    k_slack = 0.5 * std_val
    h_thresh = 4.0 * std_val if std_val > 0 else 1.0
    cusum_pos: list[float] = []
    cusum_neg: list[float] = []
    cusum_alarms: list[int] = []
    c_pos = 0.0
    c_neg = 0.0
    for idx, val in enumerate(values):
        c_pos = max(0.0, c_pos + (val - mean_val) - k_slack)
        c_neg = max(0.0, c_neg + (mean_val - val) - k_slack)
        cusum_pos.append(round(c_pos, 3))
        cusum_neg.append(round(c_neg, 3))
        if std_val > 0 and (c_pos > h_thresh or c_neg > h_thresh):
            cusum_alarms.append(idx)

    factor = math.sqrt(alpha / (2.0 - alpha))
    limit_offset = 3.0 * std_val * factor
    ucl = round(mean_val + limit_offset, 3)
    lcl = round(max(0.0, mean_val - limit_offset), 3)
    margin = 1.96 * (std_val / math.sqrt(n))

    return {
        "method": method,
        "center_line": round(mean_val, 3),
        "ucl": ucl,
        "lcl": lcl,
        "ewma_series": ewma_series,
        "cusum_pos": cusum_pos,
        "cusum_neg": cusum_neg,
        "cusum_threshold": round(h_thresh, 3),
        "cusum_alarms": cusum_alarms,
        "confidence_interval": [
            round(mean_val - margin, 3),
            round(mean_val + margin, 3),
        ],
        "sample_size": n,
        "disclaimer": settings.stats_disclaimer,
    }


def compute_kaplan_meier(status_history: list[dict[str, Any]]) -> dict[str, Any]:
    """Estimate duration spent at each official volcano status level.

    TODO (Orang 2): Implementasikan KaplanMeierFitter dari library `lifelines`
    beserta kurva survival & interval kepercayaan per level.
    """
    durations = [
        float(item["duration_days"])
        for item in status_history
        if "duration_days" in item
    ]
    n = len(durations)
    median_days = round(statistics.median(durations), 2) if n > 0 else None

    return {
        "median_duration_days": median_days,
        "levels_summary": status_history,
        "confidence_interval": None,
        "sample_size": n,
        "disclaimer": settings.stats_disclaimer,
    }


def compute_inter_volcano_correlation(
    series_by_volcano: dict[str, list[float]],
) -> dict[str, Any]:
    """Compute pairwise correlation across nearby volcanoes.

    TODO (Orang 2): Implementasikan korelasi Spearman/Pearson dengan p-value & CI
    menggunakan `scipy.stats`.
    """
    names = list(series_by_volcano.keys())
    sample_size = min((len(v) for v in series_by_volcano.values()), default=0)

    return {
        "volcanoes": names,
        "pairs": [],
        "confidence_interval": None,
        "sample_size": sample_size,
        "disclaimer": settings.stats_disclaimer,
    }
