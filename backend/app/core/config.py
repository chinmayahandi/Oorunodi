"""Centralized environment-based configuration for OoruNodi backend."""

from functools import lru_cache
from typing import Literal

from pydantic import (
    AliasChoices,
    AnyHttpUrl,
    EmailStr,
    Field,
    SecretStr,
    computed_field,
    field_validator,
    model_validator,
)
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
    ALLOWED_CORS_ORIGINS: str = Field(default="")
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

    # Transactional Email Configuration (Resend — strictly server-side)
    RESEND_API_KEY: SecretStr | None = None
    RESEND_WEBHOOK_SECRET: SecretStr | None = None
    EMAIL_PROVIDER: Literal["resend"] = "resend"
    EMAIL_WEBHOOKS_ENABLED: bool = False
    ENABLE_MANUAL_TEST_EMAILS: bool = False
    RESEND_FROM_NAME: str = Field(default="OoruNodi", min_length=1, max_length=80)
    RESEND_SENDING_DOMAIN: str = Field(default="oorunodi.online", min_length=3, max_length=255)
    EMAIL_FROM_AUTH: EmailStr = "auth@oorunodi.online"
    EMAIL_FROM_WELCOME: EmailStr = "welcome@oorunodi.online"
    EMAIL_FROM_BUSINESS: EmailStr = "business@oorunodi.online"
    EMAIL_FROM_BOOKINGS: EmailStr = "bookings@oorunodi.online"
    EMAIL_FROM_PAYMENTS: EmailStr = "payments@oorunodi.online"
    EMAIL_FROM_NOTIFICATIONS: EmailStr = "notifications@oorunodi.online"
    EMAIL_FROM_SECURITY: EmailStr = "security@oorunodi.online"
    EMAIL_ENABLED: bool = True
    EMAIL_TIMEOUT_SECONDS: float = Field(default=10.0, ge=1.0, le=60.0)
    EMAIL_MAX_RETRIES: int = Field(default=2, ge=0, le=5)
    APP_PUBLIC_URL: str = Field(default="http://localhost:3000")
    PRODUCTION_APP_URL: str = Field(default="https://oorunodi.online")
    EMAIL_BRAND_LOGO_URL: AnyHttpUrl | None = None
    EMAIL_REPLY_TO: EmailStr | None = None
    AUTH_EMAIL_PER_IP_LIMIT: int = Field(default=15, ge=1, le=500)
    AUTH_EMAIL_PER_ACCOUNT_LIMIT: int = Field(default=5, ge=1, le=100)
    AUTH_EMAIL_WINDOW_SECONDS: int = Field(default=900, ge=60, le=86400)
    CAPTCHA_ENABLED: bool = False
    TURNSTILE_SECRET_KEY: SecretStr | None = None

    # Phase 7: Cashfree Sandbox Payment, Commission & Simulated Settlement Config
    PAYMENT_PROVIDER: Literal["cashfree"] = "cashfree"
    PAYMENT_MODE: Literal["test", "sandbox", "production"] = "test"
    CASHFREE_APP_ID: SecretStr | None = None
    CASHFREE_SECRET_KEY: SecretStr | None = None
    CASHFREE_BASE_URL: AnyHttpUrl = Field(default="https://sandbox.cashfree.com/pg")
    CASHFREE_API_VERSION: str = Field(default="2025-01-01", min_length=4, max_length=32)
    CASHFREE_WEBHOOK_URL: str | None = None
    PLATFORM_COMMISSION_PERCENT: int = Field(default=10, ge=0, le=100)
    BOOKING_PAYMENT_HOLD_MINUTES: int = Field(default=30, ge=5, le=1440)
    SETTLEMENT_MODE: Literal["simulated", "easy_split_disabled"] = "simulated"

    # Phase 8: Gemini AI Configuration (Server-side only)
    RAZORPAY_KEY_ID: SecretStr | None = None
    RAZORPAY_KEY_SECRET: SecretStr | None = None
    GEMINI_API_KEY: SecretStr | None = None
    GEMINI_MODEL: str = Field(default="gemini-3.5-flash-lite", min_length=3, max_length=64)
    AI_ENABLED: bool = True
    AI_TIMEOUT_SECONDS: float = Field(default=20.0, ge=2.0, le=60.0)
    AI_MAX_OUTPUT_TOKENS: int = Field(default=1200, ge=128, le=4096)
    AI_RATE_LIMIT_PER_HOUR: int = Field(default=20, ge=1, le=200)

    @field_validator(
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_JWT_SECRET",
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET",
        "RESEND_API_KEY",
        "RESEND_WEBHOOK_SECRET",
        "EMAIL_BRAND_LOGO_URL",
        "EMAIL_REPLY_TO",
        "TURNSTILE_SECRET_KEY",
        "CASHFREE_APP_ID",
        "CASHFREE_SECRET_KEY",
        "CASHFREE_WEBHOOK_URL",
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

    @field_validator("RESEND_FROM_NAME")
    @classmethod
    def sanitize_from_name(cls, value: str) -> str:
        """Prevent email header injection in configured display name."""
        if "\r" in value or "\n" in value:
            raise ValueError("RESEND_FROM_NAME must not contain line breaks.")
        return value.strip() or "OoruNodi"

    @field_validator("RESEND_SENDING_DOMAIN")
    @classmethod
    def normalize_sending_domain(cls, value: str) -> str:
        """Normalize sending domain and reject invalid whitespace."""
        cleaned = value.strip().lower().lstrip("@")
        if not cleaned or " " in cleaned or "." not in cleaned or "\r" in cleaned or "\n" in cleaned:
            raise ValueError("RESEND_SENDING_DOMAIN must be a valid domain name.")
        return cleaned

    @field_validator("EMAIL_BRAND_LOGO_URL")
    @classmethod
    def validate_email_logo_url(cls, value: AnyHttpUrl | None) -> AnyHttpUrl | None:
        """Reject localhost or non-HTTPS URLs inside email templates."""
        if value is None:
            return None
        raw = str(value).lower()
        if not raw.startswith("https://") or "localhost" in raw or "127.0.0.1" in raw:
            raise ValueError("EMAIL_BRAND_LOGO_URL must be a public HTTPS URL (never localhost).")
        return value

    @model_validator(mode="after")
    def validate_sender_domains(self) -> "Settings":
        """Ensure sender domains match verified domain and production URLs never leak localhost."""
        expected_suffix = f"@{self.RESEND_SENDING_DOMAIN}"
        sender_fields = (
            ("EMAIL_FROM_AUTH", str(self.EMAIL_FROM_AUTH)),
            ("EMAIL_FROM_WELCOME", str(self.EMAIL_FROM_WELCOME)),
            ("EMAIL_FROM_BUSINESS", str(self.EMAIL_FROM_BUSINESS)),
            ("EMAIL_FROM_BOOKINGS", str(self.EMAIL_FROM_BOOKINGS)),
            ("EMAIL_FROM_PAYMENTS", str(self.EMAIL_FROM_PAYMENTS)),
            ("EMAIL_FROM_NOTIFICATIONS", str(self.EMAIL_FROM_NOTIFICATIONS)),
            ("EMAIL_FROM_SECURITY", str(self.EMAIL_FROM_SECURITY)),
        )
        for field_name, address in sender_fields:
            if not address.lower().endswith(expected_suffix):
                raise ValueError(
                    f"{field_name} ({address}) must belong to RESEND_SENDING_DOMAIN ({self.RESEND_SENDING_DOMAIN})."
                )
        for origin in (self.FRONTEND_URL, *(self.ALLOWED_CORS_ORIGINS.split(",") if self.ALLOWED_CORS_ORIGINS else ())):
            if origin.strip() == "*":
                raise ValueError("Wildcard '*' CORS origin is forbidden when credentials are enabled.")
        if self.APP_ENV == "production":
            if "localhost" in self.APP_PUBLIC_URL.lower() or "127.0.0.1" in self.APP_PUBLIC_URL:
                self.APP_PUBLIC_URL = self.PRODUCTION_APP_URL.rstrip("/")
            if "localhost" in self.FRONTEND_URL.lower() or "127.0.0.1" in self.FRONTEND_URL:
                self.FRONTEND_URL = self.PRODUCTION_APP_URL.rstrip("/")
        return self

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
        """Compute explicit allowed CORS origins (never wildcard '*') across dev and production."""
        candidates: list[str] = [self.FRONTEND_URL]
        if self.ALLOWED_CORS_ORIGINS:
            candidates.extend(item for item in self.ALLOWED_CORS_ORIGINS.split(","))
        if self.APP_ENV == "production":
            prod_origin = self.PRODUCTION_APP_URL.rstrip("/")
            candidates.append(prod_origin)
            if prod_origin.startswith("https://") and not prod_origin.startswith("https://www."):
                candidates.append(prod_origin.replace("https://", "https://www.", 1))
        if self.APP_ENV in ("development", "test"):
            candidates.extend(["http://localhost:3000", "http://127.0.0.1:3000"])

        origins: list[str] = []
        for raw in candidates:
            cleaned = raw.strip().rstrip("/")
            if not cleaned or cleaned == "*" or cleaned in origins:
                continue
            origins.append(cleaned)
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
    def resend_configured(self) -> bool:
        """Return True when Resend transactional email is enabled with an API key."""
        return bool(self.EMAIL_ENABLED and self.RESEND_API_KEY)

    @computed_field
    @property
    def cashfree_configured(self) -> bool:
        """Return True when Cashfree App ID and Secret Key are configured."""
        return bool(self.CASHFREE_APP_ID and self.CASHFREE_SECRET_KEY)

    @computed_field
    @property
    def integration_readiness(self) -> dict[str, bool]:
        """Report whether integration credentials are configured (never leaks values)."""
        return {
            "supabase": self.supabase_configured,
            "cloudinary": self.cloudinary_configured,
            "resend": self.resend_configured,
            "cashfree": self.cashfree_configured,
            "razorpay": bool(self.RAZORPAY_KEY_ID and self.RAZORPAY_KEY_SECRET),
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
