"""Pytest fixtures for OoruNodi FastAPI backend tests."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
import pytest

from app.core.config import get_settings
from app.main import create_application


@pytest.fixture(autouse=True)
def _block_real_resend_calls(monkeypatch: pytest.MonkeyPatch) -> None:
    """Prevent any automated test from sending real Resend emails over the network."""

    def _blocked(*_args: object, **_kwargs: object) -> None:
        raise AssertionError("Automated tests must mock Resend and never dispatch real network emails.")

    monkeypatch.setattr("resend.Emails.send", _blocked)
    monkeypatch.setattr("resend.Emails.get", _blocked)
    monkeypatch.setattr("resend.Domains.list", _blocked)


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
        "CASHFREE_APP_ID",
        "CASHFREE_SECRET_KEY",
        "GEMINI_API_KEY",
    ):
        monkeypatch.setenv(var, "")
    monkeypatch.setenv("EMAIL_WEBHOOKS_ENABLED", "false")
    monkeypatch.setenv("ENABLE_MANUAL_TEST_EMAILS", "false")

    get_settings.cache_clear()
    app = create_application()
    with TestClient(app) as test_client:
        yield test_client
    get_settings.cache_clear()
