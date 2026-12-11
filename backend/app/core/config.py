"""Centralized environment-based configuration for OoruNodi backend."""

from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, AnyHttpUrl, Field, SecretStr, computed_field, field_validator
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
    APP_VERSION: str = Field(default="0.2.0", min_length=1)
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = True
    FRONTEND_URL: str = Field(default="http://localhost:3000")
    API_V1_PREFIX: str = Field(default="/api/v1")
    LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    DB_TIMEOUT_SECONDS: float = Field(default=10.0, gt=0.5, le=60.0)

    # Supabase Configuration (supports publishable key or legacy anon key)
    SUPABASE_URL: AnyHttpUrl | None = None
    SUPABASE_PUBLISHABLE_KEY: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY"),
    )
    SUPABASE_SERVICE_ROLE_KEY: SecretStr | None = None
    SUPABASE_JWT_SECRET: SecretStr | None = None

    # Cloudinary Configuration (server-side API secrets)
    CLOUDINARY_CLOUD_NAME: str | None = None
    CLOUDINARY_API_KEY: SecretStr | None = None
    CLOUDINARY_API_SECRET: SecretStr | None = None
    CLOUDINARY_ROOT_FOLDER: str = Field(default="oorunodi", min_length=1)

    # Upload Size Limits (MB)
    MAX_PROFILE_IMAGE_SIZE_MB: int = Field(default=5, ge=1, le=25)
    MAX_SERVICE_IMAGE_SIZE_MB: int = Field(default=10, ge=1, le=50)
    MAX_DOCUMENT_SIZE_MB: int = Field(default=10, ge=1, le=25)

    # Future Phase Integration Placeholders (unused in Phase 2)
    RAZORPAY_KEY_ID: SecretStr | None = None
    RAZORPAY_KEY_SECRET: SecretStr | None = None
    GEMINI_API_KEY: SecretStr | None = None

    @field_validator(
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_JWT_SECRET",
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET",
        "RAZORPAY_KEY_ID",
        "RAZORPAY_KEY_SECRET",
        "GEMINI_API_KEY",
        mode="before",
    )
    @classmethod
    def empty_string_to_none(cls, value: object) -> object:
        """Treat empty string env values as unset None."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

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

    @field_validator("CLOUDINARY_ROOT_FOLDER")
    @classmethod
    def sanitize_root_folder(cls, value: str) -> str:
        """Ensure Cloudinary root folder is clean and slash-free."""
        return value.strip().strip("/") or "oorunodi"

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
    def supabase_configured(self) -> bool:
        """Return True when required Supabase server settings are present."""
        return bool(
            self.SUPABASE_URL
            and self.SUPABASE_PUBLISHABLE_KEY
            and self.SUPABASE_SERVICE_ROLE_KEY
        )

    @computed_field
    @property
    def cloudinary_configured(self) -> bool:
        """Return True when required Cloudinary server settings are present."""
        return bool(
            self.CLOUDINARY_CLOUD_NAME
            and self.CLOUDINARY_API_KEY
            and self.CLOUDINARY_API_SECRET
        )

    @computed_field
    @property
    def integration_readiness(self) -> dict[str, bool]:
        """Report whether integration credentials are configured (never leaks values)."""
        return {
            "supabase": self.supabase_configured,
            "cloudinary": self.cloudinary_configured,
            "razorpay": bool(self.RAZORPAY_KEY_ID and self.RAZORPAY_KEY_SECRET),
            "gemini": bool(self.GEMINI_API_KEY),
        }

    def missing_phase2_variables(self) -> list[str]:
        """Return names of unset Phase 2 integration variables without exposing secrets."""
        missing: list[str] = []
        if not self.SUPABASE_URL:
            missing.append("SUPABASE_URL")
        if not self.SUPABASE_PUBLISHABLE_KEY:
            missing.append("SUPABASE_PUBLISHABLE_KEY")
        if not self.SUPABASE_SERVICE_ROLE_KEY:
            missing.append("SUPABASE_SERVICE_ROLE_KEY")
        if not self.CLOUDINARY_CLOUD_NAME:
            missing.append("CLOUDINARY_CLOUD_NAME")
        if not self.CLOUDINARY_API_KEY:
            missing.append("CLOUDINARY_API_KEY")
        if not self.CLOUDINARY_API_SECRET:
            missing.append("CLOUDINARY_API_SECRET")
        return missing


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
