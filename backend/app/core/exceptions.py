"""Global exception handling and safe error serialization."""

import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
import httpx
from postgrest.exceptions import APIError as PostgrestAPIError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import Settings
from app.core.logging import request_id_ctx
from app.schemas.response import ErrorDetail, ErrorResponse, ResponseMeta

logger = logging.getLogger("oorunodi.exceptions")


class AppException(Exception):
    """Base application exception for controlled domain/HTTP error responses."""

    def __init__(
        self,
        message: str,
        code: str = "APPLICATION_ERROR",
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: Any | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details


def _build_error_response(
    request: Request,
    settings: Settings,
    status_code: int,
    code: str,
    message: str,
    details: Any | None = None,
) -> JSONResponse:
    req_id = getattr(request.state, "request_id", None) or request_id_ctx.get("-")
    safe_details = None if settings.is_production else details

    body = ErrorResponse(
        success=False,
        error=ErrorDetail(
            code=code,
            message=message,
            details=safe_details,
        ),
        meta=ResponseMeta(
            request_id=req_id,
            version=settings.APP_VERSION,
        ),
    )
    return JSONResponse(
        status_code=status_code,
        content=body.model_dump(mode="json"),
        headers={"X-Request-ID": req_id},
    )


def register_exception_handlers(app: FastAPI, settings: Settings) -> None:
    """Register global FastAPI exception handlers."""

    @app.exception_handler(AppException)
    async def handle_app_exception(request: Request, exc: AppException) -> JSONResponse:
        logger.warning("Handled AppException (%s): %s", exc.code, exc.message)
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            details=exc.details,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        sanitized_errors = [
            {
                "loc": list(err.get("loc", ())),
                "msg": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        logger.warning("Request validation error on %s", request.url.path)
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
            message="Request validation failed.",
            details=sanitized_errors,
        )

    @app.exception_handler(StarletteHTTPException)
    @app.exception_handler(HTTPException)
    async def handle_http_exception(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code_map = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "METHOD_NOT_ALLOWED",
            429: "RATE_LIMITED",
        }
        error_code = code_map.get(exc.status_code, f"HTTP_{exc.status_code}")
        message = (
            exc.detail
            if isinstance(exc.detail, str)
            else "The requested operation could not be completed."
        )
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=exc.status_code,
            code=error_code,
            message=message,
        )

    @app.exception_handler(PostgrestAPIError)
    async def handle_postgrest_error(
        request: Request, exc: PostgrestAPIError
    ) -> JSONResponse:
        raw = exc.json() if callable(getattr(exc, "json", None)) else {}
        if not isinstance(raw, dict):
            raw = {}
        pg_code = str(getattr(exc, "code", None) or raw.get("code") or "")
        pg_msg = str(getattr(exc, "message", None) or raw.get("message") or str(exc))
        logger.error(
            "Database PostgREST error (%s) on %s %s: %s",
            pg_code or "unknown",
            request.method,
            request.url.path,
            pg_msg,
        )
        if pg_code in {"PGRST202", "PGRST204", "PGRST205", "42P01", "42703"}:
            return _build_error_response(
                request=request,
                settings=settings,
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="DATABASE_MIGRATION_PENDING",
                message=(
                    "Database schema update is pending in Supabase. Apply migration "
                    "202612120013_phase4_business_registration_and_verification.sql in the "
                    "Supabase SQL Editor and try again."
                ),
                details={"pg_code": pg_code} if not settings.is_production else None,
            )
        if pg_code == "23505":
            return _build_error_response(
                request=request,
                settings=settings,
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_RESOURCE",
                message="A conflicting record already exists.",
            )
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="DATABASE_UNAVAILABLE",
            message="OoruNodi is temporarily unavailable. Please try again shortly.",
            details={"pg_code": pg_code} if not settings.is_production and pg_code else None,
        )

    @app.exception_handler(httpx.TimeoutException)
    async def handle_upstream_timeout(
        request: Request, exc: httpx.TimeoutException
    ) -> JSONResponse:
        logger.warning("Upstream request timeout (%s) on %s %s", type(exc).__name__, request.method, request.url.path)
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            code="REQUEST_TIMEOUT",
            message="Your connection is taking longer than expected. Please try again.",
        )

    @app.exception_handler(httpx.TransportError)
    async def handle_upstream_transport_error(
        request: Request, exc: httpx.TransportError
    ) -> JSONResponse:
        logger.warning("Upstream transport failure (%s) on %s %s", type(exc).__name__, request.method, request.url.path)
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="DATABASE_UNAVAILABLE",
            message="OoruNodi is temporarily unavailable. Please try again shortly.",
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_exception(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception("Unhandled server exception on %s %s", request.method, request.url.path)
        details = None if settings.is_production else {"type": type(exc).__name__}
        return _build_error_response(
            request=request,
            settings=settings,
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            code="INTERNAL_SERVER_ERROR",
            message="Something went wrong. Please try again.",
            details=details,
        )
