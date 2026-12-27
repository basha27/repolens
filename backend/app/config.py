"""Application configuration loaded from environment variables."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed configuration for the RepoLens backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    env: str = Field(default="development", alias="REPOLENS_ENV")
    log_level: str = Field(default="INFO", alias="REPOLENS_LOG_LEVEL")
    cors_origins_raw: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        alias="REPOLENS_CORS_ORIGINS",
    )
    database_url: str = Field(
        default="sqlite:///./repolens.db",
        alias="REPOLENS_DATABASE_URL",
    )
    github_token: str | None = Field(default=None, alias="GITHUB_TOKEN")
    github_api_base_url: str = Field(
        default="https://api.github.com",
        alias="REPOLENS_GITHUB_API_BASE_URL",
    )
    github_timeout_seconds: float = Field(
        default=15.0,
        alias="REPOLENS_GITHUB_TIMEOUT_SECONDS",
    )
    github_cache_ttl_seconds: int = Field(
        default=300,
        alias="REPOLENS_GITHUB_CACHE_TTL_SECONDS",
    )
    rate_limit_requests: int = Field(
        default=30,
        alias="REPOLENS_RATE_LIMIT_REQUESTS",
    )
    rate_limit_window_seconds: int = Field(
        default=60,
        alias="REPOLENS_RATE_LIMIT_WINDOW_SECONDS",
    )

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins_raw.split(",") if o.strip()]
        return origins or ["http://localhost:5173"]

    @property
    def normalized_database_url(self) -> str:
        """Normalize postgres:// URLs (used by some hosts) for SQLAlchemy + psycopg."""
        url = self.database_url
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        if url.startswith("postgresql://") and "+psycopg" not in url and "+psycopg2" not in url:
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
