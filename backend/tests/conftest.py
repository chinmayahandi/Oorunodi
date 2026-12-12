"""Pytest fixtures for OoruNodi FastAPI backend tests."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_application


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    """Yield an isolated FastAPI TestClient without reading live external credentials."""
    for var in (
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_JWT_SECRET",
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET",
        "RESEND_API_KEY",
        "RESEND_WEBHOOK_SECRET",
        "EMAIL_TEST_RECIPIENT",
    ):
        monkeypatch.setenv(var, "")
    monkeypatch.setenv("EMAIL_WEBHOOKS_ENABLED", "false")

    get_settings.cache_clear()
    app = create_application()
    with TestClient(app) as test_client:
        yield test_client
    get_settings.cache_clear()
