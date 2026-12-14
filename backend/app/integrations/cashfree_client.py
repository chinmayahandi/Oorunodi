"""Official Cashfree Sandbox PG API client & future Easy Split interface."""

from abc import ABC, abstractmethod
import base64
from dataclasses import dataclass
from decimal import Decimal
import hashlib
import hmac
import logging
from typing import Any

import httpx
from fastapi import status

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException

logger = logging.getLogger("oorunodi.integrations.cashfree")


def paise_to_rupees_decimal(amount_paise: int) -> Decimal:
    """Convert integer paise cleanly to exact 2-decimal INR value."""
    return (Decimal(amount_paise) / Decimal(100)).quantize(Decimal("0.01"))


def rupees_to_paise(amount: Any) -> int:
    """Convert Cashfree decimal/numeric INR value cleanly to integer paise."""
    if amount is None:
        return 0
    dec = Decimal(str(amount)).quantize(Decimal("0.01"))
    return int(dec * 100)


class CashfreeClient:
    """Server-side HTTP client for Cashfree PG API (v2025-01-01, Sandbox/Test mode)."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    @property
    def base_url(self) -> str:
        return str(self._settings.CASHFREE_BASE_URL).rstrip("/")

    @property
    def is_configured(self) -> bool:
        return self._settings.cashfree_configured

    def _headers(self) -> dict[str, str]:
        if not self._settings.cashfree_configured:
            raise AppException(
                message="Cashfree sandbox credentials are not configured on the server.",
                code="CASHFREE_NOT_CONFIGURED",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return {
            "Content-Type": "application/json",
            "x-api-version": self._settings.CASHFREE_API_VERSION,
            "x-client-id": self._settings.CASHFREE_APP_ID.get_secret_value(),  # type: ignore[union-attr]
            "x-client-secret": self._settings.CASHFREE_SECRET_KEY.get_secret_value(),  # type: ignore[union-attr]
        }

    def _request(
        self,
        method: str,
        path: str,
        *,
        json_body: dict[str, Any] | None = None,
    ) -> Any:
        url = f"{self.base_url}{path}"
        headers = self._headers()
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.request(method, url, headers=headers, json=json_body)
        except httpx.TimeoutException as exc:
            logger.warning("Cashfree API timeout on %s %s", method, path)
            raise AppException(
                message="Payment gateway timed out. Please check payment status shortly.",
                code="CASHFREE_TIMEOUT",
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("Cashfree HTTP transport failure on %s %s (%s)", method, path, type(exc).__name__)
            raise AppException(
                message="Unable to reach Cashfree payment gateway right now.",
                code="CASHFREE_UNREACHABLE",
                status_code=status.HTTP_502_BAD_GATEWAY,
            ) from exc

        try:
            payload = resp.json()
        except Exception:
            payload = {"raw_text": resp.text[:300]}

        if resp.status_code >= 400:
            err_msg = (
                payload.get("message") if isinstance(payload, dict) else None
            ) or f"Cashfree gateway returned HTTP {resp.status_code}."
            logger.warning("Cashfree error HTTP %s on %s %s: %s", resp.status_code, method, path, err_msg)
            raise AppException(
                message=str(err_msg),
                code="CASHFREE_GATEWAY_ERROR",
                status_code=status.HTTP_502_BAD_GATEWAY,
            )
        return payload

    def create_order(
        self,
        *,
        order_id: str,
        amount_paise: int,
        customer_id: str,
        customer_name: str,
        customer_email: str,
        customer_phone: str,
        return_url: str,
        order_note: str,
    ) -> dict[str, Any]:
        """Create a Cashfree PG order using strictly server-computed INR amount."""
        amount_rupees = float(paise_to_rupees_decimal(amount_paise))
        clean_phone = "".join(ch for ch in (customer_phone or "") if ch.isdigit())[-10:]
        if len(clean_phone) != 10:
            clean_phone = "9999999999"

        body: dict[str, Any] = {
            "order_id": order_id,
            "order_amount": amount_rupees,
            "order_currency": "INR",
            "customer_details": {
                "customer_id": customer_id[:48],
                "customer_name": (customer_name or "OoruNodi Traveler")[:100],
                "customer_email": customer_email[:100],
                "customer_phone": clean_phone,
            },
            "order_meta": {
                "return_url": return_url,
            },
            "order_note": order_note[:240],
        }
        if self._settings.CASHFREE_WEBHOOK_URL:
            body["order_meta"]["notify_url"] = self._settings.CASHFREE_WEBHOOK_URL

        data = self._request("POST", "/orders", json_body=body)
        if not isinstance(data, dict) or not data.get("payment_session_id"):
            raise AppException(
                message="Cashfree did not return a payment session ID.",
                code="CASHFREE_INVALID_RESPONSE",
                status_code=status.HTTP_502_BAD_GATEWAY,
            )
        return data

    def get_order(self, order_id: str) -> dict[str, Any]:
        data = self._request("GET", f"/orders/{order_id}")
        return dict(data) if isinstance(data, dict) else {}

    def get_order_payments(self, order_id: str) -> list[dict[str, Any]]:
        data = self._request("GET", f"/orders/{order_id}/payments")
        if isinstance(data, list):
            return [dict(item) for item in data]
        if isinstance(data, dict) and isinstance(data.get("payments"), list):
            return [dict(item) for item in data["payments"]]
        return []

    def create_refund(
        self,
        *,
        order_id: str,
        refund_id: str,
        refund_amount_paise: int,
        refund_note: str,
    ) -> dict[str, Any]:
        refund_amount = float(paise_to_rupees_decimal(refund_amount_paise))
        body = {
            "refund_amount": refund_amount,
            "refund_id": refund_id,
            "refund_note": (refund_note or "OoruNodi booking cancellation refund")[:240],
            "refund_speed": "STANDARD",
        }
        data = self._request("POST", f"/orders/{order_id}/refunds", json_body=body)
        return dict(data) if isinstance(data, dict) else {}

    def get_refund(self, *, order_id: str, refund_id: str) -> dict[str, Any]:
        data = self._request("GET", f"/orders/{order_id}/refunds/{refund_id}")
        return dict(data) if isinstance(data, dict) else {}

    def verify_webhook_signature(
        self,
        *,
        raw_body: bytes,
        signature: str | None,
        timestamp: str | None,
    ) -> bool:
        """Verify Cashfree webhook HMAC-SHA256 Base64(timestamp + raw_body)."""
        if not signature or not timestamp or not self._settings.CASHFREE_SECRET_KEY:
            return False
        secret = self._settings.CASHFREE_SECRET_KEY.get_secret_value().encode("utf-8")
        signed_payload = timestamp.encode("utf-8") + raw_body
        digest = hmac.new(secret, signed_payload, hashlib.sha256).digest()
        expected = base64.b64encode(digest).decode("ascii")
        return hmac.compare_digest(expected, signature.strip())


# ---------------------------------------------------------------------------
# Settlement Provider Interface (Simulated in Phase 7; Easy Split Ready)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SettlementExecutionResult:
    """Result returned by a settlement execution adapter."""

    provider_mode: str
    status: str
    reference_note: str
    is_simulated: bool


class SettlementProvider(ABC):
    """Abstract interface for future Cashfree Easy Split integration."""

    @abstractmethod
    def execute_settlement(
        self,
        *,
        settlement_ref: str,
        business_id: str,
        net_settlement_paise: int,
    ) -> SettlementExecutionResult:
        """Settle eligible business earnings."""


class SimulatedSettlementProvider(SettlementProvider):
    """Test-mode ledger-only settlement provider (never performs real bank transfers)."""

    def execute_settlement(
        self,
        *,
        settlement_ref: str,
        business_id: str,
        net_settlement_paise: int,
    ) -> SettlementExecutionResult:
        return SettlementExecutionResult(
            provider_mode="simulated",
            status="simulated_completed",
            reference_note=(
                f"TEST MODE / SIMULATED SETTLEMENT recorded for {settlement_ref} "
                f"(no real bank transfer performed)."
            ),
            is_simulated=True,
        )
