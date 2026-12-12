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
    use_mock_data: bool = True
    database_url: str = "sqlite:///./data/pola_gunung.db"
    frontend_origin: str = "http://localhost:5173"

    official_source: str = "MAGMA Indonesia, PVMBG"
    official_disclaimer: str = (
        "Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG."
    )
    stats_disclaimer: str = (
        "Analisis statistik deskriptif, bukan prakiraan atau status resmi PVMBG."
    )


settings = Settings()
