"""Pytest fixtures for OoruNodi FastAPI backend tests."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_application


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    """Yield a FastAPI TestClient using fresh application settings."""
    get_settings.cache_clear()
    app = create_application()
    with TestClient(app) as test_client:
        yield test_client
    get_settings.cache_clear()
