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
