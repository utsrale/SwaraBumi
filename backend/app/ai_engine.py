"""100% Local AI/ML Engine for SwaraBumi v2 (No External LLM Keys Required).

Includes:
- Multivariate Seismic Anomaly Detection via scikit-learn IsolationForest
- Explainable Multi-Hazard Composite Risk Scorer (PVMBG KRB + Seismic + Open-Meteo + Volcano)
- Deterministic Natural Language Briefs (Citizen & Analyst modes) & Markdown Report Generator
"""

from __future__ import annotations

from datetime import datetime, timezone
import math
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from .config import settings
from .spatial_analytics import validate_spatial_points
from .volcano_catalog import find_nearest_volcano, haversine_km

_SEVEN_DAYS_MS = 7 * 24 * 3600 * 1000


def detect_seismic_anomalies(
    events: list[dict[str, Any]],
    contamination: float = 0.08,
) -> dict[str, Any]:
    """Detect anomalous seismic events using scikit-learn IsolationForest."""
    clean, qc = validate_spatial_points(events)
    n = len(clean)
    safe_contam = max(0.02, min(float(contamination), 0.25))

    if n < 10:
        return {
            "model": "IsolationForest (scikit-learn)",
            "qc": qc,
            "sample_size": n,
            "anomaly_count": 0,
            "contamination": safe_contam,
            "anomalies": [],
            "all_scored": [],
            "note": "Minimal 10 kejadian gempa diperlukan untuk pelatihan Isolation Forest.",
            "disclaimer": settings.stats_disclaimer,
        }

    # Precompute spatial-temporal features
    feature_rows: list[list[float]] = []
    nearest_volcano_names: list[str] = []
    for i, ev in enumerate(clean):
        lat_i = float(ev["lat"])
        lon_i = float(ev["lon"])
        ts_i = int(ev.get("timestamp_ms") or 0)

        local_7d = 0
        for j, other in enumerate(clean):
            if i == j:
                continue
            ts_j = int(other.get("timestamp_ms") or 0)
            if ts_i and ts_j and abs(ts_i - ts_j) > _SEVEN_DAYS_MS:
                continue
            if haversine_km(lat_i, lon_i, float(other["lat"]), float(other["lon"])) <= 150.0:
                local_7d += 1

        nearest_v, v_dist = find_nearest_volcano(lat_i, lon_i)
        nearest_volcano_names.append(f"{nearest_v['name']} ({v_dist:.0f} km)")
        feature_rows.append(
            [
                float(ev["magnitude"]),
                float(ev["depth_km"]),
                float(ev["log_energy"]),
                float(local_7d),
                float(v_dist),
            ]
        )

    X = np.array(feature_rows, dtype=float)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    model = IsolationForest(
        contamination=safe_contam,
        random_state=42,
        n_estimators=100,
    )
    preds = model.fit_predict(X_scaled)
    # decision_function: lower/negative = more anomalous; invert & min-max normalize to 0..1
    raw_scores = -model.decision_function(X_scaled)
    s_min = float(np.min(raw_scores))
    s_max = float(np.max(raw_scores))
    span = (s_max - s_min) if (s_max - s_min) > 1e-9 else 1.0
    norm_scores = (raw_scores - s_min) / span

    feature_labels = [
        ("magnitude", "Magnitudo"),
        ("depth_km", "Kedalaman"),
        ("log_energy", "Energi Seismik"),
        ("local_7d_count", "Kepadatan Klaster 7h"),
        ("nearest_volcano_km", "Jarak ke Gunung Api"),
    ]

    scored_items: list[dict[str, Any]] = []
    for idx, ev in enumerate(clean):
        z_row = X_scaled[idx]
        drivers: list[str] = []
        # Explain top drivers based on z-score direction
        ranked = sorted(
            range(len(feature_labels)),
            key=lambda k: abs(float(z_row[k])),
            reverse=True,
        )
        for k in ranked[:2]:
            fname, flabel = feature_labels[k]
            z_val = float(z_row[k])
            if abs(z_val) < 0.8:
                continue
            if fname == "depth_km":
                desc = "sangat dangkal" if z_val < 0 else "sangat dalam"
                drivers.append(f"{flabel} {desc} ({ev['depth_km']} km)")
            elif fname == "nearest_volcano_km":
                desc = "dekat gunung api" if z_val < 0 else "jauh dari busur vulkanik"
                drivers.append(f"{desc} ({nearest_volcano_names[idx]})")
            elif fname == "local_7d_count":
                drivers.append(f"Klaster padat ({int(feature_rows[idx][3])} gempa/7h)")
            else:
                direction = "tinggi" if z_val > 0 else "rendah"
                drivers.append(f"{flabel} {direction} (z={z_val:+.1f})")

        if not drivers:
            drivers.append("Kombinasi multivariat tidak lazim")

        scored_items.append(
            {
                "id": ev.get("id"),
                "title": ev.get("title"),
                "location": ev.get("location"),
                "lat": ev["lat"],
                "lon": ev["lon"],
                "magnitude": ev["magnitude"],
                "depth_km": ev["depth_km"],
                "local_7d_count": int(feature_rows[idx][3]),
                "nearest_volcano": nearest_volcano_names[idx],
                "occurred_at": ev.get("occurred_at"),
                "reported_at": ev.get("reported_at"),
                "is_anomaly": bool(preds[idx] == -1),
                "anomaly_score": round(float(norm_scores[idx]), 3),
                "explanation": " + ".join(drivers),
            }
        )

    scored_items.sort(key=lambda x: (-int(x["is_anomaly"]), -x["anomaly_score"]))
    anomalies = [item for item in scored_items if item["is_anomaly"]]

    return {
        "model": "IsolationForest (scikit-learn, n_estimators=100)",
        "qc": qc,
        "sample_size": n,
        "anomaly_count": len(anomalies),
        "contamination": safe_contam,
        "features": [f[0] for f in feature_labels],
        "anomalies": anomalies[:20],
        "all_scored": scored_items[:60],
        "disclaimer": settings.stats_disclaimer,
    }


def _extract_krb_score(pvmbg_location: dict[str, Any] | None) -> tuple[float, list[str]]:
    """Derive 0..100 KRB hazard score from public PVMBG my-location response."""
    if not isinstance(pvmbg_location, dict):
        return 25.0, ["Data KRB PVMBG tidak tersedia (nilai baseline moderat)"]
    payload = pvmbg_location.get("data") if "data" in pvmbg_location else pvmbg_location
    if not isinstance(payload, dict) or not payload:
        return 25.0, ["Lokasi di luar cakupan KRB aktif atau belum terpetakan"]

    score = 15.0
    notes: list[str] = []
    volc = payload.get("volcano")
    if isinstance(volc, dict) and (volc.get("namobj") or volc.get("remark")):
        score += 35.0
        notes.append(f"KRB Gunungapi: {volc.get('namobj', 'Teridentifikasi')}")
    eq = payload.get("earthquake") or payload.get("gempa")
    if isinstance(eq, dict) and eq:
        score += 20.0
        notes.append("Zona rawan gempabumi PVMBG")
    tsunami = payload.get("tsunami")
    if isinstance(tsunami, dict) and tsunami:
        score += 20.0
        notes.append("Zona rawan tsunami PVMBG")
    landslide = payload.get("landslide") or payload.get("gerakan_tanah")
    if isinstance(landslide, dict) and landslide:
        score += 20.0
        notes.append("Zona kerentanan gerakan tanah PVMBG")

    if not notes:
        prov = payload.get("provinsi") or ""
        kab = payload.get("kab_kota") or ""
        loc_text = f"{kab}, {prov}".strip(", ")
        notes.append(f"Wilayah terpantau PVMBG ({loc_text or 'Indonesia'})")

    return min(100.0, round(score, 1)), notes


def compute_location_risk(
    lat: float,
    lng: float,
    pvmbg_location: dict[str, Any] | None,
    usgs_events: list[dict[str, Any]],
    weather: dict[str, Any],
    air_quality: dict[str, Any] | None = None,
    terrain: dict[str, Any] | None = None,
    flood: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute transparent, weighted 0..100 multi-hazard composite risk score (6 factors)."""
    # 1. PVMBG KRB (weight 0.22)
    krb_score, krb_notes = _extract_krb_score(pvmbg_location)

    # 2. Seismic Exposure 30d within 200 km (weight 0.24)
    nearby_quakes: list[dict[str, Any]] = []
    exposure = 0.0
    for q in usgs_events:
        dist = haversine_km(lat, lng, float(q["lat"]), float(q["lon"]))
        if dist <= 200.0:
            mag = float(q["magnitude"])
            decay = math.exp(-dist / 90.0)
            exposure += max(0.2, (mag - 3.0) ** 1.6) * decay
            nearby_quakes.append({"dist_km": round(dist, 1), "mag": mag})
    seismic_score = min(100.0, round(exposure * 14.0, 1))

    # 3. Hydrometeorological Rain Trigger + DEM Slope Amplifier (weight 0.20)
    past_7d = float(weather.get("past_7d_rain_mm") or 0.0)
    forecast_3d = float(weather.get("forecast_3d_rain_mm") or 0.0)
    max_daily = float(weather.get("max_daily_rain_mm") or 0.0)
    hydromet_raw = (past_7d * 0.45) + (forecast_3d * 0.65) + (max_daily * 0.55)
    hydromet_base = hydromet_raw * 0.65

    terrain_data = terrain if isinstance(terrain, dict) else {"available": False}
    slope_deg = float(terrain_data.get("slope_deg") or 0.0) if terrain_data.get("available") else 0.0
    slope_boost = 0.0
    if terrain_data.get("available"):
        if slope_deg >= 30.0:
            slope_boost = 15.0
        elif slope_deg >= 15.0:
            slope_boost = 8.0
        elif slope_deg >= 8.0:
            slope_boost = 3.0
    hydromet_score = min(100.0, round(hydromet_base + slope_boost, 1))

    # 4. River Flood / Lahar Discharge via Copernicus GloFAS (weight 0.12)
    flood_data = flood if isinstance(flood, dict) else {"available": False}
    if flood_data.get("available"):
        ratio = float(flood_data.get("anomaly_ratio") or 1.0)
        fc_max = float(flood_data.get("forecast_7d_max_m3s") or 0.0)
        if ratio >= 2.2 and fc_max >= 15.0:
            flood_score = min(95.0, round(78.0 + (ratio - 2.2) * 8.0, 1))
        elif ratio >= 1.45 and fc_max >= 5.0:
            flood_score = min(74.0, round(45.0 + (ratio - 1.45) * 35.0, 1))
        else:
            flood_score = min(35.0, round(10.0 + max(0.0, ratio - 0.8) * 20.0, 1))
        flood_detail = (
            f"Status {flood_data.get('flood_level', 'Normal')} · "
            f"Saat ini {flood_data.get('current_discharge_m3s', 0)} m³/s · "
            f"Puncak 7h {fc_max} m³/s ({ratio}x median)"
        )
    else:
        flood_score = 15.0
        flood_detail = "Data debit sungai GloFAS belum tersedia (nilai dasar netral)"

    # 5. Air Quality, Ash/Dust (PM10) & Sulfur (SO2) (weight 0.10)
    aq_data = air_quality if isinstance(air_quality, dict) else {"available": False}
    if aq_data.get("available"):
        us_aqi = float(aq_data.get("us_aqi") or 0.0)
        pm10 = float(aq_data.get("pm10") or 0.0)
        so2 = float(aq_data.get("sulphur_dioxide") or 0.0)
        aq_base = min(100.0, (us_aqi / 200.0) * 100.0)
        if pm10 >= 100.0:
            aq_base = min(100.0, aq_base + 15.0)
        if so2 >= 40.0:
            aq_base = min(100.0, aq_base + 12.0)
        aq_score = round(aq_base, 1)
        aq_detail = (
            f"{aq_data.get('aqi_category', '-')} (AQI {int(round(us_aqi))}) · "
            f"PM10 {pm10:.1f} · SO₂ {so2:.1f} µg/m³"
        )
    else:
        aq_score = 15.0
        aq_detail = "Data kualitas udara Open-Meteo belum tersedia (nilai dasar netral)"

    # 6. Active Volcano Proximity (weight 0.12)
    nearest_v, v_dist = find_nearest_volcano(lat, lng)
    if v_dist <= 15.0:
        volc_score = 95.0
    elif v_dist <= 40.0:
        volc_score = 70.0
    elif v_dist <= 80.0:
        volc_score = 45.0
    elif v_dist <= 150.0:
        volc_score = 20.0
    else:
        volc_score = 5.0

    weights = {
        "krb": 0.22,
        "seismic": 0.24,
        "hydromet": 0.20,
        "flood": 0.12,
        "air_quality": 0.10,
        "volcano": 0.12,
    }
    total_score = round(
        krb_score * weights["krb"]
        + seismic_score * weights["seismic"]
        + hydromet_score * weights["hydromet"]
        + flood_score * weights["flood"]
        + aq_score * weights["air_quality"]
        + volc_score * weights["volcano"],
        1,
    )

    if total_score >= 75:
        risk_level = "Sangat Tinggi"
    elif total_score >= 55:
        risk_level = "Tinggi"
    elif total_score >= 30:
        risk_level = "Sedang"
    else:
        risk_level = "Rendah"

    slope_note = (
        f" · Lereng {terrain_data.get('slope_class')} ({slope_deg:.1f}°)"
        if terrain_data.get("available")
        else ""
    )

    factors = [
        {
            "key": "krb",
            "label": "Zona KRB PVMBG",
            "score": krb_score,
            "weight": weights["krb"],
            "weighted_contribution": round(krb_score * weights["krb"], 1),
            "detail": "; ".join(krb_notes),
        },
        {
            "key": "seismic",
            "label": "Paparan Seismik 30 Hari (Radius 200 km)",
            "score": seismic_score,
            "weight": weights["seismic"],
            "weighted_contribution": round(seismic_score * weights["seismic"], 1),
            "detail": (
                f"{len(nearby_quakes)} gempa terpantau"
                + (
                    f" (terbesar M {max(q['mag'] for q in nearby_quakes):.1f})"
                    if nearby_quakes
                    else ""
                )
            ),
        },
        {
            "key": "hydromet",
            "label": "Pemicu Hujan & Lereng DEM (Longsor/Lahar)",
            "score": hydromet_score,
            "weight": weights["hydromet"],
            "weighted_contribution": round(hydromet_score * weights["hydromet"], 1),
            "detail": f"Hujan 7h lalu: {past_7d:.1f} mm · Prakiraan 3h: {forecast_3d:.1f} mm{slope_note}",
        },
        {
            "key": "flood",
            "label": "Debit Sungai & Banjir (Copernicus GloFAS)",
            "score": flood_score,
            "weight": weights["flood"],
            "weighted_contribution": round(flood_score * weights["flood"], 1),
            "detail": flood_detail,
        },
        {
            "key": "air_quality",
            "label": "Kualitas Udara, Abu (PM10) & Gas SO₂",
            "score": aq_score,
            "weight": weights["air_quality"],
            "weighted_contribution": round(aq_score * weights["air_quality"], 1),
            "detail": aq_detail,
        },
        {
            "key": "volcano",
            "label": "Kedekatan Gunung Api Aktif",
            "score": volc_score,
            "weight": weights["volcano"],
            "weighted_contribution": round(volc_score * weights["volcano"], 1),
            "detail": f"{nearest_v['name']} ({v_dist:.1f} km), angin dominan ke {weather.get('dominant_wind_sector', 'SE')}",
        },
    ]

    return {
        "lat": round(lat, 4),
        "lng": round(lng, 4),
        "risk_score": total_score,
        "risk_level": risk_level,
        "nearest_volcano": {
            "id": nearest_v["id"],
            "name": nearest_v["name"],
            "distance_km": v_dist,
            "province": nearest_v["province"],
        },
        "factors": factors,
        "weather": weather,
        "air_quality": aq_data,
        "terrain": terrain_data,
        "flood": flood_data,
        "data_completeness": {
            "pvmbg_public": bool(pvmbg_location and pvmbg_location.get("success", True)),
            "usgs_events": len(usgs_events),
            "open_meteo_days": len((weather.get("daily") or {}).get("dates") or []),
            "air_quality": bool(aq_data.get("available")),
            "terrain": bool(terrain_data.get("available")),
            "flood": bool(flood_data.get("available")),
        },
        "disclaimer": settings.stats_disclaimer,
    }


def build_deterministic_brief(
    risk_assessment: dict[str, Any],
    lisa_summary: dict[str, Any] | None = None,
    anomaly_summary: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate deterministic zero-cost Citizen & Analyst AI briefs."""
    score = risk_assessment["risk_score"]
    level = risk_assessment["risk_level"]
    nearest = risk_assessment["nearest_volcano"]
    factors = sorted(
        risk_assessment["factors"],
        key=lambda f: f["weighted_contribution"],
        reverse=True,
    )
    top_factor = factors[0]
    weather = risk_assessment.get("weather") or {}
    aq = risk_assessment.get("air_quality") or {}
    flood = risk_assessment.get("flood") or {}

    actions: list[str] = []
    if top_factor["key"] == "hydromet":
        actions.append(
            "Waspadai potensi longsor lereng dan banjir lahar hujan saat curah hujan tinggi."
        )
    elif top_factor["key"] == "flood" or flood.get("flood_level") in ("Meningkat", "Tinggi"):
        actions.append(
            "Waspadai kenaikan debit sungai dan hindari beraktivitas di bantaran saat hujan deras."
        )
    elif top_factor["key"] == "air_quality" or (
        aq.get("available")
        and (float(aq.get("us_aqi") or 0) >= 101 or float(aq.get("pm10") or 0) >= 100)
    ):
        actions.append(
            "Gunakan masker medis atau N95 di luar ruangan karena kualitas udara atau debu/abu sedang meningkat."
        )
    elif top_factor["key"] == "seismic":
        actions.append(
            "Pastikan jalur evakuasi rumah aman dari benda jatuh dan pantau gempa susulan BMKG."
        )
    else:
        actions.append(
            f"Kenali rute evakuasi dan jarak aman dari Gunung {nearest['name']} ({nearest['distance_km']} km)."
        )
    actions.append("Siapkan tas siaga bencana (air minum, P3K, senter, dokumen penting).")
    actions.append("Ikuti selalu kanal resmi BMKG, PVMBG, dan BPBD setempat untuk peringatan dini.")

    citizen_brief = (
        f"Skor indeks multi-bahaya di koordinat ini berada pada level {level} ({score}/100). "
        f"Faktor penyumbang terbesar saat ini adalah {top_factor['label']} ({top_factor['detail']}). "
        f"Gunung api terdekat adalah {nearest['name']} berjarak {nearest['distance_km']} km "
        f"dengan arah angin dominan menuju {weather.get('dominant_wind_sector', 'SE')}."
    )

    lisa_text = ""
    if lisa_summary:
        gm = lisa_summary.get("global_moran") or {}
        hh = (lisa_summary.get("summary_counts") or {}).get("HH", 0)
        lisa_text = (
            f" Global Moran's I = {gm.get('I', 0)} (p={gm.get('p_value', 1)}, {gm.get('pattern', '-')}), "
            f"teridentifikasi {hh} sel hotspot LISA (HH)."
        )

    anom_text = ""
    if anomaly_summary:
        anom_text = (
            f" Model Isolation Forest menandai {anomaly_summary.get('anomaly_count', 0)} "
            f"kejadian anomali dari {anomaly_summary.get('sample_size', 0)} event."
        )

    analyst_brief = (
        f"[Explainable Composite Risk = {score}/100 ({level})] "
        f"Top driver: {top_factor['key']} (kontribusi {top_factor['weighted_contribution']} poin). "
        f"Curah hujan 7h={weather.get('past_7d_rain_mm', 0)} mm, "
        f"prakiraan 3h={weather.get('forecast_3d_rain_mm', 0)} mm."
        f"{lisa_text}{anom_text}"
    )

    return {
        "citizen_brief": citizen_brief,
        "analyst_brief": analyst_brief,
        "recommended_actions": actions,
        "top_driver": top_factor["label"],
    }


def build_markdown_report(
    lisa_result: dict[str, Any],
    eda_result: dict[str, Any],
    anomaly_result: dict[str, Any],
    days: int,
) -> str:
    """Build downloadable Markdown analytical report."""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    qc = lisa_result["qc"]
    gm = lisa_result["global_moran"]
    sc = lisa_result["summary_counts"]
    gr = eda_result["gutenberg_richter"]
    stats = eda_result["summary_stats"]

    lines = [
        f"# Laporan Analisis Spasial & AI Kebencanaan — SwaraBumi v2",
        f"",
        f"- **Waktu Generate:** {now_str}",
        f"- **Jendela Data:** {days} hari terakhir",
        f"- **Sumber Data Terbuka:** {settings.official_source}",
        f"- **CRS & QC:** `{qc['crs']}` ({qc['valid_count']} titik valid dari {qc['total_raw']} mentah, {qc['dropped_count']} dibuang, {qc['duplicate_count']} duplikat)",
        f"",
        f"> **Catatan:** {settings.stats_disclaimer}",
        f"",
        f"## 1. Autokorelasi Spasial & LISA Hotspot",
        f"- **Bobot Spasial ($W$):** `{lisa_result['weights']['weight_type']}` (n={lisa_result['weights']['n_units']} sel grid, row-standardized)",
        f"- **Global Moran's I:** `{gm['I']}` (E[I]=`{gm['expected_I']}`, Z=`{gm['z_score']}`, p-value=`{gm['p_value']}`)",
        f"- **Interpretasi Pola:** {gm['pattern']}",
        f"- **Distribusi Klaster LISA (p < 0.05):** HH (Hotspot)={sc['HH']}, LL (Coldspot)={sc['LL']}, HL={sc['HL']}, LH={sc['LH']}, NS={sc['NS']}",
        f"",
        f"## 2. Analisis Seismisitas (EDA & Gutenberg-Richter)",
        f"- **Total Kejadian Valid:** {eda_result['sample_size']}",
        f"- **Magnitudo Maksimum / Rata-rata:** M {stats['max_magnitude']} / M {stats['mean_magnitude']}",
        f"- **Median Kedalaman:** {stats['median_depth_km']} km",
        f"- **Gutenberg-Richter b-value:** `{gr['b_value']}` (±{gr['b_std_err']}) pada Mc={gr['mc']}",
        f"- **Alarm CUSUM Harian:** {len(eda_result['daily_series']['control_chart']['cusum_alarms'])} hari melewati ambang batas",
        f"",
        f"## 3. Deteksi Anomali Lokal AI (Isolation Forest)",
        f"- **Model:** {anomaly_result['model']}",
        f"- **Anomali Terdeteksi:** {anomaly_result['anomaly_count']} dari {anomaly_result['sample_size']} kejadian",
        f"",
        f"| Lokasi | Magnitudo | Kedalaman | Skor Anomali | Penjelasan Fitur |",
        f"|---|---:|---:|---:|---|",
    ]
    for item in anomaly_result.get("anomalies", [])[:10]:
        lines.append(
            f"| {item['location']} | M {item['magnitude']} | {item['depth_km']} km | {item['anomaly_score']} | {item['explanation']} |"
        )
    if not anomaly_result.get("anomalies"):
        lines.append("| - | - | - | - | Tidak ada anomali signifikan pada periode ini |")

    lines.append("")
    return "\n".join(lines)
