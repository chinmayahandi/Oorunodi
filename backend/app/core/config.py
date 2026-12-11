"""Centralized environment-based configuration for OoruNodi backend."""

from functools import lru_cache
from typing import Literal

from pydantic import AnyHttpUrl, Field, SecretStr, computed_field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded and validated from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Core Application Settings
    APP_NAME: str = Field(default="OoruNodi", min_length=1)
    APP_VERSION: str = Field(default="0.1.0", min_length=1)
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = True
    FRONTEND_URL: str = Field(default="http://localhost:3000")
    API_V1_PREFIX: str = Field(default="/api/v1")
    LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    # Future Phase Integration Placeholders (Server-side only; unused in Phase 1)
    SUPABASE_URL: AnyHttpUrl | None = None
    SUPABASE_ANON_KEY: SecretStr | None = None
    SUPABASE_SERVICE_ROLE_KEY: SecretStr | None = None

    CLOUDINARY_CLOUD_NAME: str | None = None
    CLOUDINARY_API_KEY: SecretStr | None = None
    CLOUDINARY_API_SECRET: SecretStr | None = None

    RAZORPAY_KEY_ID: SecretStr | None = None
    RAZORPAY_KEY_SECRET: SecretStr | None = None

    GEMINI_API_KEY: SecretStr | None = None

    @field_validator("API_V1_PREFIX")
    @classmethod
    def validate_api_prefix(cls, value: str) -> str:
        """Ensure API prefix starts with a leading slash and has no trailing slash."""
        normalized = value.strip()
        if not normalized.startswith("/"):
            normalized = f"/{normalized}"
        return normalized.rstrip("/") or "/api/v1"

    @field_validator("LOG_LEVEL", mode="before")
    @classmethod
    def normalize_log_level(cls, value: str) -> str:
        """Normalize log level strings to uppercase."""
        if isinstance(value, str):
            return value.strip().upper()
        return value

    @computed_field
    @property
    def is_production(self) -> bool:
        """Return True when running in production mode."""
        return self.APP_ENV == "production"

    @computed_field
    @property
    def cors_origins(self) -> list[str]:
        """Compute allowed CORS origins from FRONTEND_URL and local dev aliases."""
        origins = [self.FRONTEND_URL.rstrip("/")]
        if self.APP_ENV in ("development", "test"):
            for local_origin in ("http://localhost:3000", "http://127.0.0.1:3000"):
                if local_origin not in origins:
                    origins.append(local_origin)
        return origins

    @computed_field
    @property
    def integration_readiness(self) -> dict[str, bool]:
        """Report whether future server-side integration credentials are configured."""
        return {
            "supabase": bool(self.SUPABASE_URL and self.SUPABASE_ANON_KEY),
            "cloudinary": bool(
                self.CLOUDINARY_CLOUD_NAME
                and self.CLOUDINARY_API_KEY
                and self.CLOUDINARY_API_SECRET
            ),
            "razorpay": bool(self.RAZORPAY_KEY_ID and self.RAZORPAY_KEY_SECRET),
            "gemini": bool(self.GEMINI_API_KEY),
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
