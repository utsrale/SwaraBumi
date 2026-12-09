"""Backend-only client for MAGMA Indonesia API with token reuse and caching.

Owner: Orang 1 (Backend & API Proxy).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import time
from typing import Any

import httpx

from .config import settings

MIN_LOGIN_INTERVAL_SECONDS = 3600  # Maksimal 1 permintaan login per jam
MIN_POLL_INTERVAL_SECONDS = 3      # Larangan polling di bawah 3 detik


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
        self._last_login_ts: float = 0.0
        self._last_request_ts: float = 0.0
        self._cache: dict[str, CacheEntry] = {}

    def _is_cache_valid(self, entry: CacheEntry) -> bool:
        return (time.monotonic() - entry.monotonic_ts) < settings.magma_cache_ttl_seconds

    def is_entry_stale(self, entry: CacheEntry) -> bool:
        """Return True if cached data exceeded the freshness threshold."""
        return (time.monotonic() - entry.monotonic_ts) > settings.magma_stale_max_seconds

    def _can_refresh_token(self) -> bool:
        return (time.monotonic() - self._last_login_ts) >= MIN_LOGIN_INTERVAL_SECONDS

    def _respect_poll_interval(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if self._last_request_ts > 0 and elapsed < MIN_POLL_INTERVAL_SECONDS:
            time.sleep(MIN_POLL_INTERVAL_SECONDS - elapsed)
        self._last_request_ts = time.monotonic()

    async def ensure_token(self) -> str:
        """Reuse existing bearer token or authenticate at most once per hour."""
        if self._bearer_token:
            return self._bearer_token

        if not self._can_refresh_token():
            raise RuntimeError(
                "Batas autentikasi MAGMA tercapai (maksimal 1x/jam)."
            )

        if not settings.magma_app_id or not settings.magma_secret_key:
            raise RuntimeError(
                "MAGMA_APP_ID dan MAGMA_SECRET_KEY belum dikonfigurasi di .env."
            )

        # TODO (Orang 1): Sesuaikan endpoint login & payload sesuai technical briefing 10 Des.
        async with httpx.AsyncClient(
            base_url=settings.magma_api_base_url,
            timeout=15.0,
        ) as client:
            response = await client.post(
                "/api/login",
                json={
                    "app_id": settings.magma_app_id,
                    "secret_key": settings.magma_secret_key,
                },
            )
            response.raise_for_status()
            payload = response.json()

        token = payload.get("token") or payload.get("access_token")
        if not token:
            raise RuntimeError("Respons login MAGMA tidak memuat token.")

        self._bearer_token = token
        self._last_login_ts = time.monotonic()
        return token

    def _wrap_response(self, data: Any, fetched_at: datetime, is_stale: bool) -> dict[str, Any]:
        return {
            "source": settings.official_source,
            "updated_at": fetched_at.isoformat(),
            "is_stale": is_stale,
            "disclaimer": settings.official_disclaimer,
            "data": data,
        }

    async def get_volcanoes(self) -> dict[str, Any]:
        """Fetch official volcano statuses (cached, never reinterpreted)."""
        cache_key = "volcanoes"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            now = datetime.now(timezone.utc)
            mock_volcanoes = _mock_volcanoes()
            self._cache[cache_key] = CacheEntry(
                data=mock_volcanoes,
                fetched_at=now,
                monotonic_ts=time.monotonic(),
            )
            return self._wrap_response(mock_volcanoes, now, False)

        # TODO (Orang 1): Sesuaikan path endpoint resmi MAGMA setelah technical briefing.
        self._respect_poll_interval()
        token = await self.ensure_token()
        async with httpx.AsyncClient(
            base_url=settings.magma_api_base_url,
            timeout=15.0,
        ) as client:
            response = await client.get(
                "/api/v1/gunung-api",
                headers={"Authorization": f"Bearer {token}"},
            )
            response.raise_for_status()
            data = response.json()

        now = datetime.now(timezone.utc)
        self._cache[cache_key] = CacheEntry(
            data=data, fetched_at=now, monotonic_ts=time.monotonic()
        )
        return self._wrap_response(data, now, False)

    async def get_volcano_history(self, volcano_id: str) -> dict[str, Any]:
        """Fetch daily activity, status history, and VONA for a volcano."""
        cache_key = f"history:{volcano_id}"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            now = datetime.now(timezone.utc)
            mock_history = _mock_volcano_history(volcano_id)
            self._cache[cache_key] = CacheEntry(
                data=mock_history,
                fetched_at=now,
                monotonic_ts=time.monotonic(),
            )
            return self._wrap_response(mock_history, now, False)

        raise NotImplementedError(
            "Endpoint riwayat gunung api perlu disesuaikan setelah technical briefing."
        )

    async def get_hazard_events(self) -> dict[str, Any]:
        """Fetch earthquake and landslide coordinates for density mapping."""
        cache_key = "hazards"
        entry = self._cache.get(cache_key)
        if entry and self._is_cache_valid(entry):
            return self._wrap_response(
                entry.data, entry.fetched_at, self.is_entry_stale(entry)
            )

        if settings.use_mock_data:
            now = datetime.now(timezone.utc)
            mock_hazards = _mock_hazards()
            self._cache[cache_key] = CacheEntry(
                data=mock_hazards,
                fetched_at=now,
                monotonic_ts=time.monotonic(),
            )
            return self._wrap_response(mock_hazards, now, False)

        raise NotImplementedError(
            "Endpoint gempa & gerakan tanah perlu disesuaikan setelah technical briefing."
        )


def _mock_volcanoes() -> list[dict[str, Any]]:
    return [
        {
            "id": "merapi",
            "name": "Merapi",
            "level": 3,
            "status_label": "Level III (Siaga)",
            "lat": -7.5407,
            "lon": 110.4457,
            "reported_at": "2026-12-09T12:00:00+07:00",
        },
        {
            "id": "semeru",
            "name": "Semeru",
            "level": 2,
            "status_label": "Level II (Waspada)",
            "lat": -8.1077,
            "lon": 112.9224,
            "reported_at": "2026-12-09T12:00:00+07:00",
        },
        {
            "id": "lewotobi",
            "name": "Lewotobi Laki-laki",
            "level": 3,
            "status_label": "Level III (Siaga)",
            "lat": -8.542,
            "lon": 122.768,
            "reported_at": "2026-12-09T12:00:00+07:00",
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
            "merapi": [12, 14, 15, 18, 22, 29, 34],
            "kelud": [4, 5, 4, 6, 5, 7, 8],
            "semeru": [20, 19, 22, 24, 21, 25, 27],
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
