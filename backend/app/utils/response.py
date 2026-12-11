"""Helper utilities for constructing standardized API responses."""

from typing import TypeVar

from fastapi import Request

from app.core.config import get_settings
from app.core.logging import request_id_ctx
from app.schemas.response import APIResponse, ResponseMeta

T = TypeVar("T")


def success_response(
    request: Request,
    data: T,
    message: str = "Request completed successfully.",
) -> APIResponse[T]:
    """Wrap response data in the standard OoruNodi APIResponse envelope."""
    settings = get_settings()
    req_id = getattr(request.state, "request_id", None) or request_id_ctx.get("-")
    return APIResponse(
        success=True,
        message=message,
        data=data,
        meta=ResponseMeta(
            request_id=req_id,
            version=settings.APP_VERSION,
        ),
    )
