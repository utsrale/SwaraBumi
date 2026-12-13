"""Smoke tests for SwaraBumi statistical helpers, MAGMA v2 parsers, and compliance fields."""

import asyncio
import json
import httpx
import pytest

from app import magma_client as magma_module
from app.config import settings
from app.magma_client import (
    MagmaClient,
    WMS_STATIC_LAYERS,
    _mock_geohazard_feed,
    get_wms_catalog,
    is_allowed_wms_layer,
    parse_earthquake_coords,
    parse_var_quake_count,
    parse_wind_direction,
)
from app.stats_spatial import analyze_vona_distribution, build_citizen_summary
from app.stats_timeseries import compute_control_chart, compute_zscore_percentile


def test_zscore_percentile_includes_sample_size_and_disclaimer() -> None:
    result = compute_zscore_percentile([10.0, 12.0, 11.0, 13.0, 20.0])
    assert result["sample_size"] == 5
    assert result["z_score"] is not None
    assert result["confidence_interval"] is not None
    assert result["disclaimer"] == settings.stats_disclaimer


def test_control_chart_returns_limits() -> None:
    result = compute_control_chart([10.0, 12.0, 14.0, 15.0, 18.0])
    assert result["sample_size"] == 5
    assert result["ucl"] is not None
    assert result["lcl"] is not None
    assert len(result["ewma_series"]) == 5


def test_citizen_summary_preserves_official_status() -> None:
    official = {"name": "Merapi", "status_label": "Level III (Siaga)"}
    zscore = compute_zscore_percentile([10.0, 11.0, 10.0, 25.0])
    summary = build_citizen_summary(official, zscore)
    assert summary["official_status_label"] == "Level III (Siaga)"
    assert summary["disclaimer"] == settings.stats_disclaimer


def test_vona_distribution_handles_records() -> None:
    result = analyze_vona_distribution(
        [{"ash_height_m": 1000}, {"ash_height_m": 1500}, {"ash_height_m": 1200}]
    )
    assert result["sample_size"] == 3
    assert result["mean_ash_height_m"] is not None


def test_parse_var_quake_count() -> None:
    lines = [
        "4 kali gempa Hembusan dengan amplitudo 7.0-19.0 mm.",
        "1 kali gempa Tremor Menerus dengan amplitudo 1.0-18.0 mm.",
    ]
    assert parse_var_quake_count(lines) == 5
    assert parse_var_quake_count([]) == 0


def test_parse_wind_direction() -> None:
    assert parse_wind_direction("Ash cloud moving from north to northwest.") == "NW"
    assert parse_wind_direction("Sebaran abu ke arah tenggara.") == "SE"
    assert parse_wind_direction("No wind direction reported.") is None


def test_parse_earthquake_coords() -> None:
    coords = parse_earthquake_coords(
        "Episenter gempa bumi terletak pada koordinat 4,4 LS – 132,49 BT."
    )
    assert coords == (-4.4, 132.49)
    assert parse_earthquake_coords("Lokasi tidak tercantum.") is None


def test_is_allowed_wms_layer_allowlist() -> None:
    for item in WMS_STATIC_LAYERS:
        assert is_allowed_wms_layer(item["layer"])
    assert not is_allowed_wms_layer("pmbgi:zkgt_indonesia")
    assert not is_allowed_wms_layer("pmbgi:prakiraan_2026_12")
    assert not is_allowed_wms_layer("stakeholder_pvmbg:Jabar_Zonasi")
    assert not is_allowed_wms_layer("pmbgi:unknown_layer")


def test_get_wms_catalog_has_official_layers() -> None:
    catalog = get_wms_catalog()
    layer_ids = [item["layer"] for item in catalog]
    assert len(catalog) == 5
    assert "pmbgi:KRB_GA_2023_KSP" in layer_ids
    assert "pmbgi:krb_gempa_bumi_indonesia" in layer_ids
    assert "pmbgi:krb_tsunami_indonesia" in layer_ids


def test_mock_geohazard_feed_has_all_hazard_types() -> None:
    feed = _mock_geohazard_feed()
    assert len(feed["earthquakes"]) >= 3
    assert feed["tsunami"]["active_warnings"] == 0
    assert len(feed["landslides"]) >= 2


def test_wms_tile_cache_ttl_and_expiry(monkeypatch: pytest.MonkeyPatch) -> None:
    client = MagmaClient()
    fake_now = [1000.0]
    fetch_calls = [0]
    should_fail = [False]

    monkeypatch.setattr(magma_module.time, "monotonic", lambda: fake_now[0])
    monkeypatch.setattr(settings, "wms_tile_cache_ttl_seconds", 60)

    class _FakeResponse:
        def __init__(self, payload: bytes) -> None:
            self.content = payload

        def raise_for_status(self) -> None:
            if should_fail[0]:
                raise httpx.HTTPError("upstream unavailable")

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def get(self, url: str, params: dict) -> _FakeResponse:
            fetch_calls[0] += 1
            return _FakeResponse(f"tile-{fetch_calls[0]}".encode("utf-8"))

    monkeypatch.setattr(magma_module.httpx, "AsyncClient", _FakeAsyncClient)

    params = {
        "layers": "pmbgi:KRB_GA_2023_KSP",
        "bbox": "110.0,-8.0,111.0,-7.0",
        "width": 256,
        "height": 256,
        "srs": "EPSG:3857",
        "version": "1.1.1",
        "styles": "",
    }

    # 1. First fetch: MISS
    data1, ts1, hit1 = asyncio.run(client.get_wms_tile(params))
    assert data1 == b"tile-1"
    assert hit1 is False
    assert fetch_calls[0] == 1
    assert client.get_wms_last_updated_iso() == ts1.isoformat()

    # 2. Second fetch before TTL: HIT, no upstream call
    fake_now[0] += 30.0
    data2, ts2, hit2 = asyncio.run(client.get_wms_tile(params))
    assert data2 == b"tile-1"
    assert ts2 == ts1
    assert hit2 is True
    assert fetch_calls[0] == 1

    # 3. Fetch after TTL: expired, triggers fresh upstream fetch
    fake_now[0] += 31.0
    assert client.get_wms_last_updated_iso() is None
    data3, ts3, hit3 = asyncio.run(client.get_wms_tile(params))
    assert data3 == b"tile-2"
    assert hit3 is False
    assert fetch_calls[0] == 2
    assert ts3 >= ts1

    # 4. Expired cache + upstream failure: raises HTTPError, never serves stale tile
    fake_now[0] += 61.0
    should_fail[0] = True
    with pytest.raises(httpx.HTTPError):
        asyncio.run(client.get_wms_tile(params))
    assert fetch_calls[0] == 3


def test_ensure_token_single_flight_and_reuse(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setattr(magma_module, "TOKEN_CACHE_PATH", tmp_path / "token_cache.json")
    monkeypatch.setattr(settings, "magma_app_id", "test_app")
    monkeypatch.setattr(settings, "magma_secret_key", "test_secret")

    login_calls = [0]

    class _FakeLoginResponse:
        status_code = 200
        headers: dict[str, str] = {}

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, str]:
            return {
                "token": "tok-single-flight",
                "expired_at": "2099-01-01 00:00:00",
            }

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, params: dict) -> _FakeLoginResponse:
            login_calls[0] += 1
            await asyncio.sleep(0.02)
            return _FakeLoginResponse()

    monkeypatch.setattr(magma_module.httpx, "AsyncClient", _FakeAsyncClient)

    client = MagmaClient()

    async def _run_parallel() -> list[str]:
        return await asyncio.gather(*(client.ensure_token() for _ in range(5)))

    tokens = asyncio.run(_run_parallel())
    assert tokens == ["tok-single-flight"] * 5
    assert login_calls[0] == 1

    # Subsequent call reuses cached token without hitting upstream login
    assert asyncio.run(client.ensure_token()) == "tok-single-flight"
    assert login_calls[0] == 1


def test_ensure_token_respects_retry_after_429(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setattr(magma_module, "TOKEN_CACHE_PATH", tmp_path / "token_cache.json")
    monkeypatch.setattr(settings, "magma_app_id", "test_app")
    monkeypatch.setattr(settings, "magma_secret_key", "test_secret")

    fake_wall = [1_700_000_000.0]
    monkeypatch.setattr(magma_module.time, "time", lambda: fake_wall[0])

    login_calls = [0]
    next_status = [429]

    class _FakeLoginResponse:
        def __init__(self, status: int) -> None:
            self.status_code = status
            self.headers = {"Retry-After": "4200"} if status == 429 else {}

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, str]:
            return {
                "token": "tok-after-backoff",
                "expired_at": "2099-01-01 00:00:00",
            }

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, params: dict) -> _FakeLoginResponse:
            login_calls[0] += 1
            return _FakeLoginResponse(next_status[0])

    monkeypatch.setattr(magma_module.httpx, "AsyncClient", _FakeAsyncClient)

    client = MagmaClient()

    # 1. Upstream returns 429 with Retry-After: 4200
    with pytest.raises(RuntimeError, match="4200 detik"):
        asyncio.run(client.ensure_token())
    assert login_calls[0] == 1

    # 2. Immediate retry is blocked locally without hitting upstream
    fake_wall[0] += 3600.0
    with pytest.raises(RuntimeError, match="600 detik"):
        asyncio.run(client.ensure_token())
    assert login_calls[0] == 1

    # 3. Once Retry-After window has elapsed, login is allowed again
    fake_wall[0] += 600.0
    next_status[0] = 200
    assert asyncio.run(client.ensure_token()) == "tok-after-backoff"
    assert login_calls[0] == 2


def test_ensure_token_strips_credentials_and_detects_waf_html(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setattr(magma_module, "TOKEN_CACHE_PATH", tmp_path / "token_cache.json")
    monkeypatch.setattr(settings, "magma_app_id", "  app_with_space \n")
    monkeypatch.setattr(settings, "magma_secret_key", "\tsecret_with_newline\r\n")

    captured_params: list[dict[str, str]] = []
    return_waf = [True]

    class _FakeWafOrOkResponse:
        def __init__(self, waf: bool) -> None:
            self.status_code = 200
            self.headers = {"Content-Type": "text/html" if waf else "application/json"}
            self.text = (
                "<html><head><title>Request Rejected</title></head><body>Mohon Maaf</body></html>"
                if waf
                else '{"token": "tok-clean"}'
            )

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, str]:
            return {"token": "tok-clean", "expired_at": "2099-01-01 00:00:00"}

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, params: dict) -> _FakeWafOrOkResponse:
            captured_params.append(dict(params))
            return _FakeWafOrOkResponse(return_waf[0])

    monkeypatch.setattr(magma_module.httpx, "AsyncClient", _FakeAsyncClient)

    client = MagmaClient()
    with pytest.raises(RuntimeError, match="Request Rejected"):
        asyncio.run(client.ensure_token())

    assert captured_params[0] == {
        "app_id": "app_with_space",
        "secret_key": "secret_with_newline",
    }

    # Test valid JSON after clearing backoff
    client2 = MagmaClient()
    client2._last_login_epoch = 0.0
    client2._next_login_allowed_epoch = 0.0
    return_waf[0] = False
    assert asyncio.run(client2.ensure_token()) == "tok-clean"


def test_ensure_token_reuses_token_when_expired_at_is_midnight_or_past_acquired_time(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    cache_path = tmp_path / "token_cache.json"
    acquired_epoch = 1_797_153_221.0  # 2026-12-13T09:13:41Z
    cache_path.write_text(
        json.dumps(
            {
                "token": "tok-midnight-exp",
                "expired_at": "2026-12-13 00:00:00",
                "acquired_at_epoch": acquired_epoch,
                "next_login_allowed_epoch": acquired_epoch + 3600.0,
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(magma_module, "TOKEN_CACHE_PATH", cache_path)

    client = MagmaClient()
    assert client._is_token_valid() is True
    assert asyncio.run(client.ensure_token()) == "tok-midnight-exp"


def test_api_cache_persists_across_client_restart(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    from datetime import datetime, timedelta, timezone

    api_cache_path = tmp_path / "api_cache.json"
    monkeypatch.setattr(magma_module, "TOKEN_CACHE_PATH", tmp_path / "token_cache.json")
    monkeypatch.setattr(magma_module, "API_CACHE_PATH", api_cache_path)
    monkeypatch.setattr(settings, "use_mock_data", False)
    monkeypatch.setattr(settings, "magma_cache_ttl_seconds", 300)

    client1 = MagmaClient()
    wrapped = client1._store_cache("volcanoes", [{"id": "MER", "name": "Merapi"}])
    assert wrapped["data"][0]["id"] == "MER"
    assert api_cache_path.exists()

    # Fresh instance loads valid cache from disk
    client2 = MagmaClient()
    assert "volcanoes" in client2._cache
    assert client2._is_cache_valid(client2._cache["volcanoes"]) is True

    # Expired entry on disk is ignored
    expired_iso = (datetime.now(timezone.utc) - timedelta(seconds=600)).isoformat()
    api_cache_path.write_text(
        json.dumps({"volcanoes": {"fetched_at": expired_iso, "data": []}}),
        encoding="utf-8",
    )
    client3 = MagmaClient()
    assert "volcanoes" not in client3._cache


def test_build_history_from_v2_orders_chronologically() -> None:
    newest_first_rows = [
        {
            "gunung_api": {"status": 3},
            "laporan_terakhir": {
                "tanggal": "2026-12-13",
                "gempa": {"deskripsi": ["22 kali gempa Guguran", "5 kali gempa Hembusan"]},
            },
        },
        {
            "gunung_api": {"status": 3},
            "laporan_terakhir": {
                "tanggal": "2026-12-12",
                "gempa": {"deskripsi": ["10 kali gempa Guguran"]},
            },
        },
    ]
    history = magma_module._build_history_from_v2("MER", newest_first_rows, [])
    assert history["daily_quakes"] == [10, 27]
    assert history["status_history"] == [{"level": 3, "duration_days": 2, "observed": False}]


def test_build_history_from_v2_falls_back_to_climatology_wind() -> None:
    var_rows = [
        {
            "gunung_api": {"status": 3},
            "laporan_terakhir": {
                "tanggal": "2026-12-13",
                "klimatologi": {
                    "deskripsi": "Cuaca berawan hingga mendung, angin tenang ke arah barat."
                },
                "gempa": {"deskripsi": []},
            },
        }
    ]
    vona_rows = [{"vch_asl": 0, "vch_other": "", "issued_utc": "2026-12-01T00:00:00Z"}]
    history = magma_module._build_history_from_v2("MER", var_rows, vona_rows)
    wind_dirs = [rec["wind_dir"] for rec in history["vona_records"] if rec["wind_dir"]]
    assert wind_dirs == ["W"]
    assert history["vona_records"][0]["ash_height_m"] is None
