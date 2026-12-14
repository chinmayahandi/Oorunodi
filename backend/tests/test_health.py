"""Tests for root, health check, CORS, and OpenAPI documentation endpoints."""

from fastapi.testclient import TestClient


def test_root_endpoint(client: TestClient) -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert "X-Request-ID" in response.headers

    payload = response.json()
    assert payload["success"] is True
    assert payload["data"]["name"] == "OoruNodi"
    assert payload["data"]["region_scope"] == "Karnataka, India"
    assert payload["data"]["api_v1_prefix"] == "/api/v1"
    assert payload["data"]["health_url"] == "/api/v1/health"
    assert payload["meta"]["request_id"] == response.headers["X-Request-ID"]


def test_v1_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert "X-Request-ID" in response.headers

    payload = response.json()
    assert payload["success"] is True
    assert payload["message"] == "OoruNodi API is healthy."
    assert payload["data"]["status"] == "healthy"
    assert payload["data"]["service"] == "OoruNodi"
    assert payload["data"]["uptime_seconds"] >= 0
    assert payload["data"]["integrations_configured"] == {
        "supabase": False,
        "cloudinary": False,
        "resend": False,
        "cashfree": False,
        "razorpay": False,
        "gemini": False,
    }


def test_root_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "healthy"


def test_swagger_docs_and_openapi_schema(client: TestClient) -> None:
    docs_response = client.get("/docs")
    assert docs_response.status_code == 200

    openapi_response = client.get("/openapi.json")
    assert openapi_response.status_code == 200
    schema = openapi_response.json()
    assert "/api/v1/health" in schema["paths"]


def test_cors_allows_frontend_origin(client: TestClient) -> None:
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_production_cors_supports_custom_and_vercel_origins_without_wildcards(
    monkeypatch,
) -> None:
    import pytest
    from fastapi.testclient import TestClient

    from app.core.config import Settings, get_settings
    from app.main import create_application

    with pytest.raises(ValueError, match="Wildcard"):
        Settings(APP_ENV="production", ALLOWED_CORS_ORIGINS="*")

    prod_cfg = Settings(
        APP_ENV="production",
        FRONTEND_URL="https://oorunodi.online",
        ALLOWED_CORS_ORIGINS="https://oorunodi-preview.vercel.app",
    )
    assert prod_cfg.APP_PUBLIC_URL == "https://oorunodi.online"
    assert prod_cfg.cors_origins == [
        "https://oorunodi.online",
        "https://oorunodi-preview.vercel.app",
        "https://www.oorunodi.online",
    ]
    assert "*" not in prod_cfg.cors_origins

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("FRONTEND_URL", "https://oorunodi.online")
    monkeypatch.setenv("ALLOWED_CORS_ORIGINS", "https://oorunodi-preview.vercel.app")
    get_settings.cache_clear()
    try:
        with TestClient(create_application()) as prod_client:
            for origin in (
                "https://oorunodi.online",
                "https://www.oorunodi.online",
                "https://oorunodi-preview.vercel.app",
                "https://oorunodi-git-main-demo.vercel.app",
            ):
                preflight = prod_client.options(
                    "/api/v1/auth/me",
                    headers={
                        "Origin": origin,
                        "Access-Control-Request-Method": "GET",
                        "Access-Control-Request-Headers": "Authorization,Content-Type",
                    },
                )
                assert preflight.status_code == 200
                assert preflight.headers.get("access-control-allow-origin") == origin
                assert preflight.headers.get("access-control-allow-credentials") == "true"

            disallowed = prod_client.options(
                "/api/v1/auth/me",
                headers={
                    "Origin": "https://untrusted.example.com",
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert disallowed.status_code == 400
            assert "access-control-allow-origin" not in disallowed.headers
    finally:
        get_settings.cache_clear()
