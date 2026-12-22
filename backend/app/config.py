"""Application settings and mandatory compliance constants."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    magma_api_base_url: str = "https://vsi.esdm.go.id/data"
    magma_app_id: str = ""
    magma_secret_key: str = ""
    magma_cache_ttl_seconds: int = 300
    magma_stale_max_seconds: int = 3600
    wms_tile_cache_ttl_seconds: int = 86400
    bmkg_base_url: str = "https://data.bmkg.go.id/DataMKG/TEWS"
    usgs_api_url: str = "https://earthquake.usgs.gov/fdsnws/event/1/query"
    open_meteo_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_air_quality_url: str = (
        "https://air-quality-api.open-meteo.com/v1/air-quality"
    )
    open_meteo_elevation_url: str = "https://api.open-meteo.com/v1/elevation"
    open_meteo_flood_url: str = "https://flood-api.open-meteo.com/v1/flood"
    rainviewer_api_url: str = "https://api.rainviewer.com/public/weather-maps.json"
    open_data_cache_ttl_seconds: int = 300
    use_mock_data: bool = True
    database_url: str = "sqlite:///./data/pola_gunung.db"
    frontend_origin: str = "http://localhost:5173"

    official_source: str = (
        "BMKG, USGS, Open-Meteo (Cuaca/Udara/DEM/GloFAS), RainViewer & PVMBG (Public/WMS)"
    )
    official_disclaimer: str = (
        "SwaraBumi v2 memadukan data terbuka BMKG, USGS, Open-Meteo, dan layanan "
        "publik/WMS PVMBG. Bukan kanal peringatan dini resmi instansi."
    )
    stats_disclaimer: str = (
        "Analisis spasial & AI/ML lokal bersifat indikatif/deskriptif, "
        "bukan status atau peringatan resmi instansi."
    )


settings = Settings()
