"""Curated catalog of active Indonesian volcanoes for Open Geo-Intelligence Hub."""

from __future__ import annotations

import math
from typing import Any

INDONESIA_VOLCANOES: list[dict[str, Any]] = [
    {
        "id": "MER",
        "name": "Merapi",
        "province": "DI Yogyakarta & Jawa Tengah",
        "region": "Jawa",
        "lat": -7.5407,
        "lon": 110.4457,
        "elevation_m": 2968,
        "reference_level": 3,
        "reference_status_label": "Katalog Referensi (Level III / Siaga)",
    },
    {
        "id": "SMR",
        "name": "Semeru",
        "province": "Jawa Timur",
        "region": "Jawa",
        "lat": -8.108,
        "lon": 112.922,
        "elevation_m": 3676,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "LWT",
        "name": "Lewotobi Laki-Laki",
        "province": "Nusa Tenggara Timur",
        "region": "Nusa Tenggara",
        "lat": -8.542,
        "lon": 122.775,
        "elevation_m": 1584,
        "reference_level": 3,
        "reference_status_label": "Katalog Referensi (Level III / Siaga)",
    },
    {
        "id": "IBU",
        "name": "Ibu",
        "province": "Maluku Utara",
        "region": "Maluku",
        "lat": 1.488,
        "lon": 127.63,
        "elevation_m": 1325,
        "reference_level": 3,
        "reference_status_label": "Katalog Referensi (Level III / Siaga)",
    },
    {
        "id": "MAR",
        "name": "Marapi",
        "province": "Sumatera Barat",
        "region": "Sumatera",
        "lat": -0.381,
        "lon": 100.474,
        "elevation_m": 2891,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "SIN",
        "name": "Sinabung",
        "province": "Sumatera Utara",
        "region": "Sumatera",
        "lat": 3.17,
        "lon": 98.392,
        "elevation_m": 2460,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "KRD",
        "name": "Karangetang",
        "province": "Sulawesi Utara",
        "region": "Sulawesi",
        "lat": 2.781,
        "lon": 125.407,
        "elevation_m": 1784,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "AGU",
        "name": "Agung",
        "province": "Bali",
        "region": "Bali & Nusa Tenggara",
        "lat": -8.343,
        "lon": 115.508,
        "elevation_m": 3142,
        "reference_level": 1,
        "reference_status_label": "Katalog Referensi (Level I / Normal)",
    },
    {
        "id": "RIN",
        "name": "Rinjani",
        "province": "Nusa Tenggara Barat",
        "region": "Bali & Nusa Tenggara",
        "lat": -8.42,
        "lon": 116.47,
        "elevation_m": 3726,
        "reference_level": 1,
        "reference_status_label": "Katalog Referensi (Level I / Normal)",
    },
    {
        "id": "SOP",
        "name": "Soputan",
        "province": "Sulawesi Utara",
        "region": "Sulawesi",
        "lat": 1.108,
        "lon": 124.73,
        "elevation_m": 1784,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "KRA",
        "name": "Anak Krakatau",
        "province": "Lampung",
        "region": "Selat Sunda",
        "lat": -6.102,
        "lon": 105.423,
        "elevation_m": 157,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "TAN",
        "name": "Tangkuban Parahu",
        "province": "Jawa Barat",
        "region": "Jawa",
        "lat": -6.77,
        "lon": 107.6,
        "elevation_m": 2084,
        "reference_level": 1,
        "reference_status_label": "Katalog Referensi (Level I / Normal)",
    },
    {
        "id": "GAM",
        "name": "Gamalama",
        "province": "Maluku Utara",
        "region": "Maluku",
        "lat": 0.8,
        "lon": 127.33,
        "elevation_m": 1715,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "DUK",
        "name": "Dukono",
        "province": "Maluku Utara",
        "region": "Maluku",
        "lat": 1.693,
        "lon": 127.894,
        "elevation_m": 1229,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "AWU",
        "name": "Awu",
        "province": "Sulawesi Utara",
        "region": "Sulawesi",
        "lat": 3.682,
        "lon": 125.456,
        "elevation_m": 1320,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "KEL",
        "name": "Kelud",
        "province": "Jawa Timur",
        "region": "Jawa",
        "lat": -7.93,
        "lon": 112.308,
        "elevation_m": 1731,
        "reference_level": 1,
        "reference_status_label": "Katalog Referensi (Level I / Normal)",
    },
    {
        "id": "BRO",
        "name": "Bromo",
        "province": "Jawa Timur",
        "region": "Jawa",
        "lat": -7.942,
        "lon": 112.95,
        "elevation_m": 2329,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "SLA",
        "name": "Slamet",
        "province": "Jawa Tengah",
        "region": "Jawa",
        "lat": -7.242,
        "lon": 109.208,
        "elevation_m": 3428,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "IJE",
        "name": "Ijen",
        "province": "Jawa Timur",
        "region": "Jawa",
        "lat": -8.058,
        "lon": 114.242,
        "elevation_m": 2386,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
    {
        "id": "LOK",
        "name": "Lokon",
        "province": "Sulawesi Utara",
        "region": "Sulawesi",
        "lat": 1.358,
        "lon": 124.792,
        "elevation_m": 1580,
        "reference_level": 2,
        "reference_status_label": "Katalog Referensi (Level II / Waspada)",
    },
]

_VOLCANO_BY_ID: dict[str, dict[str, Any]] = {v["id"]: v for v in INDONESIA_VOLCANOES}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in kilometers between two WGS84 points."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def get_volcano_by_id(volcano_id: str) -> dict[str, Any] | None:
    """Return volcano catalog entry by uppercase ID."""
    return _VOLCANO_BY_ID.get(volcano_id.strip().upper())


def find_nearest_volcano(lat: float, lon: float) -> tuple[dict[str, Any], float]:
    """Return (nearest_volcano_dict, distance_km) from INDONESIA_VOLCANOES."""
    best = INDONESIA_VOLCANOES[0]
    best_dist = float("inf")
    for volcano in INDONESIA_VOLCANOES:
        dist = haversine_km(lat, lon, float(volcano["lat"]), float(volcano["lon"]))
        if dist < best_dist:
            best_dist = dist
            best = volcano
    return dict(best), round(best_dist, 2)
