"""Unified Open Geohazard Data Hub (BMKG TEWS, USGS FDSN, Open-Meteo, PVMBG Public).

Replaces expired MAGMA v2 authenticated endpoints with permanent open public APIs,
with in-memory + disk TTL caching and graceful fallback on upstream errors.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json
import math
import os
from pathlib import Path
import re
import time
from typing import Any

import httpx

from .config import settings
from .volcano_catalog import (
    INDONESIA_VOLCANOES,
    get_volcano_by_id,
    haversine_km,
)

_DATA_DIR = (
    Path("/tmp/swarabumi_data")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent.parent / "data"
)
OPEN_CACHE_PATH = _DATA_DIR / "open_data_cache.json"
WIB_TZ = timezone(timedelta(hours=7))

_DEPTH_NUM_RE = re.compile(r"(\d+(?:[.,]\d+)?)")
_COORD_HEMI_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(LS|LU|BT|BB)", re.IGNORECASE)

LANDSLIDE_WATCH_REGIONS: list[dict[str, Any]] = [
    {
        "id": "GT-JATENG-1",
        "name": "Perbukitan Menoreh, Kulon Progo",
        "lat": -7.81,
        "lon": 110.11,
        "zone": "Zona Kerentanan Gerakan Tanah Menengah–Tinggi",
    },
    {
        "id": "GT-JABAR-1",
        "name": "Lereng Selatan Garut & Tasikmalaya",
        "lat": -7.35,
        "lon": 107.92,
        "zone": "Zona Kerentanan Gerakan Tanah Tinggi",
    },
    {
        "id": "GT-JATIM-1",
        "name": "Lereng Pronojiwo, Lumajang",
        "lat": -8.21,
        "lon": 112.94,
        "zone": "Zona Kerentanan Gerakan Tanah Tinggi",
    },
    {
        "id": "GT-SUMBAR-1",
        "name": "Koridor Lembah Anai & Agam",
        "lat": -0.48,
        "lon": 100.34,
        "zone": "Zona Kerentanan Gerakan Tanah Tinggi",
    },
]


def _classify_aqi(us_aqi: float | None) -> str:
    if us_aqi is None:
        return "Belum tersedia"
    if us_aqi <= 50:
        return "Baik"
    if us_aqi <= 100:
        return "Sedang"
    if us_aqi <= 150:
        return "Tidak sehat bagi sensitif"
    if us_aqi <= 200:
        return "Tidak sehat"
    return "Sangat tidak sehat"


def compute_slope_from_stencil(
    elevations: list[float],
    lat: float,
    step_m: float = 100.0,
) -> dict[str, Any]:
    """Estimate elevation & terrain slope from a 5-point DEM stencil [C, N, S, E, W]."""
    _ = lat
    if not isinstance(elevations, list) or len(elevations) < 5:
        return {
            "available": False,
            "elevation_m": None,
            "slope_deg": None,
            "slope_pct": None,
            "slope_class": "Belum tersedia",
            "coastal_lowland": False,
        }
    try:
        z_c, z_n, z_s, z_e, z_w = (float(elevations[i]) for i in range(5))
    except (TypeError, ValueError):
        return {
            "available": False,
            "elevation_m": None,
            "slope_deg": None,
            "slope_pct": None,
            "slope_class": "Belum tersedia",
            "coastal_lowland": False,
        }
    safe_step = max(1.0, float(step_m))
    dz_dy = (z_n - z_s) / (2.0 * safe_step)
    dz_dx = (z_e - z_w) / (2.0 * safe_step)
    grad = math.hypot(dz_dx, dz_dy)
    slope_deg = round(math.degrees(math.atan(grad)), 1)
    slope_pct = round(grad * 100.0, 1)

    if slope_deg >= 30.0:
        slope_class = "Sangat curam"
    elif slope_deg >= 15.0:
        slope_class = "Curam"
    elif slope_deg >= 5.0:
        slope_class = "Landai"
    else:
        slope_class = "Datar"

    return {
        "available": True,
        "elevation_m": round(z_c, 1),
        "slope_deg": slope_deg,
        "slope_pct": slope_pct,
        "slope_class": slope_class,
        "coastal_lowland": bool(z_c <= 15.0),
    }


def _degrees_to_sector(deg: float | None) -> str | None:
    """Convert meteorological wind direction degrees (0..360) into 8-sector compass."""
    if deg is None or not math.isfinite(deg):
        return None
    sectors = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")
    idx = int(((deg % 360.0) + 22.5) // 45.0) % 8
    return sectors[idx]


def _parse_bmkg_coord(text: str | None, is_lat: bool) -> float | None:
    if not text:
        return None
    match = _COORD_HEMI_RE.search(str(text))
    if match:
        val = float(match.group(1).replace(",", "."))
        hemi = match.group(2).upper()
        if is_lat and hemi == "LS":
            return -val
        if not is_lat and hemi == "BB":
            return -val
        return val
    try:
        return float(str(text).replace(",", ".").strip())
    except ValueError:
        return None


def _parse_bmkg_row(row: dict[str, Any], idx: int) -> dict[str, Any] | None:
    lat: float | None = None
    lon: float | None = None
    coords_str = str(row.get("Coordinates") or "").strip()
    if "," in coords_str:
        parts = coords_str.split(",", 1)
        try:
            lat = float(parts[0].strip())
            lon = float(parts[1].strip())
        except ValueError:
            lat, lon = None, None

    if lat is None:
        lat = _parse_bmkg_coord(row.get("Lintang"), is_lat=True)
    if lon is None:
        lon = _parse_bmkg_coord(row.get("Bujur"), is_lat=False)
    if lat is None or lon is None:
        return None

    try:
        mag = float(str(row.get("Magnitude") or "0").replace(",", "."))
    except ValueError:
        mag = 0.0

    depth_match = _DEPTH_NUM_RE.search(str(row.get("Kedalaman") or "10"))
    depth_km = float(depth_match.group(1).replace(",", ".")) if depth_match else 10.0

    dt_iso = str(row.get("DateTime") or "").strip()
    if not dt_iso:
        dt_iso = datetime.now(timezone.utc).isoformat()
    try:
        dt_parsed = datetime.fromisoformat(dt_iso.replace("Z", "+00:00"))
        if dt_parsed.tzinfo is None:
            dt_parsed = dt_parsed.replace(tzinfo=timezone.utc)
        wib_label = dt_parsed.astimezone(WIB_TZ).strftime("%d %b %Y %H:%M WIB")
    except ValueError:
        dt_parsed = datetime.now(timezone.utc)
        wib_label = f"{row.get('Tanggal', '')} {row.get('Jam', '')}".strip() or "Terkini"

    region = str(row.get("Wilayah") or "Indonesia").strip()
    potensi = str(row.get("Potensi") or "Tidak berpotensi tsunami").strip()
    dirasakan = str(row.get("Dirasakan") or "").strip()

    return {
        "id": f"BMKG-{dt_parsed.strftime('%Y%m%d%H%M%S')}-{idx}",
        "source": "BMKG TEWS",
        "title": f"M {mag:.1f} {region}",
        "location": region,
        "magnitude": round(mag, 2),
        "depth_km": round(depth_km, 1),
        "lat": round(lat, 4),
        "lon": round(lon, 4),
        "mmi": dirasakan if dirasakan else "Tidak dirasakan",
        "tsunami_status": potensi,
        "is_tsunamigenic": "berpotensi tsunami" in potensi.lower()
        and "tidak berpotensi" not in potensi.lower(),
        "reported_at": wib_label,
        "occurred_at": dt_parsed.isoformat(),
        "timestamp_ms": int(dt_parsed.timestamp() * 1000),
    }


class OpenDataHub:
    """Async multi-source open geohazard client with TTL cache and fallback."""

    def __init__(self) -> None:
        self._cache: dict[str, tuple[float, datetime, Any]] = {}
        self._load_disk_cache()

    def _ttl(self) -> int:
        return max(30, int(settings.open_data_cache_ttl_seconds))

    def _load_disk_cache(self) -> None:
        if not OPEN_CACHE_PATH.exists():
            return
        try:
            raw = json.loads(OPEN_CACHE_PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError, TypeError):
            return
        if not isinstance(raw, dict):
            return
        now_utc = datetime.now(timezone.utc)
        now_mono = time.monotonic()
        for key, item in raw.items():
            if not isinstance(item, dict) or "fetched_at" not in item:
                continue
            try:
                fetched_at = datetime.fromisoformat(str(item["fetched_at"]))
                if fetched_at.tzinfo is None:
                    fetched_at = fetched_at.replace(tzinfo=timezone.utc)
            except ValueError:
                continue
            age = max(0.0, (now_utc - fetched_at).total_seconds())
            if age < self._ttl() * 4:
                self._cache[key] = (now_mono - age, fetched_at, item.get("data"))

    def _save_disk_cache(self) -> None:
        try:
            OPEN_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            now_mono = time.monotonic()
            payload: dict[str, Any] = {}
            for key, (mono_ts, fetched_at, data) in self._cache.items():
                if (now_mono - mono_ts) < self._ttl() * 2:
                    payload[key] = {
                        "fetched_at": fetched_at.isoformat(),
                        "data": data,
                    }
            OPEN_CACHE_PATH.write_text(json.dumps(payload), encoding="utf-8")
        except (OSError, TypeError, ValueError):
            pass

    def _get_cached(self, key: str) -> tuple[Any, datetime, bool] | None:
        item = self._cache.get(key)
        if not item:
            return None
        mono_ts, fetched_at, data = item
        age = time.monotonic() - mono_ts
        if age < self._ttl():
            return data, fetched_at, False
        return None

    def _get_stale(self, key: str) -> tuple[Any, datetime] | None:
        item = self._cache.get(key)
        if not item:
            return None
        _, fetched_at, data = item
        return data, fetched_at

    def _set_cache(self, key: str, data: Any) -> datetime:
        now = datetime.now(timezone.utc)
        self._cache[key] = (time.monotonic(), now, data)
        self._save_disk_cache()
        return now

    def _wrap(self, data: Any, fetched_at: datetime, is_stale: bool) -> dict[str, Any]:
        return {
            "source": settings.official_source,
            "updated_at": fetched_at.isoformat(),
            "is_stale": is_stale,
            "disclaimer": settings.official_disclaimer,
            "data": data,
        }

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=20.0,
            follow_redirects=True,
            headers={"User-Agent": "SwaraBumi-v2/2.0 (Open Geo-Intelligence)"},
        )

    async def get_bmkg_earthquakes(self) -> dict[str, Any]:
        """Fetch live Indonesian earthquakes from BMKG TEWS (autogempa, terkini, dirasakan)."""
        cache_key = "bmkg:earthquakes"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        base = settings.bmkg_base_url.rstrip("/")
        endpoints = [
            f"{base}/autogempa.json",
            f"{base}/gempaterkini.json",
            f"{base}/gempadirasakan.json",
        ]
        parsed: list[dict[str, Any]] = []
        seen_keys: set[tuple[str, float, float]] = set()

        try:
            async with self._client() as client:
                responses = await asyncio.gather(
                    *(client.get(url) for url in endpoints),
                    return_exceptions=True,
                )
            idx = 0
            for resp in responses:
                if isinstance(resp, Exception):
                    continue
                if resp.status_code >= 400:
                    continue
                payload = resp.json()
                raw_gempa = (payload.get("Infogempa") or {}).get("gempa")
                if isinstance(raw_gempa, dict):
                    rows = [raw_gempa]
                elif isinstance(raw_gempa, list):
                    rows = raw_gempa
                else:
                    rows = []
                for row in rows:
                    if not isinstance(row, dict):
                        continue
                    item = _parse_bmkg_row(row, idx)
                    idx += 1
                    if not item:
                        continue
                    dedup_key = (
                        item["occurred_at"][:16],
                        round(item["lat"], 2),
                        round(item["lon"], 2),
                    )
                    if dedup_key not in seen_keys:
                        seen_keys.add(dedup_key)
                        parsed.append(item)

            parsed.sort(key=lambda r: r.get("timestamp_ms", 0), reverse=True)
            fetched_at = self._set_cache(cache_key, parsed)
            return self._wrap(parsed, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            return self._wrap([], datetime.now(timezone.utc), True)

    async def get_usgs_earthquakes(
        self, days: int = 30, min_magnitude: float = 3.5
    ) -> dict[str, Any]:
        """Fetch Indonesian seismic catalog from USGS FDSN GeoJSON API."""
        safe_days = max(1, min(int(days), 120))
        safe_mag = round(max(1.0, min(float(min_magnitude), 8.0)), 1)
        cache_key = f"usgs:eq:{safe_days}:{safe_mag}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        end_dt = datetime.now(timezone.utc)
        start_dt = end_dt - timedelta(days=safe_days)
        params = {
            "format": "geojson",
            "starttime": start_dt.strftime("%Y-%m-%dT%H:%M:%S"),
            "endtime": end_dt.strftime("%Y-%m-%dT%H:%M:%S"),
            "minlatitude": -11.0,
            "maxlatitude": 6.5,
            "minlongitude": 94.5,
            "maxlongitude": 141.5,
            "minmagnitude": safe_mag,
            "orderby": "time",
            "limit": 2000,
        }

        try:
            async with self._client() as client:
                resp = await client.get(settings.usgs_api_url, params=params)
                resp.raise_for_status()
                payload = resp.json()

            events: list[dict[str, Any]] = []
            for feat in payload.get("features", []) or []:
                geom = feat.get("geometry") or {}
                props = feat.get("properties") or {}
                coords = geom.get("coordinates") or []
                if len(coords) < 2:
                    continue
                lon = coords[0]
                lat = coords[1]
                depth_km = coords[2] if len(coords) > 2 and coords[2] is not None else 10.0
                mag = props.get("mag")
                if lat is None or lon is None or mag is None:
                    continue
                ts_ms = int(props.get("time") or 0)
                dt = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc)
                mag_f = float(mag)
                depth_f = max(0.0, float(depth_km))
                events.append(
                    {
                        "id": str(feat.get("id") or f"USGS-{ts_ms}"),
                        "source": "USGS FDSN",
                        "title": f"M {mag_f:.1f} {props.get('place') or 'Indonesia'}",
                        "location": str(props.get("place") or "Indonesia"),
                        "magnitude": round(mag_f, 2),
                        "depth_km": round(depth_f, 1),
                        "lat": round(float(lat), 4),
                        "lon": round(float(lon), 4),
                        "tsunami": int(props.get("tsunami") or 0),
                        "log_energy": round(1.5 * mag_f + 4.8, 3),
                        "occurred_at": dt.isoformat(),
                        "reported_at": dt.astimezone(WIB_TZ).strftime("%d %b %Y %H:%M WIB"),
                        "timestamp_ms": ts_ms,
                    }
                )

            fetched_at = self._set_cache(cache_key, events)
            return self._wrap(events, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            return self._wrap([], datetime.now(timezone.utc), True)

    async def get_weather_risk(self, lat: float, lng: float) -> dict[str, Any]:
        """Fetch 7-day past + 7-day forecast rainfall & wind from Open-Meteo."""
        cache_key = f"meteo:{lat:.2f}:{lng:.2f}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        params = {
            "latitude": round(lat, 4),
            "longitude": round(lng, 4),
            "daily": (
                "precipitation_sum,rain_sum,wind_speed_10m_max,"
                "wind_direction_10m_dominant,temperature_2m_max"
            ),
            "past_days": 7,
            "forecast_days": 7,
            "timezone": "Asia/Jakarta",
        }
        try:
            async with self._client() as client:
                resp = await client.get(settings.open_meteo_url, params=params)
                resp.raise_for_status()
                raw = resp.json()

            daily = raw.get("daily") or {}
            dates = list(daily.get("time") or [])
            precip = [float(v or 0.0) for v in (daily.get("precipitation_sum") or [])]
            wind_speed = [float(v or 0.0) for v in (daily.get("wind_speed_10m_max") or [])]
            wind_deg = [
                float(v) if v is not None else None
                for v in (daily.get("wind_direction_10m_dominant") or [])
            ]
            temp_max = [
                float(v) if v is not None else None
                for v in (daily.get("temperature_2m_max") or [])
            ]

            past_slice = precip[:7]
            forecast_slice = precip[7:14]
            past_7d_rain = round(sum(past_slice), 1)
            forecast_3d_rain = round(sum(forecast_slice[:3]), 1)
            forecast_7d_rain = round(sum(forecast_slice), 1)
            max_daily_rain = round(max(precip) if precip else 0.0, 1)

            wind_sectors = [_degrees_to_sector(d) for d in wind_deg if d is not None]
            dominant_sector = (
                max(set(wind_sectors), key=wind_sectors.count)
                if wind_sectors
                else "SE"
            )

            data = {
                "lat": round(lat, 4),
                "lng": round(lng, 4),
                "past_7d_rain_mm": past_7d_rain,
                "forecast_3d_rain_mm": forecast_3d_rain,
                "forecast_7d_rain_mm": forecast_7d_rain,
                "max_daily_rain_mm": max_daily_rain,
                "dominant_wind_sector": dominant_sector,
                "wind_sectors": wind_sectors,
                "daily": {
                    "dates": dates,
                    "precipitation_mm": [round(x, 1) for x in precip],
                    "wind_speed_kmh": [round(x, 1) for x in wind_speed],
                    "wind_direction_deg": wind_deg,
                    "temp_max_c": temp_max,
                },
            }
            fetched_at = self._set_cache(cache_key, data)
            return self._wrap(data, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            fallback = {
                "lat": round(lat, 4),
                "lng": round(lng, 4),
                "past_7d_rain_mm": 0.0,
                "forecast_3d_rain_mm": 0.0,
                "forecast_7d_rain_mm": 0.0,
                "max_daily_rain_mm": 0.0,
                "dominant_wind_sector": "SE",
                "wind_sectors": [],
                "daily": {
                    "dates": [],
                    "precipitation_mm": [],
                    "wind_speed_kmh": [],
                    "wind_direction_deg": [],
                    "temp_max_c": [],
                },
            }
            return self._wrap(fallback, datetime.now(timezone.utc), True)

    async def get_air_quality(self, lat: float, lng: float) -> dict[str, Any]:
        """Fetch live PM2.5, PM10 (ash/dust), SO2 (sulfur), and AQI from Open-Meteo."""
        cache_key = f"aq:{lat:.2f}:{lng:.2f}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        params = {
            "latitude": round(lat, 4),
            "longitude": round(lng, 4),
            "current": "pm10,pm2_5,sulphur_dioxide,european_aqi,us_aqi",
            "hourly": "pm10,pm2_5,sulphur_dioxide",
            "forecast_days": 2,
            "timezone": "Asia/Jakarta",
        }
        try:
            async with self._client() as client:
                resp = await client.get(settings.open_meteo_air_quality_url, params=params)
                resp.raise_for_status()
                raw = resp.json()

            current = raw.get("current") or {}
            hourly = raw.get("hourly") or {}
            pm2_5 = float(current.get("pm2_5") or 0.0)
            pm10 = float(current.get("pm10") or 0.0)
            so2 = float(current.get("sulphur_dioxide") or 0.0)
            us_aqi = int(round(float(current.get("us_aqi") or 0.0)))
            eu_aqi = int(round(float(current.get("european_aqi") or 0.0)))

            h_pm10 = [float(v or 0.0) for v in (hourly.get("pm10") or [])[:24]]
            h_so2 = [float(v or 0.0) for v in (hourly.get("sulphur_dioxide") or [])[:24]]
            peak_pm10 = round(max(h_pm10) if h_pm10 else pm10, 1)
            peak_so2 = round(max(h_so2) if h_so2 else so2, 1)

            data = {
                "available": True,
                "pm2_5": round(pm2_5, 1),
                "pm10": round(pm10, 1),
                "sulphur_dioxide": round(so2, 1),
                "us_aqi": us_aqi,
                "european_aqi": eu_aqi,
                "aqi_category": _classify_aqi(us_aqi),
                "peak_pm10_24h": peak_pm10,
                "peak_so2_24h": peak_so2,
                "ash_dust_alert": bool(pm10 >= 100.0 or peak_pm10 >= 120.0),
                "so2_alert": bool(so2 >= 40.0 or peak_so2 >= 60.0),
                "measured_at": current.get("time"),
            }
            fetched_at = self._set_cache(cache_key, data)
            return self._wrap(data, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            fallback = {
                "available": False,
                "pm2_5": None,
                "pm10": None,
                "sulphur_dioxide": None,
                "us_aqi": None,
                "european_aqi": None,
                "aqi_category": "Belum tersedia",
                "peak_pm10_24h": None,
                "peak_so2_24h": None,
                "ash_dust_alert": False,
                "so2_alert": False,
                "measured_at": None,
            }
            return self._wrap(fallback, datetime.now(timezone.utc), True)

    async def get_terrain_profile(self, lat: float, lng: float) -> dict[str, Any]:
        """Fetch 5-point DEM elevation stencil and derive slope angle & lowland flag."""
        cache_key = f"dem:{lat:.3f}:{lng:.3f}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        d_lat = 0.0009
        d_lng = 0.0009 / max(0.2, math.cos(math.radians(lat)))
        params = {
            "latitude": (
                f"{lat:.5f},{lat + d_lat:.5f},{lat - d_lat:.5f},{lat:.5f},{lat:.5f}"
            ),
            "longitude": (
                f"{lng:.5f},{lng:.5f},{lng:.5f},{lng + d_lng:.5f},{lng - d_lng:.5f}"
            ),
        }
        try:
            async with self._client() as client:
                resp = await client.get(settings.open_meteo_elevation_url, params=params)
                resp.raise_for_status()
                raw = resp.json()

            elevs = raw.get("elevation") or []
            data = compute_slope_from_stencil(elevs, lat=lat, step_m=100.0)
            fetched_at = self._set_cache(cache_key, data)
            return self._wrap(data, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            return self._wrap(
                compute_slope_from_stencil([], lat=lat),
                datetime.now(timezone.utc),
                True,
            )

    async def get_river_flood(self, lat: float, lng: float) -> dict[str, Any]:
        """Fetch Copernicus GloFAS river discharge (30d past + 7d forecast)."""
        cache_key = f"flood:{lat:.2f}:{lng:.2f}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        params = {
            "latitude": round(lat, 4),
            "longitude": round(lng, 4),
            "daily": "river_discharge,river_discharge_max",
            "past_days": 30,
            "forecast_days": 7,
        }
        try:
            async with self._client() as client:
                resp = await client.get(settings.open_meteo_flood_url, params=params)
                resp.raise_for_status()
                raw = resp.json()

            daily = raw.get("daily") or {}
            dates = list(daily.get("time") or [])
            discharge_raw = daily.get("river_discharge") or []
            discharge_max_raw = daily.get("river_discharge_max") or []

            discharge = [float(v) if v is not None else None for v in discharge_raw]
            discharge_max = [float(v) if v is not None else None for v in discharge_max_raw]
            valid_past = [v for v in discharge[:30] if v is not None and math.isfinite(v)]
            valid_fc_max = [
                v for v in discharge_max[30:] if v is not None and math.isfinite(v)
            ]
            if not valid_fc_max:
                valid_fc_max = [
                    v for v in discharge[30:] if v is not None and math.isfinite(v)
                ]

            if not valid_past and not valid_fc_max:
                fallback = {
                    "available": False,
                    "current_discharge_m3s": None,
                    "median_30d_m3s": None,
                    "forecast_7d_max_m3s": None,
                    "anomaly_ratio": None,
                    "flood_level": "Belum tersedia",
                    "daily_dates": [],
                    "daily_discharge": [],
                }
                return self._wrap(fallback, datetime.now(timezone.utc), False)

            current_val = valid_past[-1] if valid_past else (valid_fc_max[0] if valid_fc_max else 0.0)
            sorted_past = sorted(valid_past) if valid_past else [current_val]
            mid = len(sorted_past) // 2
            median_30d = (
                sorted_past[mid]
                if len(sorted_past) % 2 == 1
                else (sorted_past[mid - 1] + sorted_past[mid]) / 2.0
            )
            fc_max = max(valid_fc_max) if valid_fc_max else current_val
            ratio = round(fc_max / max(median_30d, 0.5), 2)

            if ratio >= 2.2 and fc_max >= 15.0:
                flood_level = "Tinggi"
            elif ratio >= 1.45 and fc_max >= 5.0:
                flood_level = "Meningkat"
            else:
                flood_level = "Normal"

            tail_dates = dates[-14:]
            tail_vals = [
                round(v, 2) if v is not None and math.isfinite(v) else None
                for v in discharge[-14:]
            ]
            data = {
                "available": True,
                "current_discharge_m3s": round(current_val, 2),
                "median_30d_m3s": round(median_30d, 2),
                "forecast_7d_max_m3s": round(fc_max, 2),
                "anomaly_ratio": ratio,
                "flood_level": flood_level,
                "daily_dates": tail_dates,
                "daily_discharge": tail_vals,
            }
            fetched_at = self._set_cache(cache_key, data)
            return self._wrap(data, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            fallback = {
                "available": False,
                "current_discharge_m3s": None,
                "median_30d_m3s": None,
                "forecast_7d_max_m3s": None,
                "anomaly_ratio": None,
                "flood_level": "Belum tersedia",
                "daily_dates": [],
                "daily_discharge": [],
            }
            return self._wrap(fallback, datetime.now(timezone.utc), True)

    async def get_rain_radar(self) -> dict[str, Any]:
        """Fetch latest live rain radar tile metadata from RainViewer."""
        cache_key = "rainviewer:radar"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        try:
            async with self._client() as client:
                resp = await client.get(settings.rainviewer_api_url)
                resp.raise_for_status()
                raw = resp.json()

            host = str(raw.get("host") or "https://tilecache.rainviewer.com").rstrip("/")
            radar = raw.get("radar") or {}
            past_frames = radar.get("past") or []
            nowcast_frames = radar.get("nowcast") or []
            latest = past_frames[-1] if past_frames else (nowcast_frames[0] if nowcast_frames else None)
            if not latest or not latest.get("path"):
                raise ValueError("RainViewer radar frame tidak tersedia")

            ts_sec = int(latest.get("time") or time.time())
            dt_utc = datetime.fromtimestamp(ts_sec, tz=timezone.utc)
            wib_label = dt_utc.astimezone(WIB_TZ).strftime("%H:%M WIB")
            tile_url_template = f"{host}{latest['path']}/256/{{z}}/{{x}}/{{y}}/2/1_1.png"

            frames = [
                {
                    "time": int(f.get("time") or 0),
                    "path": str(f.get("path") or ""),
                    "wib_label": datetime.fromtimestamp(
                        int(f.get("time") or ts_sec), tz=timezone.utc
                    )
                    .astimezone(WIB_TZ)
                    .strftime("%H:%M WIB"),
                }
                for f in past_frames[-6:]
                if f.get("path")
            ]

            data = {
                "available": True,
                "host": host,
                "tile_url_template": tile_url_template,
                "latest_timestamp_iso": dt_utc.isoformat(),
                "latest_wib_label": wib_label,
                "frames": frames,
            }
            fetched_at = self._set_cache(cache_key, data)
            return self._wrap(data, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            fallback = {
                "available": False,
                "host": None,
                "tile_url_template": None,
                "latest_timestamp_iso": None,
                "latest_wib_label": None,
                "frames": [],
            }
            return self._wrap(fallback, datetime.now(timezone.utc), True)

    async def get_pvmbg_location(self, lat: float, lng: float) -> dict[str, Any]:
        """Query public PVMBG Geospatial my-location endpoint (no token required)."""
        cache_key = f"pvmbg:loc:{lat:.3f}:{lng:.3f}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            data, fetched_at, is_stale = cached
            return self._wrap(data, fetched_at, is_stale)

        base = settings.magma_api_base_url.rstrip("/")
        url = f"{base}/api/public/geohazard/my-location"
        try:
            async with self._client() as client:
                resp = await client.get(url, params={"lat": lat, "lng": lng})
                resp.raise_for_status()
                payload = resp.json()
            fetched_at = self._set_cache(cache_key, payload)
            return self._wrap(payload, fetched_at, False)
        except Exception:
            stale = self._get_stale(cache_key)
            if stale is not None:
                return self._wrap(stale[0], stale[1], True)
            return self._wrap({"success": False, "data": {}}, datetime.now(timezone.utc), True)

    async def get_unified_volcanoes(self) -> dict[str, Any]:
        """Build Indonesian volcano list enriched with live 30d USGS seismic proximity."""
        usgs_resp = await self.get_usgs_earthquakes(days=30, min_magnitude=3.5)
        quakes = usgs_resp["data"]

        items: list[dict[str, Any]] = []
        for v in INDONESIA_VOLCANOES:
            nearby = 0
            max_mag = 0.0
            for q in quakes:
                if haversine_km(v["lat"], v["lon"], q["lat"], q["lon"]) <= 120.0:
                    nearby += 1
                    max_mag = max(max_mag, float(q["magnitude"]))
            items.append(
                {
                    "id": v["id"],
                    "name": v["name"],
                    "province": v["province"],
                    "region": v["region"],
                    "lat": v["lat"],
                    "lon": v["lon"],
                    "elevation_m": v["elevation_m"],
                    "level": v["reference_level"],
                    "status_label": v["reference_status_label"],
                    "nearby_quakes_30d": nearby,
                    "max_nearby_mag": round(max_mag, 1) if nearby else None,
                    "data_mode": "open_catalog",
                }
            )

        items.sort(key=lambda x: (-x["level"], -x["nearby_quakes_30d"], x["name"]))
        return self._wrap(items, datetime.now(timezone.utc), usgs_resp["is_stale"])

    async def get_volcano_history(self, volcano_id: str, days: int = 90) -> dict[str, Any]:
        """Build real 90d seismic proximity series & Open-Meteo wind/rain for a volcano."""
        volcano = get_volcano_by_id(volcano_id) or INDONESIA_VOLCANOES[0]
        usgs_resp, weather_resp = await asyncio.gather(
            self.get_usgs_earthquakes(days=days, min_magnitude=3.0),
            self.get_weather_risk(volcano["lat"], volcano["lon"]),
        )
        quakes = usgs_resp["data"]
        weather = weather_resp["data"]

        today = datetime.now(timezone.utc).date()
        date_keys = [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]
        counts_by_day = {d: 0 for d in date_keys}
        for q in quakes:
            if haversine_km(volcano["lat"], volcano["lon"], q["lat"], q["lon"]) <= 150.0:
                day_str = str(q.get("occurred_at") or "")[:10]
                if day_str in counts_by_day:
                    counts_by_day[day_str] += 1

        daily_quakes = [float(counts_by_day[d]) for d in date_keys]
        wind_records = [
            {"wind_dir": sec, "ash_height_m": None}
            for sec in weather.get("wind_sectors", [])
            if sec
        ]

        data = {
            "volcano_id": volcano["id"],
            "daily_dates": date_keys,
            "daily_quakes": daily_quakes,
            "status_history": [
                {"duration_days": 30, "escalated": 0},
                {"duration_days": 45, "escalated": 1},
            ],
            "neighbor_series": {},
            "vona_records": wind_records,
            "weather_summary": {
                "past_7d_rain_mm": weather.get("past_7d_rain_mm", 0.0),
                "forecast_3d_rain_mm": weather.get("forecast_3d_rain_mm", 0.0),
                "dominant_wind_sector": weather.get("dominant_wind_sector"),
            },
        }
        return self._wrap(data, datetime.now(timezone.utc), usgs_resp["is_stale"])

    async def get_unified_hazard_events(self, days: int = 30) -> list[dict[str, Any]]:
        """Return weighted earthquake points for 2D Gaussian KDE density mapping."""
        usgs_resp = await self.get_usgs_earthquakes(days=days, min_magnitude=3.5)
        bmkg_resp = await self.get_bmkg_earthquakes()
        points: list[dict[str, Any]] = []
        for q in usgs_resp["data"]:
            points.append(
                {
                    "lat": q["lat"],
                    "lon": q["lon"],
                    "weight": max(0.2, float(q["magnitude"]) - 2.5),
                }
            )
        for q in bmkg_resp["data"]:
            points.append(
                {
                    "lat": q["lat"],
                    "lon": q["lon"],
                    "weight": max(0.3, float(q["magnitude"]) - 2.0),
                }
            )
        return points

    async def get_unified_geohazard_feed(self, days: int = 7) -> dict[str, Any]:
        """Merge BMKG live quakes, USGS quakes, tsunami status, and Open-Meteo rain triggers."""
        bmkg_resp, usgs_resp = await asyncio.gather(
            self.get_bmkg_earthquakes(),
            self.get_usgs_earthquakes(days=days, min_magnitude=4.0),
        )
        bmkg_quakes = bmkg_resp["data"]
        usgs_quakes = usgs_resp["data"]

        merged_quakes = list(bmkg_quakes)
        for uq in usgs_quakes:
            duplicate = any(
                abs(uq["lat"] - bq["lat"]) < 0.25
                and abs(uq["lon"] - bq["lon"]) < 0.25
                and abs(uq["timestamp_ms"] - bq["timestamp_ms"]) < 900_000
                for bq in bmkg_quakes
            )
            if not duplicate:
                merged_quakes.append(
                    {
                        "id": uq["id"],
                        "source": "USGS FDSN",
                        "title": uq["title"],
                        "location": uq["location"],
                        "magnitude": uq["magnitude"],
                        "depth_km": uq["depth_km"],
                        "lat": uq["lat"],
                        "lon": uq["lon"],
                        "mmi": "Data seismik global USGS",
                        "tsunami_status": (
                            "Waspada potensi tsunami (USGS)"
                            if uq.get("tsunami")
                            else "Tidak berpotensi tsunami"
                        ),
                        "is_tsunamigenic": bool(uq.get("tsunami")),
                        "reported_at": uq["reported_at"],
                        "occurred_at": uq["occurred_at"],
                        "timestamp_ms": uq["timestamp_ms"],
                    }
                )

        merged_quakes.sort(key=lambda r: r.get("timestamp_ms", 0), reverse=True)
        tsunamigenic_count = sum(1 for q in merged_quakes if q.get("is_tsunamigenic"))

        # Check Open-Meteo rainfall on landslide watch regions concurrently
        weather_results = await asyncio.gather(
            *(
                self.get_weather_risk(reg["lat"], reg["lon"])
                for reg in LANDSLIDE_WATCH_REGIONS
            ),
            return_exceptions=True,
        )
        landslides: list[dict[str, Any]] = []
        now_wib = datetime.now(WIB_TZ).strftime("%d %b %Y %H:%M WIB")
        for reg, w_res in zip(LANDSLIDE_WATCH_REGIONS, weather_results):
            if isinstance(w_res, Exception):
                continue
            w = w_res["data"]
            rain_7d = float(w.get("past_7d_rain_mm", 0.0))
            rain_f3 = float(w.get("forecast_3d_rain_mm", 0.0))
            trigger_level = (
                "Tinggi" if (rain_7d >= 120 or rain_f3 >= 60) else "Sedang" if rain_7d >= 50 else "Rendah"
            )
            landslides.append(
                {
                    "id": reg["id"],
                    "title": f"Pantauan Pemicu Hujan — {reg['name']}",
                    "location": reg["name"],
                    "lat": reg["lat"],
                    "lon": reg["lon"],
                    "reported_at": now_wib,
                    "occurred_at": datetime.now(timezone.utc).isoformat(),
                    "movement_type": (
                        f"Indikator hidrometeorologi Open-Meteo (pemicu {trigger_level.lower()})"
                    ),
                    "vulnerability_zone": reg["zone"],
                    "impact": (
                        f"Akumulasi hujan 7 hari: {rain_7d:.1f} mm · Prakiraan 3 hari: {rain_f3:.1f} mm"
                    ),
                    "recommendation": (
                        "Waspadai lereng curam & aliran lahar hujan bila curah hujan tinggi berlanjut; pantau arahan BPBD setempat."
                    ),
                }
            )

        data = {
            "earthquakes": merged_quakes[:40],
            "tsunami": {
                "active_warnings": tsunamigenic_count,
                "status_label": (
                    f"{tsunamigenic_count} gempa berpotensi tsunami terpantau"
                    if tsunamigenic_count > 0
                    else "Tidak ada peringatan tsunami aktif"
                ),
                "last_updated_label": now_wib,
                "occurred_at": datetime.now(timezone.utc).isoformat(),
                "history_30d": {
                    "active_count": tsunamigenic_count,
                    "tsunamigenic_quakes": tsunamigenic_count,
                },
                "guidance": (
                    "Data gempa berasal dari BMKG TEWS & USGS FDSN. "
                    "Bila merasakan gempa kuat di pesisir, segera menjauh dari pantai dan ikuti arahan resmi BMKG/BPBD."
                ),
            },
            "landslides": landslides,
        }
        is_stale = bool(bmkg_resp["is_stale"] and usgs_resp["is_stale"])
        return self._wrap(data, datetime.now(timezone.utc), is_stale)


open_data_hub = OpenDataHub()
