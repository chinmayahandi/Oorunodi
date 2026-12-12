"""HTML-escaped and plain-text OoruNodi email template renderer."""

from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
import html
from pathlib import Path
from typing import Any

from app.core.config import Settings

_TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "templates" / "emails"


@dataclass(frozen=True)
class RenderedEmail:
    """Rendered subject, HTML body, and plain-text fallback."""

    subject: str
    html: str
    text: str


@lru_cache(maxsize=16)
def _read_template(filename: str) -> str:
    path = _TEMPLATES_DIR / filename
    return path.read_text(encoding="utf-8")


def _safe_http_url(url: str, fallback: str) -> str:
    cleaned = (url or "").strip()
    if cleaned.startswith("https://") or cleaned.startswith("http://"):
        return html.escape(cleaned, quote=True)
    return html.escape(fallback, quote=True)


def _render_brand_header(settings: Settings) -> str:
    logo_url = str(settings.EMAIL_BRAND_LOGO_URL) if settings.EMAIL_BRAND_LOGO_URL else ""
    if logo_url.startswith("https://") and "localhost" not in logo_url.lower():
        escaped_logo = html.escape(logo_url, quote=True)
        return (
            '<table role="presentation" cellpadding="0" cellspacing="0" border="0">'
            "<tr>"
            '<td style="padding-right:12px; vertical-align:middle;">'
            '<div style="background-color:#FFF9EF; border:1px solid rgba(245,183,0,0.7); border-radius:10px; padding:4px; display:inline-block;">'
            f'<img src="{escaped_logo}" alt="OoruNodi — Karnataka Local Tourism" width="40" height="47" style="display:block; border:0; max-width:40px; height:auto; color:#064E3B; font-size:12px; font-weight:700;" />'
            "</div>"
            "</td>"
            '<td style="vertical-align:middle;">'
            '<div style="font-size:21px; font-weight:800; color:#FFFFFF; letter-spacing:-0.01em; line-height:1.15;">OoruNodi</div>'
            '<div style="font-size:11px; color:#F5B700; font-weight:600; letter-spacing:0.04em; margin-top:2px;">Explore Local. Discover More.</div>'
            "</td>"
            "</tr>"
            "</table>"
        )
    return (
        '<div style="font-size:21px; font-weight:800; color:#FFFFFF; letter-spacing:-0.01em; line-height:1.15;">OoruNodi</div>'
        '<div style="font-size:11px; color:#F5B700; font-weight:600; letter-spacing:0.04em; margin-top:3px;">Explore Local. Discover More.</div>'
    )


def _wrap_base_layout(
    *,
    settings: Settings,
    subject: str,
    preheader: str,
    category_badge: str,
    body_html: str,
) -> str:
    app_url = _safe_http_url(settings.APP_PUBLIC_URL, "https://oorunodi.online")
    base = _read_template("base.html")
    replacements = {
        "{{SUBJECT}}": html.escape(subject, quote=True),
        "{{PREHEADER}}": html.escape(preheader, quote=True),
        "{{BRAND_HEADER}}": _render_brand_header(settings),
        "{{CATEGORY_BADGE}}": html.escape(category_badge, quote=True),
        "{{BODY_HTML}}": body_html,
        "{{APP_URL}}": app_url,
        "{{YEAR}}": str(datetime.now(timezone.utc).year),
    }
    rendered = base
    for placeholder, val in replacements.items():
        rendered = rendered.replace(placeholder, val)
    return rendered


def render_welcome_email(
    *,
    settings: Settings,
    recipient_name: str,
    role: str,
) -> RenderedEmail:
    """Render Tourist or Business Owner welcome email (English-only, zero dev metadata)."""
    clean_name = (recipient_name or "").strip() or "Traveler"
    app_base = settings.APP_PUBLIC_URL.rstrip("/")
    login_url = f"{app_base}/login"

    if role == "business_owner":
        subject = "Welcome to OoruNodi Business"
        template_name = "welcome_business.html"
        cta_url = f"{app_base}/business"
        badge = "Partner Account"
        preheader = "Your OoruNodi Business email is verified. Sign in to view your onboarding dashboard."
        plain_intro = (
            f"Welcome to OoruNodi Business, {clean_name}!\n\n"
            "Thank you for verifying your email address and registering as a local tourism partner on OoruNodi.\n\n"
            "Next steps for business onboarding:\n"
            "- Sign in to your Business Dashboard to check your onboarding status.\n"
            "- Prepare your business registration details and service category information.\n"
            "- Note: Your account email is verified, while business verification happens separately during onboarding review.\n"
            f"- Open Business Dashboard: {cta_url}\n"
            f"- Sign In: {login_url}\n"
        )
    else:
        subject = "Welcome to OoruNodi, your journey starts here!"
        template_name = "welcome_tourist.html"
        cta_url = f"{app_base}/explore"
        badge = "Welcome"
        preheader = "Your OoruNodi email is verified. Explore Karnataka destinations and local experiences."
        plain_intro = (
            f"Welcome to OoruNodi, {clean_name}!\n\n"
            "Thank you for verifying your email address and joining OoruNodi, Karnataka's local tourism discovery platform.\n\n"
            "What you can explore:\n"
            "- Browse districts, heritage towns, Western Ghats trails, and coastal destinations across Karnataka.\n"
            "- Discover local homestays, tourist guides, traditional food, cultural events, and handicrafts.\n"
            f"- Explore Karnataka: {cta_url}\n"
            f"- Sign In: {login_url}\n"
        )

    raw_fragment = _read_template(template_name)
    body_html = (
        raw_fragment.replace("{{RECIPIENT_NAME}}", html.escape(clean_name, quote=True))
        .replace("{{CTA_URL}}", _safe_http_url(cta_url, "https://oorunodi.online"))
        .replace("{{LOGIN_URL}}", _safe_http_url(login_url, "https://oorunodi.online/login"))
    )

    full_html = _wrap_base_layout(
        settings=settings,
        subject=subject,
        preheader=preheader,
        category_badge=badge,
        body_html=body_html,
    )
    plain_text = (
        f"{plain_intro}\n"
        "— OoruNodi | Explore Local. Discover More.\n"
        "https://oorunodi.online\n"
    )
    return RenderedEmail(subject=subject, html=full_html, text=plain_text)


def render_notification_email(
    *,
    settings: Settings,
    subject: str,
    category_badge: str,
    heading: str,
    recipient_name: str,
    lead_message: str,
    details: dict[str, Any] | None = None,
    cta_label: str | None = None,
    cta_url: str | None = None,
    security_note: str | None = None,
) -> RenderedEmail:
    """Render a reusable structured notification email for operational & future phase alerts."""
    clean_name = (recipient_name or "").strip() or "Member"

    summary_html = ""
    summary_text_lines: list[str] = []
    if details:
        rows_html: list[str] = []
        for label, val in details.items():
            if val is None or str(val).strip() == "":
                continue
            esc_label = html.escape(str(label), quote=True)
            esc_val = html.escape(str(val), quote=True)
            rows_html.append(
                "<tr>"
                f'<td style="padding:8px 12px; font-size:13px; font-weight:600; color:#475569; border-bottom:1px solid #EAE2CF; width:38%;">{esc_label}</td>'
                f'<td style="padding:8px 12px; font-size:13px; font-weight:600; color:#172B24; border-bottom:1px solid #EAE2CF;">{esc_val}</td>'
                "</tr>"
            )
            summary_text_lines.append(f"- {label}: {val}")
        if rows_html:
            summary_html = (
                '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" '
                'style="background-color:#FFF9EF; border:1px solid #EAE2CF; border-radius:10px; margin:0 0 20px 0;">'
                + "".join(rows_html)
                + "</table>"
            )

    cta_html = ""
    cta_text = ""
    if cta_label and cta_url:
        safe_url = _safe_http_url(cta_url, settings.APP_PUBLIC_URL)
        esc_cta = html.escape(cta_label, quote=True)
        cta_html = (
            '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">'
            "<tr><td>"
            f'<a href="{safe_url}" class="cta-button" style="display:inline-block; background-color:#126B45; color:#FFFFFF; font-size:15px; font-weight:700; text-decoration:none; padding:12px 24px; border-radius:10px;">{esc_cta}</a>'
            "</td></tr></table>"
        )
        cta_text = f"\n{cta_label}: {cta_url}\n"

    note_html = ""
    note_text = ""
    if security_note:
        esc_note = html.escape(security_note, quote=True)
        note_html = (
            '<div style="background-color:#F8F5EE; border-left:3px solid #F5B700; padding:12px 14px; border-radius:6px; font-size:12px; line-height:1.55; color:#475569;">'
            f"{esc_note}"
            "</div>"
        )
        note_text = f"\nNote: {security_note}\n"

    raw_fragment = _read_template("notification.html")
    body_html = (
        raw_fragment.replace("{{HEADING}}", html.escape(heading, quote=True))
        .replace("{{RECIPIENT_NAME}}", html.escape(clean_name, quote=True))
        .replace("{{LEAD_MESSAGE}}", html.escape(lead_message, quote=True))
        .replace("{{SUMMARY_TABLE}}", summary_html)
        .replace("{{CTA_BLOCK}}", cta_html)
        .replace("{{SECURITY_NOTE_BLOCK}}", note_html)
    )

    full_html = _wrap_base_layout(
        settings=settings,
        subject=subject,
        preheader=lead_message[:140],
        category_badge=category_badge,
        body_html=body_html,
    )

    text_parts = [
        heading,
        "",
        f"Hello {clean_name},",
        "",
        lead_message,
    ]
    if summary_text_lines:
        text_parts.extend(["", *summary_text_lines])
    if cta_text:
        text_parts.append(cta_text.strip())
    if note_text:
        text_parts.append(note_text.strip())
    text_parts.extend(["", "— OoruNodi | Explore Local. Discover More."])

    return RenderedEmail(
        subject=subject,
        html=full_html,
        text="\n".join(text_parts),
    )
