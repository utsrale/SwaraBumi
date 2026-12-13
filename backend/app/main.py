"""FastAPI entrypoint for Pola Gunung backend.

Owner: Orang 1 (Backend & API Proxy).
"""

from __future__ import annotations

from datetime import datetime, timezone
import logging
import re
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx

from .config import settings
from .magma_client import get_wms_catalog, is_allowed_wms_layer, magma_client
from .stats_spatial import (
    analyze_vona_distribution,
    build_citizen_summary,
    compute_kde_grid,
    compute_wind_rose,
)
from .stats_timeseries import (
    compute_control_chart,
    compute_inter_volcano_correlation,
    compute_kaplan_meier,
    compute_zscore_percentile,
)

VOLCANO_ID_PATTERN = re.compile(r"^[A-Z0-9_-]{2,12}$")

# Prevent httpx from logging full login URLs (which contain app_id and secret_key).
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

app = FastAPI(
    title="Pola Gunung API",
    description=(
        "Backend proxy dan analisis statistik deskriptif aktivitas gunung api "
        "berbasis data MAGMA Indonesia, PVMBG."
    ),
    version="0.1.0",
)

_allowed_origins = [
    origin.strip().rstrip("/")
    for origin in settings.frontend_origin.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins or ["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
    expose_headers=[
        "X-Data-Source",
        "X-Tile-Updated-At",
        "X-Tile-Cache",
        "X-Tile-TTL-Seconds",
    ],
)


@app.exception_handler(RuntimeError)
async def handle_runtime_error(_request: Request, exc: RuntimeError) -> JSONResponse:
    """Return CORS-safe 503 JSON when MAGMA auth/rate-limit guard blocks a request."""
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.exception_handler(httpx.HTTPError)
async def handle_upstream_http_error(
    _request: Request, exc: httpx.HTTPError
) -> JSONResponse:
    """Return CORS-safe 503 JSON when upstream MAGMA API fails or times out."""
    return JSONResponse(
        status_code=503,
        content={"detail": f"Server MAGMA PVMBG sedang tidak merespons: {exc}"},
    )


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    """Basic liveness endpoint."""
    return {
        "status": "ok",
        "mock_mode": settings.use_mock_data,
        "source": settings.official_source,
        "disclaimer": settings.official_disclaimer,
    }


@app.get("/api/volcanoes")
async def list_volcanoes() -> dict[str, Any]:
    """Return official volcano status list as-is with mandatory attribution."""
    return await magma_client.get_volcanoes()


@app.get("/api/volcanoes/{volcano_id}/analytics")
async def get_volcano_analytics(volcano_id: str) -> dict[str, Any]:
    """Return official status + descriptive statistics for a single volcano."""
    normalized_id = volcano_id.strip().upper()
    if not VOLCANO_ID_PATTERN.match(normalized_id):
        raise HTTPException(status_code=400, detail="Format volcano_id tidak valid.")

    volcanoes_resp = await magma_client.get_volcanoes()
    official_match = next(
        (v for v in volcanoes_resp["data"] if v.get("id") == normalized_id),
        None,
    )
    if not official_match:
        raise HTTPException(status_code=404, detail="Gunung api tidak ditemukan.")

    history_resp = await magma_client.get_volcano_history(normalized_id)
    history = history_resp["data"]

    zscore = compute_zscore_percentile(history.get("daily_quakes", []))
    control_chart = compute_control_chart(history.get("daily_quakes", []))
    control_chart["raw_series"] = history.get("daily_quakes", [])
    control_chart["dates"] = history.get("daily_dates", [])
    kaplan_meier = compute_kaplan_meier(history.get("status_history", []))
    correlation = compute_inter_volcano_correlation(
        history.get("neighbor_series", {})
    )
    vona_dist = analyze_vona_distribution(history.get("vona_records", []))
    wind_rose = compute_wind_rose(history.get("vona_records", []))
    citizen_summary = build_citizen_summary(official_match, zscore)

    return {
        "source": settings.official_source,
        "updated_at": history_resp["updated_at"],
        "is_stale": history_resp["is_stale"],
        "official_disclaimer": settings.official_disclaimer,
        "stats_disclaimer": settings.stats_disclaimer,
        "official_status": official_match,
        "citizen_summary": citizen_summary,
        "analytics": {
            "zscore_percentile": zscore,
            "control_chart": control_chart,
            "kaplan_meier": kaplan_meier,
            "inter_volcano_correlation": correlation,
            "vona_distribution": vona_dist,
            "wind_rose": wind_rose,
        },
    }


@app.get("/api/hazards/density")
async def get_hazards_density() -> dict[str, Any]:
    """Return earthquake & tsunami density points for map visualization."""
    hazards_resp = await magma_client.get_hazard_events()
    kde = compute_kde_grid(hazards_resp["data"])
    return {
        "source": settings.official_source,
        "updated_at": hazards_resp["updated_at"],
        "is_stale": hazards_resp["is_stale"],
        "official_disclaimer": settings.official_disclaimer,
        "stats_disclaimer": settings.stats_disclaimer,
        "density": kde,
    }


@app.get("/api/geohazards/feed")
async def get_geohazard_feed() -> dict[str, Any]:
    """Return unified earthquakes, tsunami status, and landslides feed."""
    return await magma_client.get_geohazard_feed()


@app.get("/api/geohazard/my-location")
async def get_geohazard_my_location(
    lat: float = Query(..., ge=-15.0, le=10.0, description="Latitude Indonesia"),
    lng: float = Query(..., ge=90.0, le=145.0, description="Longitude Indonesia"),
) -> dict[str, Any]:
    """Proxy public MAGMA Geospatial API for location-based hazard awareness."""
    return await magma_client.get_location_awareness(lat=lat, lng=lng)


@app.get("/api/geohazard/wms-layers")
def list_official_wms_layers() -> dict[str, Any]:
    """Return official PVMBG pmbgi:* WMS hazard and susceptibility layer catalog."""
    return {
        "source": settings.official_source,
        "disclaimer": settings.official_disclaimer,
        "wms_proxy_url": "/api/geohazard/wms",
        "cache_ttl_seconds": settings.wms_tile_cache_ttl_seconds,
        "tiles_updated_at": magma_client.get_wms_last_updated_iso(),
        "note": "Layer potensi/kerentanan resmi PVMBG ditampilkan apa adanya tanpa prediksi ulang.",
        "layers": get_wms_catalog(),
    }


@app.get("/api/geohazard/wms")
async def proxy_geohazard_wms_tile(
    layers: str = Query(..., description="Official pmbgi:<nama_layer> identifier"),
    bbox: str = Query(..., description="4 comma-separated bounding box numbers"),
    width: int = Query(256, ge=64, le=1024),
    height: int = Query(256, ge=64, le=1024),
    srs: str = Query("EPSG:3857", pattern=r"^EPSG:(3857|4326)$"),
    version: str = Query("1.1.1", pattern=r"^(1\.1\.1|1\.3\.0)$"),
    styles: str = Query("", max_length=64),
) -> Response:
    """Proxy official PVMBG pmbgi:* GeoServer WMS PNG tiles with strict allowlist."""
    clean_layer = layers.strip()
    if not is_allowed_wms_layer(clean_layer):
        raise HTTPException(
            status_code=400,
            detail="Layer WMS harus berasal dari daftar resmi pmbgi:* PVMBG.",
        )

    parts = [p.strip() for p in bbox.split(",")]
    if len(parts) != 4:
        raise HTTPException(status_code=400, detail="Parameter bbox harus berisi 4 angka.")
    try:
        [float(p) for p in parts]
    except ValueError as exc:
        raise HTTPException(
            status_code=400, detail="Parameter bbox harus berupa angka yang valid."
        ) from exc

    try:
        tile_bytes, fetched_at, from_cache = await magma_client.get_wms_tile(
            {
                "layers": clean_layer,
                "bbox": ",".join(parts),
                "width": width,
                "height": height,
                "srs": srs,
                "version": version,
                "styles": styles.strip(),
            }
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail="Gagal mengambil tile WMS resmi PVMBG dari server MAGMA.",
        ) from exc
    remaining = max(
        0,
        int(
            settings.wms_tile_cache_ttl_seconds
            - (datetime.now(timezone.utc) - fetched_at).total_seconds()
        ),
    )
    browser_max_age = min(3600, remaining)
    return Response(
        content=tile_bytes,
        media_type="image/png",
        headers={
            "Cache-Control": f"public, max-age={browser_max_age}",
            "X-Data-Source": settings.official_source,
            "X-Tile-Updated-At": fetched_at.isoformat(),
            "X-Tile-Cache": "HIT" if from_cache else "MISS",
            "X-Tile-TTL-Seconds": str(settings.wms_tile_cache_ttl_seconds),
        },
    )


@app.get("/api/geohazard/wms-legend")
async def proxy_geohazard_wms_legend(
    layer: str = Query(..., description="Official pmbgi:<nama_layer> identifier"),
) -> Response:
    """Proxy official PVMBG pmbgi:* GeoServer GetLegendGraphic PNG with strict allowlist."""
    clean_layer = layer.strip()
    if not is_allowed_wms_layer(clean_layer):
        raise HTTPException(
            status_code=400,
            detail="Layer WMS harus berasal dari daftar resmi pmbgi:* PVMBG.",
        )

    try:
        legend_bytes, fetched_at, from_cache = await magma_client.get_wms_legend(
            clean_layer
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail="Gagal mengambil legenda WMS resmi PVMBG dari server MAGMA.",
        ) from exc

    remaining = max(
        0,
        int(
            settings.wms_tile_cache_ttl_seconds
            - (datetime.now(timezone.utc) - fetched_at).total_seconds()
        ),
    )
    browser_max_age = min(3600, remaining)
    return Response(
        content=legend_bytes,
        media_type="image/png",
        headers={
            "Cache-Control": f"public, max-age={browser_max_age}",
            "X-Data-Source": settings.official_source,
            "X-Tile-Updated-At": fetched_at.isoformat(),
            "X-Tile-Cache": "HIT" if from_cache else "MISS",
            "X-Tile-TTL-Seconds": str(settings.wms_tile_cache_ttl_seconds),
        },
    )
