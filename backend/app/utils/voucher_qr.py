"""QR verification token signing, QR SVG rendering, and PDF voucher/report generation."""

from datetime import datetime, timezone
import hashlib
import hmac
import io
import secrets
from typing import Any

from fpdf import FPDF
import qrcode
import qrcode.image.svg


def format_inr(paise: int) -> str:
    """Format integer paise into clean ASCII-safe Rs. currency string for PDF/emails."""
    rupees = paise / 100
    return f"Rs. {rupees:,.2f}"


def generate_qr_token_pair(
    *,
    booking_id: str,
    booking_ref: str,
    signing_secret: str,
) -> tuple[str, str]:
    """Generate opaque signed QR token + SHA-256 digest (contains zero PII or card data)."""
    nonce = secrets.token_hex(8)
    raw_id = booking_id.replace("-", "")[:12]
    payload = f"ONQR1.{booking_ref}.{raw_id}.{nonce}"
    sig = hmac.new(
        signing_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:16]
    token = f"{payload}.{sig}"
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    return token, token_hash


def verify_qr_token_signature(token: str, signing_secret: str) -> bool:
    """Verify HMAC signature structure of a scanned QR token before DB lookup."""
    parts = (token or "").strip().split(".")
    if len(parts) != 5 or parts[0] != "ONQR1":
        return False
    payload = ".".join(parts[:4])
    expected_sig = hmac.new(
        signing_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:16]
    return hmac.compare_digest(expected_sig, parts[4])


def render_qr_svg(token_text: str) -> str:
    """Render an ISO/IEC 18004 QR code SVG string cleanly in memory."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(token_text)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue().decode("utf-8")


def _render_qr_png_bytes(token_text: str) -> bytes:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=6,
        border=2,
    )
    qr.add_data(token_text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#064E3B", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _safe_pdf_text(val: Any) -> str:
    """Keep text latin-1 compatible for standard FPDF core fonts."""
    text = "" if val is None else str(val)
    return text.encode("latin-1", "replace").decode("latin-1")


def render_booking_voucher_pdf(
    *,
    booking_ref: str,
    tourist_name: str,
    business_name: str,
    service_title: str,
    service_date_label: str,
    time_slot_label: str,
    quantity_label: str,
    payment_status: str,
    total_paise: int,
    verification_token: str,
) -> bytes:
    """Generate an official OoruNodi Booking Confirmation & QR Voucher PDF (Test Mode)."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Forest green branded header
    pdf.set_fill_color(18, 107, 69)
    pdf.rect(0, 0, 210, 32, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_xy(14, 8)
    pdf.cell(120, 8, "OoruNodi")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(14, 17)
    pdf.cell(120, 6, "Explore Local. Discover More. | oorunodi.online")

    # Test Mode Banner Badge
    pdf.set_fill_color(245, 183, 0)
    pdf.set_text_color(23, 43, 36)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_xy(150, 11)
    pdf.cell(46, 8, "TEST MODE VOUCHER", border=0, align="C", fill=True)

    pdf.set_text_color(23, 43, 36)
    pdf.set_xy(14, 40)
    pdf.set_font("Helvetica", "B", 15)
    pdf.cell(0, 8, "Booking Confirmation Voucher", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(
        0,
        6,
        _safe_pdf_text(f"Booking Reference: {booking_ref}  |  Website: https://oorunodi.online"),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(5)

    # Details Grid (left) + QR Image (right)
    start_y = pdf.get_y()
    rows = [
        ("Booking ID", booking_ref),
        ("Tourist Name", tourist_name),
        ("Verified Partner", business_name),
        ("Booked Service", service_title),
        ("Service Date(s)", service_date_label),
        ("Session / Time", time_slot_label),
        ("Guest / Quantity", quantity_label),
        ("Payment Status", f"{payment_status.upper()} (Cashfree Test Mode)"),
        ("Amount Paid", format_inr(total_paise)),
    ]
    for label, val in rows:
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(40, 7, _safe_pdf_text(label))
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(23, 43, 36)
        pdf.cell(85, 7, _safe_pdf_text(val), new_x="LMARGIN", new_y="NEXT")

    # Embed QR Code cleanly on right side
    qr_bytes = _render_qr_png_bytes(verification_token)
    pdf.image(io.BytesIO(qr_bytes), x=145, y=start_y, w=48, h=48)
    pdf.set_xy(143, start_y + 50)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(18, 107, 69)
    pdf.cell(52, 5, "Partner Check-In QR", align="C", new_x="LMARGIN", new_y="NEXT")

    pdf.set_y(max(pdf.get_y(), start_y + 62))
    pdf.ln(4)
    pdf.set_draw_color(226, 232, 240)
    pdf.line(14, pdf.get_y(), 196, pdf.get_y())
    pdf.ln(4)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.multi_cell(
        0,
        5,
        _safe_pdf_text(
            "Present this QR voucher or Booking Reference to the verified OoruNodi partner at arrival. "
            "No personal credentials are encoded inside the QR token. Issued in Cashfree Sandbox TEST MODE."
        ),
    )
    return bytes(pdf.output())


def render_payment_receipt_pdf(
    *,
    booking_ref: str,
    order_id: str,
    payment_id: str | None,
    tourist_name: str,
    tourist_email: str,
    business_name: str,
    service_title: str,
    subtotal_paise: int,
    discount_paise: int,
    tax_paise: int,
    total_paise: int,
    payment_status: str,
    paid_at: str | None,
) -> bytes:
    """Generate a Test Mode Cashfree Payment Receipt PDF."""
    pdf = FPDF()
    pdf.add_page()
    pdf.set_fill_color(6, 78, 59)
    pdf.rect(0, 0, 210, 28, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(14, 9)
    pdf.cell(120, 8, "OoruNodi - Test Payment Receipt")
    pdf.set_fill_color(245, 183, 0)
    pdf.set_text_color(23, 43, 36)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_xy(154, 9)
    pdf.cell(42, 8, "TEST MODE", align="C", fill=True)

    pdf.set_text_color(23, 43, 36)
    pdf.set_xy(14, 36)
    details = [
        ("Booking Reference", booking_ref),
        ("Cashfree Order ID", order_id),
        ("Gateway Payment ID", payment_id or "Pending Verification"),
        ("Traveler Name", tourist_name),
        ("Traveler Email", tourist_email),
        ("Partner Business", business_name),
        ("Service", service_title),
        ("Payment Status", f"{payment_status.upper()} (Sandbox)"),
        ("Paid At (UTC)", paid_at or "Not captured"),
        ("Subtotal", format_inr(subtotal_paise)),
        ("Discount", format_inr(discount_paise)),
        ("Applicable Tax", format_inr(tax_paise)),
        ("Total Amount", format_inr(total_paise)),
    ]
    for label, val in details:
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(52, 7, _safe_pdf_text(label))
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(23, 43, 36)
        pdf.cell(0, 7, _safe_pdf_text(val), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)
    pdf.set_font("Helvetica", "I", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(0, 5, "Generated by OoruNodi (oorunodi.online) - Cashfree Sandbox Test Receipt")
    return bytes(pdf.output())


def render_financial_report_pdf(
    *,
    title: str,
    period_label: str,
    summary_items: list[tuple[str, str]],
    columns: list[str],
    rows: list[dict[str, Any]],
) -> bytes:
    """Generate a clean landscape PDF financial report for administrators."""
    pdf = FPDF(orientation="L", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    pdf.set_fill_color(18, 107, 69)
    pdf.rect(0, 0, 297, 22, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_xy(12, 6)
    pdf.cell(200, 8, _safe_pdf_text(f"OoruNodi Finance — {title}"))
    pdf.set_font("Helvetica", "", 9)
    pdf.set_xy(215, 7)
    pdf.cell(70, 6, _safe_pdf_text(f"TEST MODE | {period_label}"), align="R")

    pdf.set_text_color(23, 43, 36)
    pdf.set_xy(12, 28)
    pdf.set_font("Helvetica", "B", 9)
    summary_line = "  |  ".join(f"{k}: {v}" for k, v in summary_items)
    pdf.multi_cell(0, 6, _safe_pdf_text(summary_line))
    pdf.ln(3)

    if columns:
        col_w = max(24.0, min(55.0, 273.0 / len(columns)))
        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("Helvetica", "B", 8)
        for col in columns:
            pdf.cell(col_w, 7, _safe_pdf_text(col[:22]), border=1, fill=True)
        pdf.ln()

        pdf.set_font("Helvetica", "", 8)
        for row in rows[:150]:
            for col in columns:
                pdf.cell(col_w, 6, _safe_pdf_text(str(row.get(col, ""))[:26]), border=1)
            pdf.ln()

    pdf.ln(4)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(
        0,
        5,
        _safe_pdf_text(
            f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} — oorunodi.online (Sandbox / Simulated)"
        ),
    )
    return bytes(pdf.output())
