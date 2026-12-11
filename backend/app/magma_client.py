"""Backend-only client for MAGMA Indonesia Open API v2 with token reuse and caching.

Owner: Orang 1 (Backend & API Proxy).
"""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import time
from typing import Any

import httpx

from .config import settings

MIN_LOGIN_INTERVAL_SECONDS = 3600  # Maksimal 1 permintaan login per jam
MIN_POLL_INTERVAL_SECONDS = 3      # Larangan polling di bawah 3 detik
TOKEN_CACHE_PATH = Path(__file__).resolve().parent.parent / "data" / "token_cache.json"

LEVEL_LABELS: dict[int, str] = {
    1: "Level I (Normal)",
    2: "Level II (Waspada)",
    3: "Level III (Siaga)",
    4: "Level IV (Awas)",
}

WMS_STATIC_LAYERS: list[dict[str, str]] = [
    {
        "layer": "pmbgi:KRB_GA_2023_KSP",
        "title": "KRB Gunungapi",
        "category": "Gunung Api",
        "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
    },
    {
        "layer": "pmbgi:ga_rek",
        "title": "Peta Zona Rekomendasi Gunungapi",
        "category": "Gunung Api",
        "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
    },
    {
        "layer": "pmbgi:zkgt_indonesia",
        "title": "Zona Kerentanan Gerakan Tanah Indonesia (ZKGT)",
        "category": "Gerakan Tanah",
        "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
    },
    {
        "layer": "pmbgi:krb_gempa_bumi_indonesia",
        "title": "KRB Gempa Bumi Indonesia",
        "category": "Gempa Bumi",
        "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
    },
    {
        "layer": "pmbgi:krb_tsunami_indonesia",
        "title": "KRB Tsunami Indonesia",
        "category": "Tsunami",
        "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
    },
    {
        "layer": "pmbgi:peta_potensi_tsunami_indonesia",
        "title": "Peta Potensi Tsunami Indonesia",
        "category": "Tsunami",
        "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
    },
]
_WMS_STATIC_IDS: set[str] = {item["layer"] for item in WMS_STATIC_LAYERS}
_WMS_PRAKIRAAN_RE = re.compile(r"^pmbgi:prakiraan_(20\d{2})_([1-9]|1[0-2])$")
_MAX_WMS_TILE_CACHE = 256


def build_prakiraan_layer(year: int, month: int) -> str:
    """Build official monthly forecast layer name without leading zero on month."""
    if not (2000 <= year <= 2100):
        raise ValueError("Tahun prakiraan harus berada di rentang 2000-2100.")
    if not (1 <= month <= 12):
        raise ValueError("Bulan prakiraan harus berada di rentang 1-12.")
    return f"pmbgi:prakiraan_{year}_{month}"


def is_allowed_wms_layer(layer: str) -> bool:
    """Allow only official PVMBG pmbgi:* hazard/potential WMS layers."""
    if layer in _WMS_STATIC_IDS:
        return True
    return bool(_WMS_PRAKIRAAN_RE.match(layer))


def get_wms_catalog(now: datetime | None = None) -> list[dict[str, str]]:
    """Return official PVMBG pmbgi:* WMS layers including current month's prakiraan."""
    ref = now or datetime.now(timezone.utc)
    prakiraan_layer = build_prakiraan_layer(ref.year, ref.month)
    return [
        *WMS_STATIC_LAYERS,
        {
            "layer": prakiraan_layer,
            "title": f"Prakiraan Gerakan Tanah ({ref.year}-{ref.month})",
            "category": "Prakiraan Bulanan",
            "policy": "Data resmi PVMBG (ditampilkan apa adanya, tidak diprediksi ulang).",
        },
    ]

_QUAKE_COUNT_RE = re.compile(r"(\d+)\s*kali\s+gempa", re.IGNORECASE)
_EARTHQUAKE_COORD_RE = re.compile(
    r"(\d+(?:[.,]\d+)?)\s*(LS|LU)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*(BT|BB)",
    re.IGNORECASE,
)
_WIND_DIR_MAP: list[tuple[str, str]] = [
    ("northeast", "NE"),
    ("northwest", "NW"),
    ("southeast", "SE"),
    ("southwest", "SW"),
    ("north", "N"),
    ("east", "E"),
    ("south", "S"),
    ("west", "W"),
    ("timur laut", "NE"),
    ("tenggara", "SE"),
    ("barat daya", "SW"),
    ("barat laut", "NW"),
    ("utara", "N"),
    ("timur", "E"),
    ("selatan", "S"),
    ("barat", "W"),
]


def parse_var_quake_count(deskripsi_list: list[str] | None) -> int:
    """Sum daily volcanic earthquake counts from VAR gempa.deskripsi lines."""
    if not deskripsi_list:
        return 0
    total = 0
    for line in deskripsi_list:
        match = _QUAKE_COUNT_RE.search(str(line))
        if match:
            total += int(match.group(1))
    return total


def parse_wind_direction(vch_other: str | None) -> str | None:
    """Extract target 8-sector compass direction from VONA ash-cloud text."""
    if not vch_other:
        return None
    text = vch_other.lower()
    # Prefer the destination after "to " when present (e.g. "from north to northwest").
    if " to " in text:
        text = text.split(" to ", 1)[1]
    elif " ke " in text:
        text = text.split(" ke ", 1)[1]

    for keyword, sector in _WIND_DIR_MAP:
        if re.search(rf"\b{re.escape(keyword)}\b", text):
            return sector
    return None


def parse_earthquake_coords(deskripsi: str | None) -> tuple[float, float] | None:
    """Parse Indonesian coordinate text like '4,4 LS - 132,49 BT' into (lat, lon)."""
    if not deskripsi:
        return None
    match = _EARTHQUAKE_COORD_RE.search(deskripsi)
    if not match:
        return None
    lat_val = float(match.group(1).replace(",", "."))
    lat_hem = match.group(2).upper()
    lon_val = float(match.group(3).replace(",", "."))
    lon_hem = match.group(4).upper()
    lat = -lat_val if lat_hem == "LS" else lat_val
    lon = -lon_val if lon_hem == "BB" else lon_val
    return (lat, lon)


@dataclass
class CacheEntry:
    """Cached payload paired with UTC fetch timestamp."""

    data: Any
    fetched_at: datetime
    monotonic_ts: float


class MagmaClient:
    """Manages backend-only authentication, rate-limit guards, and caching."""

    def __init__(self) -> None:
        self._bearer_token: str | None = None
        self._token_expired_at: datetime | None = None
        self._last_login_epoch: float = 0.0
        self._last_request_ts: float = 0.0
        self._cache: dict[str, CacheEntry] = {}
        self._tile_cache: OrderedDict[tuple[Any, ...], bytes] = OrderedDict()
        self._load_token_cache()

    def _load_token_cache(self) -> None:
        if not TOKEN_CACHE_PATH.exists():
            return
        try:
            raw = json.loads(TOKEN_CACHE_PATH.read_text(encoding="utf-8"))
            self._bearer_token = raw.get("token")
            self._last_login_epoch = float(raw.get("acquired_at_epoch", 0.0))
            exp_str = raw.get("expired_at")
            if exp_str:
                self._token_expired_at = _parse_magma_datetime(exp_str)
        except (OSError, ValueError, TypeError):
            self._bearer_token = None

    def _save_token_cache(self, token: str, expired_at: str | None) -> None:
        try:
            TOKEN_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "token": token,
                "expired_at": expired_at,
                "acquired_at_epoch": self._last_login_epoch,
            }
            TOKEN_CACHE_PATH.write_text(json.dumps(payload), encoding="utf-8")
        except OSError:
            pass

    def _is_token_valid(self) -> bool:
        if not self._bearer_token:
            return False
        if self._token_expired_at is None:
            return True
        return datetime.now(timezone.utc) < self._token_expired_at

    def _is_cache_valid(self, entry: CacheEntry) -> bool:
        return (time.monotonic() - entry.monotonic_ts) < settings.magma_cache_ttl_seconds

    def is_entry_stale(self, entry: CacheEntry) -> bool:
        """Return True if cached data exceeded the freshness threshold."""
        return (time.monotonic() - entry.monotonic_ts) > settings.magma_stale_max_seconds

    def _can_refresh_token(self) -> bool:
        return (time.time() - self._last_login_epoch) >= MIN_LOGIN_INTERVAL_SECONDS

    def _respect_poll_interval(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if self._last_request_ts > 0 and elapsed < MIN_POLL_INTERVAL_SECONDS:
            time.sleep(MIN_POLL_INTERVAL_SECONDS - elapsed)
        self._last_request_ts = time.monotonic()

    async def ensure_token(self) -> str:
        """Reuse cached bearer token or authenticate at most once per hour."""
        if self._is_token_valid():
            return str(self._bearer_token)

        if not self._can_refresh_token():
            raise RuntimeError(
                "Batas autentikasi MAGMA tercapai (maksimal 1x/jam)."
            )

        if not settings.magma_app_id or not settings.magma_secret_key:
            raise RuntimeError(
                "MAGMA_APP_ID dan MAGMA_SECRET_KEY belum dikonfigurasi di .env."
            )

        async with httpx.AsyncClient(
            base_url=settings.magma_api_base_url,
            timeout=20.0,
        ) as client:
            response = await client.post(
                "/api/login/stakeholder",
                params={
                    "app_id": settings.magma_app_id,
                    "secret_key": settings.magma_secret_key,
                },
            )
            response.raise_for_status()
            payload = response.json()

        token = payload.get("token") or payload.get("access_token")
        if not token:
            raise RuntimeError("Respons login MAGMA tidak memuat token.")

        expired_at = payload.get("expired_at")
        self._bearer_token = token
        self._token_expired_at = _parse_magma_datetime(expired_at) if expired_at else None
        self._last_login_epoch = time.time()
        self._save_token_cache(token, expired_at)
        return token

    async def _get_v2(self, path: str, params: dict[str, Any] | None = None) -> Any:
        self._respect_poll_interval()
        token = await self.ensure_token()
        async with httpx.AsyncClient(
            base_url=settings.magma_api_base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(
                path,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
            )
            response.raise_for_status()
            return response.json()

    async def _get_public(self, path: str, params: dict[str, Any] | None = None) -> Any:
        self._respect_poll_interval()
        async with httpx.AsyncClient(
            base_url=settings.magma_api_base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(path, params=params)
            response.raise_for_status()
            return response.json()

    def _wrap_response(self, data: Any, fetched_at: datetime, is_stale: bool) -> dict[str, Any]:
        return {
            "source": settings.official_source,
            "updated_at": fetched_at.isoformat(),
            "is_stale": is_stale,
            "disclaimer": settings.official_disclaimer,
            "data": data,
        }

    async def get_volcanoes(self) -> dict[str, Any]:
        """Fetch official volcano list & status from /api/v2/volcano/list."""
        cache_key = "volcanoes"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_volcanoes()
        else:
            raw_list = await self._get_v2("/api/v2/volcano/list")
            items = raw_list if isinstance(raw_list, list) else raw_list.get("data", [])
            data = [_normalize_volcano(item) for item in items]

        now = datetime.now(timezone.utc)
        self._cache[cache_key] = CacheEntry(
            data=data, fetched_at=now, monotonic_ts=time.monotonic()
        )
        return self._wrap_response(data, now, False)

    async def get_volcano_history(
        self, volcano_code: str, days: int = 90
    ) -> dict[str, Any]:
        """Fetch VAR & VONA history from MAGMA v2 and extract analytics inputs."""
        code = volcano_code.upper()
        cache_key = f"history:{code}:{days}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_volcano_history(code)
        else:
            end_date = datetime.now(timezone.utc).date()
            start_date = end_date - timedelta(days=days)
            date_params = {
                "code": code,
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
            }
            var_payload = await self._get_v2("/api/v2/volcano/var/filter", date_params)
            vona_payload = await self._get_v2("/api/v2/volcano/vona/filter", date_params)
            data = _build_history_from_v2(
                code,
                var_payload.get("data", []) if isinstance(var_payload, dict) else [],
                vona_payload.get("data", []) if isinstance(vona_payload, dict) else [],
            )

        now = datetime.now(timezone.utc)
        self._cache[cache_key] = CacheEntry(
            data=data, fetched_at=now, monotonic_ts=time.monotonic()
        )
        return self._wrap_response(data, now, False)

    async def get_hazard_events(self, days: int = 30) -> dict[str, Any]:
        """Fetch ground-movement & earthquake events for spatial density mapping."""
        cache_key = f"hazards:{days}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_hazards()
        else:
            end_date = datetime.now(timezone.utc).date()
            start_date = end_date - timedelta(days=days)
            params = {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "page": 1,
            }
            gm_payload = await self._get_v2("/api/v2/ground-movement/filter", params)
            eq_payload = await self._get_v2("/api/v2/earthquake-tsunami/filter", params)
            data = _build_hazards_from_v2(
                gm_payload.get("data", []) if isinstance(gm_payload, dict) else [],
                eq_payload.get("data", []) if isinstance(eq_payload, dict) else [],
            )

        now = datetime.now(timezone.utc)
        self._cache[cache_key] = CacheEntry(
            data=data, fetched_at=now, monotonic_ts=time.monotonic()
        )
        return self._wrap_response(data, now, False)

    async def get_location_awareness(self, lat: float, lng: float) -> dict[str, Any]:
        """Query public Geospatial API for geohazard awareness at a coordinate."""
        cache_key = f"loc:{lat:.4f}:{lng:.4f}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = {
                "lat": lat,
                "lng": lng,
                "nearest_volcano": "Merapi",
                "note": "Mock geohazard location awareness response.",
            }
        else:
            data = await self._get_public(
                "/api/public/geohazard/my-location",
                params={"lat": lat, "lng": lng},
            )

        now = datetime.now(timezone.utc)
        self._cache[cache_key] = CacheEntry(
            data=data, fetched_at=now, monotonic_ts=time.monotonic()
        )
        return self._wrap_response(data, now, False)

    async def get_wms_tile(self, params: dict[str, Any]) -> bytes:
        """Fetch and cache public GeoServer WMS PNG tile from MAGMA Geospatial API."""
        cache_key = (
            params["layers"],
            params["bbox"],
            params["width"],
            params["height"],
            params["srs"],
            params["version"],
            params.get("styles", ""),
        )
        cached = self._tile_cache.get(cache_key)
        if cached is not None:
            self._tile_cache.move_to_end(cache_key)
            return cached

        wms_params = {
            "service": "WMS",
            "request": "GetMap",
            "layers": params["layers"],
            "styles": params.get("styles", ""),
            "format": "image/png",
            "transparent": "true",
            "version": params["version"],
            "tiled": "true",
            "width": params["width"],
            "height": params["height"],
            "srs": params["srs"],
            "bbox": params["bbox"],
        }
        async with httpx.AsyncClient(
            base_url=settings.magma_api_base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(
                "/api/public/geohazard/map-layer/wms",
                params=wms_params,
            )
            response.raise_for_status()
            tile_bytes = response.content

        self._tile_cache[cache_key] = tile_bytes
        if len(self._tile_cache) > _MAX_WMS_TILE_CACHE:
            self._tile_cache.popitem(last=False)
        return tile_bytes


def _parse_magma_datetime(value: str) -> datetime | None:
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d"):
        try:
            return datetime.strptime(value.strip(), fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def _normalize_volcano(item: dict[str, Any]) -> dict[str, Any]:
    level = int(item.get("ga_status", 1))
    since = item.get("since") or {}
    return {
        "id": str(item.get("ga_code", "")).upper(),
        "name": item.get("ga_nama_gapi", ""),
        "level": level,
        "status_label": LEVEL_LABELS.get(level, f"Level {level}"),
        "lat": item.get("ga_lat_gapi"),
        "lon": item.get("ga_lon_gapi"),
        "reported_at": since.get("date") if isinstance(since, dict) else None,
        "has_vona": bool(item.get("has_vona", False)),
    }


def _build_history_from_v2(
    code: str, var_rows: list[dict[str, Any]], vona_rows: list[dict[str, Any]]
) -> dict[str, Any]:
    daily_quakes: list[int] = []
    status_runs: list[dict[str, Any]] = []

    for row in var_rows:
        laporan = row.get("laporan_terakhir") or {}
        gempa = laporan.get("gempa") or {}
        daily_quakes.append(parse_var_quake_count(gempa.get("deskripsi")))

        level = (row.get("gunung_api") or {}).get("status")
        if level is not None:
            if status_runs and status_runs[-1]["level"] == level:
                status_runs[-1]["duration_days"] += 1
            else:
                if status_runs:
                    status_runs[-1]["observed"] = True
                status_runs.append(
                    {"level": int(level), "duration_days": 1, "observed": False}
                )

    vona_records = [
        {
            "ash_height_m": row.get("vch_asl"),
            "wind_dir": parse_wind_direction(row.get("vch_other")),
            "issued_utc": row.get("issued_utc"),
        }
        for row in vona_rows
    ]

    return {
        "volcano_id": code,
        "daily_quakes": daily_quakes,
        "status_history": status_runs,
        "vona_records": vona_records,
        "neighbor_series": {},
    }


def _build_hazards_from_v2(
    gm_rows: list[dict[str, Any]], eq_rows: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for row in gm_rows:
        lat = row.get("latitude")
        lon = row.get("longitude")
        if lat is not None and lon is not None:
            events.append(
                {
                    "type": "gerakan_tanah",
                    "lat": float(lat),
                    "lon": float(lon),
                    "weight": 1.0,
                }
            )
    for row in eq_rows:
        coords = parse_earthquake_coords(row.get("deskripsi"))
        if coords:
            events.append(
                {
                    "type": "gempa_bumi",
                    "lat": coords[0],
                    "lon": coords[1],
                    "weight": 1.0,
                }
            )
    return events


def _mock_volcanoes() -> list[dict[str, Any]]:
    return [
        {
            "id": "MER",
            "name": "Merapi",
            "level": 3,
            "status_label": "Level III (Siaga)",
            "lat": -7.5407,
            "lon": 110.4457,
            "reported_at": "2026-12-11",
            "has_vona": False,
        },
        {
            "id": "SMR",
            "name": "Semeru",
            "level": 2,
            "status_label": "Level II (Waspada)",
            "lat": -8.1077,
            "lon": 112.9224,
            "reported_at": "2026-12-11",
            "has_vona": True,
        },
        {
            "id": "KRA",
            "name": "Anak Krakatau",
            "level": 3,
            "status_label": "Level III (Siaga)",
            "lat": -6.102,
            "lon": 105.423,
            "reported_at": "2026-12-11",
            "has_vona": True,
        },
    ]


def _mock_volcano_history(volcano_id: str) -> dict[str, Any]:
    return {
        "volcano_id": volcano_id,
        "daily_quakes": [
            12, 14, 11, 15, 13, 16, 18, 14, 12, 17,
            19, 15, 14, 21, 22, 18, 20, 25, 29, 34,
        ],
        "status_history": [
            {"level": 2, "duration_days": 45, "observed": True},
            {"level": 3, "duration_days": 28, "observed": False},
        ],
        "vona_records": [
            {"ash_height_m": 1200, "wind_dir": "NW", "interval_hours": 14},
            {"ash_height_m": 1500, "wind_dir": "W", "interval_hours": 18},
            {"ash_height_m": 900, "wind_dir": "NW", "interval_hours": 9},
            {"ash_height_m": 1800, "wind_dir": "SW", "interval_hours": 22},
        ],
        "neighbor_series": {
            "MER": [12, 14, 15, 18, 22, 29, 34],
            "KLD": [4, 5, 4, 6, 5, 7, 8],
            "SMR": [20, 19, 22, 24, 21, 25, 27],
        },
    }


def _mock_hazards() -> list[dict[str, Any]]:
    return [
        {"type": "gempa_bumi", "lat": -7.82, "lon": 110.35, "weight": 1.0},
        {"type": "gempa_bumi", "lat": -7.85, "lon": 110.39, "weight": 0.8},
        {"type": "gerakan_tanah", "lat": -7.31, "lon": 109.91, "weight": 0.9},
        {"type": "gerakan_tanah", "lat": -7.34, "lon": 109.94, "weight": 1.0},
    ]


magma_client = MagmaClient()
