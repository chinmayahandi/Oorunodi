"""Tests for global exception handling and configuration validation."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.exceptions import AppException
from app.main import create_application


def test_not_found_returns_standardized_error(client: TestClient) -> None:
    response = client.get("/api/v1/nonexistent-route", headers={"X-Request-ID": "req-404-test"})
    assert response.status_code == 404
    assert response.headers["X-Request-ID"] == "req-404-test"

    payload = response.json()
    assert payload["success"] is False
    assert payload["error"]["code"] == "NOT_FOUND"
    assert payload["meta"]["request_id"] == "req-404-test"


def test_unhandled_exception_sanitized_in_production(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DEBUG", "false")
    get_settings.cache_clear()

    app = create_application()

    @app.get("/_test-boom")
    async def _boom() -> None:
        raise RuntimeError("sensitive internal connection string secret")

    @app.get("/_test-app-error")
    async def _app_error() -> None:
        raise AppException(
            message="Controlled validation issue",
            code="CONTROLLED_ERROR",
            status_code=400,
            details={"secret_field": "hidden-in-prod"},
        )

    with TestClient(app, raise_server_exceptions=False) as prod_client:
        boom_res = prod_client.get("/_test-boom")
        assert boom_res.status_code == 500
        boom_json = boom_res.json()
        assert boom_json["success"] is False
        assert boom_json["error"]["code"] == "INTERNAL_SERVER_ERROR"
        assert boom_json["error"]["details"] is None
        assert "sensitive" not in boom_res.text

        app_err_res = prod_client.get("/_test-app-error")
        assert app_err_res.status_code == 400
        assert app_err_res.json()["error"]["details"] is None

        # Swagger docs disabled in production
        assert prod_client.get("/docs").status_code == 404

    get_settings.cache_clear()
