"""Backend-only client for MAGMA Indonesia Open API v2 with token reuse and caching.

Owner: Orang 1 (Backend & API Proxy).
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import json
import math
import os
from pathlib import Path
import re
import time
from typing import Any

import httpx

from .config import settings

MIN_LOGIN_INTERVAL_SECONDS = 3600  # Maksimal 1 permintaan login per jam
MIN_POLL_INTERVAL_SECONDS = 3      # Larangan polling di bawah 3 detik
_DATA_DIR = (
    Path("/tmp/swarabumi_data")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent.parent / "data"
)
TOKEN_CACHE_PATH = _DATA_DIR / "token_cache.json"
API_CACHE_PATH = _DATA_DIR / "api_cache.json"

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
_MAX_WMS_TILE_CACHE = 256


def is_allowed_wms_layer(layer: str) -> bool:
    """Allow only official PVMBG pmbgi:* volcano, earthquake, and tsunami WMS layers."""
    return layer in _WMS_STATIC_IDS


def get_wms_catalog() -> list[dict[str, str]]:
    """Return official PVMBG pmbgi:* WMS layers for volcano, earthquake, and tsunami."""
    return list(WMS_STATIC_LAYERS)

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


def _parse_retry_after_seconds(value: str | None) -> float | None:
    """Parse HTTP Retry-After header (seconds or RFC 7231 HTTP-date) into delay seconds."""
    if not value:
        return None
    text = value.strip()
    if not text:
        return None
    try:
        seconds = float(text)
        return max(0.0, seconds) if math.isfinite(seconds) else None
    except ValueError:
        pass
    try:
        dt = parsedate_to_datetime(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delay = (dt - datetime.now(timezone.utc)).total_seconds()
        return max(0.0, delay)
    except (TypeError, ValueError, OverflowError):
        return None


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
        self._next_login_allowed_epoch: float = 0.0
        self._login_lock: asyncio.Lock | None = None
        self._login_lock_loop: asyncio.AbstractEventLoop | None = None
        self._last_request_ts: float = 0.0
        self._cache: dict[str, CacheEntry] = {}
        self._tile_cache: OrderedDict[tuple[Any, ...], CacheEntry] = OrderedDict()
        self._load_token_cache()
        self._load_api_cache()

    def _get_login_lock(self) -> asyncio.Lock:
        loop = asyncio.get_running_loop()
        if self._login_lock is None or self._login_lock_loop is not loop:
            self._login_lock = asyncio.Lock()
            self._login_lock_loop = loop
        return self._login_lock

    def _load_token_cache(self) -> None:
        if not TOKEN_CACHE_PATH.exists():
            return
        try:
            raw = json.loads(TOKEN_CACHE_PATH.read_text(encoding="utf-8"))
            self._bearer_token = raw.get("token")
            self._last_login_epoch = float(raw.get("acquired_at_epoch", 0.0))
            raw_next = raw.get("next_login_allowed_epoch")
            if raw_next is not None:
                self._next_login_allowed_epoch = float(raw_next)
            elif self._last_login_epoch > 0:
                self._next_login_allowed_epoch = (
                    self._last_login_epoch + MIN_LOGIN_INTERVAL_SECONDS
                )
            exp_str = raw.get("expired_at")
            if exp_str:
                self._token_expired_at = _parse_magma_datetime(exp_str)
        except (OSError, ValueError, TypeError):
            self._bearer_token = None

    def _save_token_cache(
        self, token: str | None, expired_at: str | None
    ) -> None:
        try:
            TOKEN_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "token": token,
                "expired_at": expired_at,
                "acquired_at_epoch": self._last_login_epoch,
                "next_login_allowed_epoch": self._next_login_allowed_epoch,
            }
            TOKEN_CACHE_PATH.write_text(json.dumps(payload), encoding="utf-8")
        except OSError:
            pass

    def _load_api_cache(self) -> None:
        if settings.use_mock_data or not API_CACHE_PATH.exists():
            return
        try:
            raw = json.loads(API_CACHE_PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError, TypeError):
            return
        if not isinstance(raw, dict):
            return
        now_utc = datetime.now(timezone.utc)
        now_mono = time.monotonic()
        ttl = max(0, settings.magma_cache_ttl_seconds)
        for cache_key, item in raw.items():
            if not isinstance(item, dict) or "fetched_at" not in item:
                continue
            try:
                fetched_at = datetime.fromisoformat(str(item["fetched_at"]))
                if fetched_at.tzinfo is None:
                    fetched_at = fetched_at.replace(tzinfo=timezone.utc)
            except ValueError:
                continue
            age_seconds = max(0.0, (now_utc - fetched_at).total_seconds())
            if age_seconds < ttl:
                self._cache[cache_key] = CacheEntry(
                    data=item.get("data"),
                    fetched_at=fetched_at,
                    monotonic_ts=now_mono - age_seconds,
                )

    def _save_api_cache(self) -> None:
        if settings.use_mock_data:
            return
        try:
            API_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            payload: dict[str, Any] = {}
            for key, entry in self._cache.items():
                if self._is_cache_valid(entry):
                    payload[key] = {
                        "fetched_at": entry.fetched_at.isoformat(),
                        "data": entry.data,
                    }
            API_CACHE_PATH.write_text(json.dumps(payload), encoding="utf-8")
        except (OSError, TypeError, ValueError):
            pass

    def _store_cache(self, cache_key: str, data: Any) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        self._cache[cache_key] = CacheEntry(
            data=data, fetched_at=now, monotonic_ts=time.monotonic()
        )
        self._save_api_cache()
        return self._wrap_response(data, now, False)

    def _is_token_valid(self) -> bool:
        if not self._bearer_token:
            return False
        if self._token_expired_at is None:
            return True
        if self._last_login_epoch > 0:
            acquired_dt = datetime.fromtimestamp(
                self._last_login_epoch, tz=timezone.utc
            )
            if self._token_expired_at <= acquired_dt:
                return True
        return datetime.now(timezone.utc) < self._token_expired_at

    def _is_cache_valid(self, entry: CacheEntry) -> bool:
        return (time.monotonic() - entry.monotonic_ts) < settings.magma_cache_ttl_seconds

    def is_entry_stale(self, entry: CacheEntry) -> bool:
        """Return True if cached data exceeded the freshness threshold."""
        return (time.monotonic() - entry.monotonic_ts) > settings.magma_stale_max_seconds

    def _effective_next_login_epoch(self) -> float:
        base_next = (
            (self._last_login_epoch + MIN_LOGIN_INTERVAL_SECONDS)
            if self._last_login_epoch > 0
            else 0.0
        )
        return max(self._next_login_allowed_epoch, base_next)

    def _can_refresh_token(self) -> bool:
        return time.time() >= self._effective_next_login_epoch()

    def _seconds_until_next_login(self) -> int:
        return max(1, math.ceil(self._effective_next_login_epoch() - time.time()))

    def _respect_poll_interval(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if self._last_request_ts > 0 and elapsed < MIN_POLL_INTERVAL_SECONDS:
            time.sleep(MIN_POLL_INTERVAL_SECONDS - elapsed)
        self._last_request_ts = time.monotonic()

    async def ensure_token(self) -> str:
        """Reuse cached bearer token or authenticate at most once per hour."""
        if self._is_token_valid():
            return str(self._bearer_token)

        async with self._get_login_lock():
            if self._is_token_valid():
                return str(self._bearer_token)

            if not self._can_refresh_token():
                wait_seconds = self._seconds_until_next_login()
                raise RuntimeError(
                    f"Batas autentikasi MAGMA tercapai. Coba login kembali dalam {wait_seconds} detik."
                )

            app_id = settings.magma_app_id.strip()
            secret_key = settings.magma_secret_key.strip()
            if not app_id or not secret_key:
                raise RuntimeError(
                    "MAGMA_APP_ID dan MAGMA_SECRET_KEY belum dikonfigurasi di .env."
                )

            attempt_epoch = time.time()
            self._last_login_epoch = attempt_epoch
            self._next_login_allowed_epoch = max(
                self._next_login_allowed_epoch,
                attempt_epoch + MIN_LOGIN_INTERVAL_SECONDS,
            )
            expired_iso = (
                self._token_expired_at.isoformat()
                if self._token_expired_at is not None
                else None
            )
            self._save_token_cache(self._bearer_token, expired_iso)

            base_url = settings.magma_api_base_url.rstrip("/") + "/"
            async with httpx.AsyncClient(
                base_url=base_url,
                timeout=20.0,
            ) as client:
                response = await client.post(
                    "api/login/stakeholder",
                    params={
                        "app_id": app_id,
                        "secret_key": secret_key,
                    },
                )

            retry_after = _parse_retry_after_seconds(
                response.headers.get("Retry-After")
            )
            if retry_after is not None:
                self._next_login_allowed_epoch = max(
                    self._next_login_allowed_epoch,
                    time.time() + retry_after,
                )

            if response.status_code == 429:
                self._save_token_cache(self._bearer_token, expired_iso)
                wait_seconds = self._seconds_until_next_login()
                raise RuntimeError(
                    f"Batas autentikasi MAGMA tercapai (HTTP 429). Coba login kembali dalam {wait_seconds} detik."
                )

            content_type = (response.headers.get("Content-Type") or "").lower()
            body_text = getattr(response, "text", "") or ""
            if "request rejected" in body_text.lower() or (
                content_type and "json" not in content_type and "<html" in body_text.lower()
            ):
                self._save_token_cache(self._bearer_token, expired_iso)
                raise RuntimeError(
                    "Permintaan login ditolak WAF MAGMA (Request Rejected). Cek IP server, rate limit 1x/jam, atau kredensial."
                )

            if response.status_code >= 400:
                self._save_token_cache(self._bearer_token, expired_iso)
                response.raise_for_status()

            payload = response.json()
            token = payload.get("token") or payload.get("access_token")
            if not token:
                raise RuntimeError("Respons login MAGMA tidak memuat token.")

            expired_at = payload.get("expired_at")
            self._bearer_token = token
            self._token_expired_at = (
                _parse_magma_datetime(expired_at) if expired_at else None
            )
            self._save_token_cache(token, expired_at)
            return token

    async def _get_v2(self, path: str, params: dict[str, Any] | None = None) -> Any:
        self._respect_poll_interval()
        token = await self.ensure_token()
        base_url = settings.magma_api_base_url.rstrip("/") + "/"
        async with httpx.AsyncClient(
            base_url=base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(
                path.lstrip("/"),
                params=params,
                headers={"Authorization": f"Bearer {token}"},
            )
            if response.status_code == 401:
                self._bearer_token = None
                self._token_expired_at = None
                self._save_token_cache(None, None)
            response.raise_for_status()
            return response.json()

    async def _get_public(self, path: str, params: dict[str, Any] | None = None) -> Any:
        self._respect_poll_interval()
        base_url = settings.magma_api_base_url.rstrip("/") + "/"
        async with httpx.AsyncClient(
            base_url=base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(path.lstrip("/"), params=params)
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

        return self._store_cache(cache_key, data)

    async def get_geohazard_feed(self, days: int = 7) -> dict[str, Any]:
        """Fetch multi-hazard feed: earthquakes, tsunami status, and landslides."""
        cache_key = f"geohazard_feed:{days}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_geohazard_feed()
        else:
            end_date = datetime.now(timezone.utc).date()
            start_date = end_date - timedelta(days=days)
            params = {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "page": 1,
            }
            eq_payload = await self._get_v2("/api/v2/earthquake-tsunami/filter", params)
            eq_rows = eq_payload.get("data", []) if isinstance(eq_payload, dict) else []
            data = _build_geohazard_feed_from_v2(eq_rows)

        return self._store_cache(cache_key, data)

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
            end_date = datetime.now(timezone.utc).date() - timedelta(days=1)
            effective_days = min(days, 14)
            start_date = end_date - timedelta(days=effective_days)
            date_params = {
                "code": code,
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
            }
            var_payload = await self._get_v2("/api/v2/volcano/var/filter", date_params)
            try:
                vona_payload = await self._get_v2("/api/v2/volcano/vona/filter", date_params)
            except httpx.HTTPError:
                vona_payload = {}
            data = _build_history_from_v2(
                code,
                var_payload.get("data", []) if isinstance(var_payload, dict) else [],
                vona_payload.get("data", []) if isinstance(vona_payload, dict) else [],
            )

        return self._store_cache(cache_key, data)

    async def get_geohazard_feed(self, days: int = 7) -> dict[str, Any]:
        """Fetch multi-hazard feed: earthquakes, tsunami status, and landslides."""
        cache_key = f"geohazard_feed:{days}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_geohazard_feed()
        else:
            end_date = datetime.now(timezone.utc).date()
            start_date = end_date - timedelta(days=days)
            params = {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "page": 1,
            }
            eq_payload = await self._get_v2("/api/v2/earthquake-tsunami/filter", params)
            eq_rows = eq_payload.get("data", []) if isinstance(eq_payload, dict) else []
            data = _build_geohazard_feed_from_v2(eq_rows)

        return self._store_cache(cache_key, data)

    async def get_hazard_events(self, days: int = 30) -> dict[str, Any]:
        """Fetch earthquake & tsunami events for spatial density mapping."""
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
            eq_payload = await self._get_v2("/api/v2/earthquake-tsunami/filter", params)
            data = _build_hazards_from_v2(
                eq_payload.get("data", []) if isinstance(eq_payload, dict) else [],
            )

        return self._store_cache(cache_key, data)

    async def get_geohazard_feed(self, days: int = 7) -> dict[str, Any]:
        """Fetch multi-hazard feed: earthquakes, tsunami status, and landslides."""
        cache_key = f"geohazard_feed:{days}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_geohazard_feed()
        else:
            end_date = datetime.now(timezone.utc).date()
            start_date = end_date - timedelta(days=days)
            params = {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "page": 1,
            }
            eq_payload = await self._get_v2("/api/v2/earthquake-tsunami/filter", params)
            eq_rows = eq_payload.get("data", []) if isinstance(eq_payload, dict) else []
            data = _build_geohazard_feed_from_v2(eq_rows)

        return self._store_cache(cache_key, data)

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

        return self._store_cache(cache_key, data)

    async def get_geohazard_feed(self, days: int = 7) -> dict[str, Any]:
        """Fetch multi-hazard feed: earthquakes, tsunami status, and landslides."""
        cache_key = f"geohazard_feed:{days}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            data = _mock_geohazard_feed()
        else:
            end_date = datetime.now(timezone.utc).date()
            start_date = end_date - timedelta(days=days)
            params = {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "page": 1,
            }
            eq_payload = await self._get_v2("/api/v2/earthquake-tsunami/filter", params)
            eq_rows = eq_payload.get("data", []) if isinstance(eq_payload, dict) else []
            data = _build_geohazard_feed_from_v2(eq_rows)

        return self._store_cache(cache_key, data)

    def get_wms_last_updated_iso(self) -> str | None:
        """Return ISO UTC timestamp of the newest non-expired cached WMS tile."""
        ttl = max(0, settings.wms_tile_cache_ttl_seconds)
        if ttl <= 0 or not self._tile_cache:
            return None
        now_mono = time.monotonic()
        latest: datetime | None = None
        for entry in self._tile_cache.values():
            if (now_mono - entry.monotonic_ts) < ttl:
                if latest is None or entry.fetched_at > latest:
                    latest = entry.fetched_at
        return latest.isoformat() if latest is not None else None

    async def get_wms_tile(self, params: dict[str, Any]) -> tuple[bytes, datetime, bool]:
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
        ttl = max(0, settings.wms_tile_cache_ttl_seconds)
        now_mono = time.monotonic()
        cached = self._tile_cache.get(cache_key)
        if cached is not None:
            if ttl > 0 and (now_mono - cached.monotonic_ts) < ttl:
                self._tile_cache.move_to_end(cache_key)
                return cached.data, cached.fetched_at, True
            # Expired tile: evict immediately so stale tiles are never served if upstream fails.
            self._tile_cache.pop(cache_key, None)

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
        base_url = settings.magma_api_base_url.rstrip("/") + "/"
        async with httpx.AsyncClient(
            base_url=base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(
                "api/public/geohazard/map-layer/wms",
                params=wms_params,
            )
            response.raise_for_status()
            tile_bytes = response.content

        entry = CacheEntry(
            data=tile_bytes,
            fetched_at=datetime.now(timezone.utc),
            monotonic_ts=time.monotonic(),
        )
        if ttl > 0:
            self._tile_cache[cache_key] = entry
            if len(self._tile_cache) > _MAX_WMS_TILE_CACHE:
                self._tile_cache.popitem(last=False)
        return tile_bytes, entry.fetched_at, False

    async def get_wms_legend(self, layer: str) -> tuple[bytes, datetime, bool]:
        """Fetch and cache official GeoServer WMS GetLegendGraphic PNG from PVMBG."""
        cache_key = ("legend", layer)
        ttl = max(0, settings.wms_tile_cache_ttl_seconds)
        now_mono = time.monotonic()
        cached = self._tile_cache.get(cache_key)
        if cached is not None:
            if ttl > 0 and (now_mono - cached.monotonic_ts) < ttl:
                self._tile_cache.move_to_end(cache_key)
                return cached.data, cached.fetched_at, True
            self._tile_cache.pop(cache_key, None)

        wms_params = {
            "service": "WMS",
            "request": "GetLegendGraphic",
            "format": "image/png",
            "transparent": "true",
            "layer": layer,
        }
        base_url = settings.magma_api_base_url.rstrip("/") + "/"
        async with httpx.AsyncClient(
            base_url=base_url,
            timeout=20.0,
        ) as client:
            response = await client.get(
                "api/public/geohazard/map-layer/wms",
                params=wms_params,
            )
            response.raise_for_status()
            legend_bytes = response.content

        entry = CacheEntry(
            data=legend_bytes,
            fetched_at=datetime.now(timezone.utc),
            monotonic_ts=time.monotonic(),
        )
        if ttl > 0:
            self._tile_cache[cache_key] = entry
            if len(self._tile_cache) > _MAX_WMS_TILE_CACHE:
                self._tile_cache.popitem(last=False)
        return legend_bytes, entry.fetched_at, False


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

    ordered_rows = sorted(
        var_rows,
        key=lambda row: str((row.get("laporan_terakhir") or {}).get("tanggal") or ""),
    )

    for row in ordered_rows:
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
            "ash_height_m": (
                row.get("vch_asl") if (row.get("vch_asl") or 0) > 0 else None
            ),
            "wind_dir": parse_wind_direction(row.get("vch_other")),
            "issued_utc": row.get("issued_utc"),
        }
        for row in vona_rows
    ]

    if not any(rec.get("wind_dir") for rec in vona_records):
        for row in ordered_rows:
            laporan = row.get("laporan_terakhir") or {}
            klimatologi = laporan.get("klimatologi") or {}
            wind_dir = parse_wind_direction(klimatologi.get("deskripsi"))
            if wind_dir:
                vona_records.append(
                    {
                        "ash_height_m": None,
                        "wind_dir": wind_dir,
                        "issued_utc": laporan.get("tanggal"),
                    }
                )

    return {
        "volcano_id": code,
        "daily_quakes": daily_quakes,
        "status_history": status_runs,
        "vona_records": vona_records,
        "neighbor_series": {},
    }


def _build_hazards_from_v2(eq_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for row in eq_rows:
        coords = parse_earthquake_coords(row.get("deskripsi"))
        if coords:
            events.append(
                {
                    "type": "gempa_tsunami",
                    "lat": coords[0],
                    "lon": coords[1],
                    "weight": 1.0,
                }
            )
    return events


def _mock_volcanoes() -> list[dict[str, Any]]:
    return [
        {
            "id": "LEW",
            "name": "Lewotobi Laki-laki",
            "region": "Nusa Tenggara Timur",
            "level": 4,
            "status_label": "Level IV (Awas)",
            "lat": -8.5419,
            "lon": 122.775,
            "reported_at": "11.30 WIB",
            "occurred_at": "2026-12-11T11:30:00+07:00",
            "has_vona": True,
        },
        {
            "id": "MER",
            "name": "Merapi",
            "region": "Jawa Tengah dan DI Yogyakarta",
            "level": 3,
            "status_label": "Level III (Siaga)",
            "lat": -7.5407,
            "lon": 110.4457,
            "reported_at": "10.45 WIB",
            "occurred_at": "2026-12-11T10:45:00+07:00",
            "has_vona": False,
        },
        {
            "id": "SMR",
            "name": "Semeru",
            "region": "Jawa Timur",
            "level": 3,
            "status_label": "Level III (Siaga)",
            "lat": -8.1077,
            "lon": 112.9224,
            "reported_at": "08.15 WIB",
            "occurred_at": "2026-12-11T08:15:00+07:00",
            "has_vona": True,
        },
        {
            "id": "KRA",
            "name": "Anak Krakatau",
            "region": "Lampung",
            "level": 2,
            "status_label": "Level II (Waspada)",
            "lat": -6.102,
            "lon": 105.423,
            "reported_at": "Kemarin (18.20 WIB)",
            "occurred_at": "2026-12-10T18:20:00+07:00",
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
        {"type": "gempa_tsunami", "lat": -7.82, "lon": 110.35, "weight": 1.0},
        {"type": "gempa_tsunami", "lat": -7.85, "lon": 110.39, "weight": 0.8},
        {"type": "gempa_tsunami", "lat": -8.12, "lon": 110.51, "weight": 0.9},
        {"type": "gempa_tsunami", "lat": -8.25, "lon": 110.65, "weight": 1.0},
    ]


def _build_geohazard_feed_from_v2(eq_rows: list[dict[str, Any]]) -> dict[str, Any]:
    earthquakes: list[dict[str, Any]] = []
    for idx, row in enumerate(eq_rows):
        coords = parse_earthquake_coords(row.get("deskripsi"))
        if not coords:
            continue
        earthquakes.append(
            {
                "id": f"EQ-{idx + 1}",
                "title": row.get("judul") or row.get("wilayah") or "Kejadian Gempa Bumi",
                "location": row.get("wilayah") or row.get("deskripsi") or "-",
                "magnitude": row.get("magnitudo") or 0.0,
                "depth_km": row.get("kedalaman") or 10,
                "lat": coords[0],
                "lon": coords[1],
                "mmi": row.get("dirasakan") or "-",
                "tsunami_status": row.get("potensi_tsunami") or "Tidak berpotensi tsunami",
                "reported_at": row.get("tanggal") or row.get("created_at") or "-",
                "recent_90d_count": None,
            }
        )

    return {
        "earthquakes": earthquakes,
        "tsunami": {
            "active_warnings": 0,
            "status_label": "Tidak ada peringatan tsunami aktif",
            "last_updated_label": "Pembaruan resmi terakhir",
            "history_30d": {
                "active_count": 0,
                "last_warning_note": "Tidak ada peringatan aktif dalam 30 hari terakhir",
                "tsunamigenic_quakes": 0,
            },
            "guidance": "Setelah gempa kuat di pesisir, segera menjauh dari pantai ke tempat tinggi tanpa menunggu aplikasi.",
        },
        "landslides": [],
    }


def _mock_geohazard_feed() -> dict[str, Any]:
    return {
        "earthquakes": [
            {
                "id": "EQ-1",
                "title": "M 5,1 Samudra Hindia selatan",
                "location": "Samudra Hindia selatan DIY - Jawa Tengah",
                "magnitude": 5.1,
                "depth_km": 10,
                "lat": -9.12,
                "lon": 110.05,
                "mmi": "II-III MMI",
                "tsunami_status": "Tidak berpotensi tsunami",
                "reported_at": "12 menit lalu (11.48 WIB)",
                "occurred_at": "2026-12-11T11:48:00+07:00",
                "recent_90d_count": 3,
            },
            {
                "id": "EQ-2",
                "title": "M 3,0 Pegunungan Menoreh",
                "location": "Kulon Progo, DI Yogyakarta",
                "magnitude": 3.0,
                "depth_km": 12,
                "lat": -7.76,
                "lon": 110.14,
                "mmi": "II MMI",
                "tsunami_status": "Tidak berpotensi tsunami",
                "reported_at": "10.00 WIB",
                "occurred_at": "2026-12-11T10:00:00+07:00",
                "recent_90d_count": 5,
            },
            {
                "id": "EQ-3",
                "title": "M 2,1 Lereng Merapi",
                "location": "Sleman, DI Yogyakarta",
                "magnitude": 2.1,
                "depth_km": 3,
                "lat": -7.59,
                "lon": 110.42,
                "mmi": "Tidak dirasakan",
                "tsunami_status": "Tidak berpotensi tsunami",
                "reported_at": "11.40 WIB",
                "occurred_at": "2026-12-11T11:40:00+07:00",
                "recent_90d_count": 12,
            },
            {
                "id": "EQ-4",
                "title": "M 3,4 Garut selatan",
                "location": "Garut, Jawa Barat",
                "magnitude": 3.4,
                "depth_km": 18,
                "lat": -7.42,
                "lon": 107.88,
                "mmi": "II MMI",
                "tsunami_status": "Tidak berpotensi tsunami",
                "reported_at": "Kemarin (21.15 WIB)",
                "occurred_at": "2026-12-10T21:15:00+07:00",
                "recent_90d_count": 7,
            },
            {
                "id": "EQ-5",
                "title": "M 2,8 Malang selatan",
                "location": "Malang, Jawa Timur",
                "magnitude": 2.8,
                "depth_km": 15,
                "lat": -8.35,
                "lon": 112.63,
                "mmi": "Tidak dirasakan",
                "tsunami_status": "Tidak berpotensi tsunami",
                "reported_at": "Kemarin (14.40 WIB)",
                "occurred_at": "2026-12-10T14:40:00+07:00",
                "recent_90d_count": 4,
            },
            {
                "id": "EQ-6",
                "title": "M 2,4 Cianjur",
                "location": "Cianjur, Jawa Barat",
                "magnitude": 2.4,
                "depth_km": 8,
                "lat": -6.82,
                "lon": 107.14,
                "mmi": "Tidak dirasakan",
                "tsunami_status": "Tidak berpotensi tsunami",
                "reported_at": "Kemarin (09.54 WIB)",
                "occurred_at": "2026-12-10T09:54:00+07:00",
                "recent_90d_count": 9,
            },
        ],
        "tsunami": {
            "active_warnings": 0,
            "status_label": "Tidak ada peringatan tsunami aktif",
            "last_updated_label": "09.00 WIB",
            "occurred_at": "2026-12-11T09:00:00+07:00",
            "history_30d": {
                "active_count": 0,
                "last_warning_note": "28 Nov 2026 (dicabut)",
                "tsunamigenic_quakes": 1,
            },
            "guidance": "Setelah gempa kuat di pesisir, jangan menunggu aplikasi ini. Segera menjauh dari pantai dan ikuti arahan BPBD.",
        },
        "landslides": [
            {
                "id": "GT-1",
                "title": "Longsor di lereng permukiman",
                "location": "Desa Hargowilis, Kec. Kokap, Kab. Kulon Progo",
                "lat": -7.81,
                "lon": 110.11,
                "reported_at": "07.00 WIB",
                "occurred_at": "2026-12-11T07:00:00+07:00",
                "movement_type": "Longsoran bahan rombakan pada lereng curam",
                "vulnerability_zone": "Zona Kerentanan Gerakan Tanah Menengah",
                "impact": "Korban dalam pendataan, 1 akses jalan desa tertutup material tanah",
                "recommendation": "Warga di sekitar lereng agar waspada saat hujan lebat berdurasi lama, jauhi bagian kaki dan mahkota lereng, serta ikuti arahan BPBD setempat.",
            },
            {
                "id": "GT-2",
                "title": "Rayapan tanah di tebing sungai",
                "location": "Desa Pronojiwo, Kec. Pronojiwo, Kab. Lumajang",
                "lat": -8.21,
                "lon": 112.94,
                "reported_at": "Kemarin (16.30 WIB)",
                "occurred_at": "2026-12-10T16:30:00+07:00",
                "movement_type": "Gerakan tanah tipe rayapan pada tebing alur sungai",
                "vulnerability_zone": "Zona Kerentanan Gerakan Tanah Tinggi",
                "impact": "Retakan tanah sepanjang 25 m terpantau di tepi tebing",
                "recommendation": "Hindari membangun atau beraktivitas di tepi tebing sungai saat hujan deras di wilayah hulu dan segera lapor BPBD bila retakan bertambah lebar.",
            },
        ],
    }


magma_client = MagmaClient()
