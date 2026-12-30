"""PostgreSQL repository for Phase 5 services, category details, pricing, availability & moderation."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import re
from typing import Any
import uuid

from supabase import Client

from app.integrations.supabase import get_service_supabase_client
from app.repositories.public_repository import CATEGORY_DETAIL_TABLE_MAP
from app.schemas.service import compute_discount_percent


def _slugify_service(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.strip().lower()).strip("-")[:60] or "service"
    return f"{base}-{uuid.uuid4().hex[:6]}"


def _format_availability_summary(
    schedule: dict[str, Any] | None,
    blocked_count: int,
) -> str:
    if not schedule:
        return "Schedule not configured"
    if schedule.get("is_temporarily_unavailable"):
        return "Temporarily unavailable"
    mode = str(schedule.get("availability_mode") or "")
    cap = int(schedule.get("default_capacity") or 0)
    weekdays = schedule.get("available_weekdays") or []
    days_text = "Daily" if len(weekdays) == 7 else f"{len(weekdays)} days/wk"
    if mode == "room_inventory":
        base = f"{cap} room{'s' if cap == 1 else ''} · {days_text}"
    elif mode == "vehicle_inventory":
        base = f"{cap} vehicle{'s' if cap == 1 else ''} · {days_text}"
    elif mode == "product_stock":
        base = f"{cap} in stock"
    elif mode == "date_time_slots":
        slots = len(schedule.get("time_slots") or [])
        base = f"{slots} slot{'s' if slots != 1 else ''} · Max {cap}"
    else:
        base = f"Cap {cap} · {days_text}"
    if blocked_count > 0:
        return f"{base} ({blocked_count} blocked date{'s' if blocked_count != 1 else ''})"
    return base


class ServiceRepository:
    """Data access layer for Phase 5 services, pricing tiers, seasonal pricing, schedules, and moderation."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def get_eligible_owner_contexts(self, owner_user_id: str) -> list[dict[str, Any]]:
        """Return approved & published businesses owned by user with their approved categories."""
        client = self._service()
        biz_rows = (
            client.table("businesses")
            .select("id, business_name, registration_ref, district_id, locality, verification_status, publication_status")
            .eq("owner_user_id", owner_user_id)
            .eq("verification_status", "approved")
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        if not biz_rows:
            return []

        biz_ids = [str(b["id"]) for b in biz_rows]
        dist_ids = list({str(b["district_id"]) for b in biz_rows if b.get("district_id")})

        with ThreadPoolExecutor(max_workers=3) as pool:
            f_cats = pool.submit(
                lambda: client.table("business_categories")
                .select("id, slug, name")
                .eq("is_active", True)
                .order("display_order")
                .execute()
                .data
                or []
            )
            f_maps = pool.submit(
                lambda: client.table("business_category_mappings")
                .select("business_id, category_id, verification_status")
                .in_("business_id", biz_ids)
                .eq("verification_status", "approved")
                .execute()
                .data
                or []
            )
            f_dists = (
                pool.submit(
                    lambda: client.table("districts")
                    .select("id, name")
                    .in_("id", dist_ids)
                    .execute()
                    .data
                    or []
                )
                if dist_ids
                else None
            )
            cats = f_cats.result()
            maps = f_maps.result()
            dists = f_dists.result() if f_dists else []

        cat_lookup = {str(c["id"]): dict(c) for c in cats}
        dist_lookup = {str(d["id"]): str(d["name"]) for d in dists}
        cats_by_biz: dict[str, list[dict[str, str]]] = {}
        for m in maps:
            c = cat_lookup.get(str(m["category_id"]))
            if c:
                cats_by_biz.setdefault(str(m["business_id"]), []).append(
                    {"category_id": str(c["id"]), "category_slug": str(c["slug"]), "category_name": str(c["name"])}
                )

        out: list[dict[str, Any]] = []
        for b in biz_rows:
            bid = str(b["id"])
            approved_cats = cats_by_biz.get(bid, [])
            if not approved_cats:
                continue
            out.append(
                {
                    "business_id": bid,
                    "business_name": str(b["business_name"]),
                    "registration_ref": str(b["registration_ref"]),
                    "district_id": str(b["district_id"]) if b.get("district_id") else None,
                    "district_name": dist_lookup.get(str(b.get("district_id") or "")),
                    "locality": b.get("locality"),
                    "approved_categories": approved_cats,
                }
            )
        return out

    def get_business_category_eligibility(
        self, *, business_id: str, category_slug: str
    ) -> dict[str, Any] | None:
        client = self._service()
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_biz = pool.submit(
                lambda: client.table("businesses")
                .select(
                    "id, owner_user_id, business_name, slug, district_id, locality, "
                    "verification_status, application_status, publication_status"
                )
                .eq("id", business_id)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
                .data
                or []
            )
            f_cat = pool.submit(
                lambda: client.table("business_categories")
                .select("id, slug, name, is_active")
                .eq("slug", category_slug.strip().lower())
                .eq("is_active", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            biz_rows = f_biz.result()
            cat_rows = f_cat.result()

        if not biz_rows or not cat_rows:
            return None
        biz = dict(biz_rows[0])
        cat = dict(cat_rows[0])
        map_rows = (
            client.table("business_category_mappings")
            .select("id, verification_status")
            .eq("business_id", business_id)
            .eq("category_id", str(cat["id"]))
            .limit(1)
            .execute()
            .data
            or []
        )
        mapping = dict(map_rows[0]) if map_rows else None
        return {
            "business": biz,
            "category": cat,
            "category_verification_status": str(mapping["verification_status"]) if mapping else None,
        }

    def check_duplicate_service_title(
        self, *, business_id: str, category_id: str, title: str, exclude_service_id: str | None = None
    ) -> bool:
        query = (
            self._service()
            .table("services")
            .select("id, title")
            .eq("business_id", business_id)
            .eq("category_id", category_id)
            .is_("deleted_at", "null")
        )
        rows = query.execute().data or []
        norm = title.strip().lower()
        for r in rows:
            if exclude_service_id and str(r["id"]) == exclude_service_id:
                continue
            if str(r.get("title") or "").strip().lower() == norm:
                return True
        return False

    def create_service(
        self,
        *,
        business_id: str,
        category_id: str,
        category_slug: str,
        service_data: dict[str, Any],
        category_details: dict[str, Any],
        pricing_rows: list[dict[str, Any]],
        seasonal_rows: list[dict[str, Any]],
        schedule_data: dict[str, Any] | None,
        override_rows: list[dict[str, Any]],
    ) -> str:
        client = self._service()
        slug = _slugify_service(str(service_data["title"]))
        insert_payload = {
            "business_id": business_id,
            "category_id": category_id,
            "category_slug": category_slug,
            "slug": slug,
            "publication_status": "draft",
            "is_active": True,
            **service_data,
        }
        res = client.table("services").insert(insert_payload).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Failed to create service record.")
        service_id = str(rows[0]["id"])

        detail_table = CATEGORY_DETAIL_TABLE_MAP.get(category_slug)
        if detail_table and category_details:
            client.table(detail_table).upsert(
                {"service_id": service_id, "category_slug": category_slug, **category_details},
                on_conflict="service_id",
            ).execute()

        if pricing_rows or seasonal_rows:
            self.replace_service_pricing(
                service_id=service_id,
                pricing_rows=pricing_rows,
                seasonal_rows=seasonal_rows,
            )

        if schedule_data is not None:
            self.replace_service_availability(
                service_id=service_id,
                schedule_data=schedule_data,
                override_rows=override_rows,
            )
        return service_id

    def update_service_core_and_details(
        self,
        *,
        service_id: str,
        category_slug: str,
        core_patch: dict[str, Any],
        category_details: dict[str, Any] | None,
    ) -> None:
        client = self._service()
        if core_patch:
            client.table("services").update(core_patch).eq("id", service_id).execute()

        if category_details is not None:
            detail_table = CATEGORY_DETAIL_TABLE_MAP.get(category_slug)
            if detail_table:
                client.table(detail_table).upsert(
                    {"service_id": service_id, "category_slug": category_slug, **category_details},
                    on_conflict="service_id",
                ).execute()

    def replace_service_pricing(
        self,
        *,
        service_id: str,
        pricing_rows: list[dict[str, Any]],
        seasonal_rows: list[dict[str, Any]],
    ) -> None:
        client = self._service()
        # Deactivate existing active pricing rows cleanly (preserves historical references if any)
        client.table("service_pricing").update({"is_active": False}).eq("service_id", service_id).execute()
        if pricing_rows:
            payload = [{"service_id": service_id, "currency": "INR", **r} for r in pricing_rows]
            client.table("service_pricing").insert(payload).execute()

        client.table("service_seasonal_pricing").update({"is_active": False}).eq(
            "service_id", service_id
        ).execute()
        if seasonal_rows:
            s_payload = [{"service_id": service_id, **r} for r in seasonal_rows]
            client.table("service_seasonal_pricing").insert(s_payload).execute()

    def list_reserved_date_rows(self, service_id: str) -> list[dict[str, Any]]:
        """Return dates that currently hold active reserved capacity for overbooking protection."""
        return (
            self._service()
            .table("service_availability")
            .select("id, available_date, total_capacity, reserved_capacity, is_blocked")
            .eq("service_id", service_id)
            .gt("reserved_capacity", 0)
            .execute()
            .data
            or []
        )

    def manage_service_images(
        self,
        *,
        service_id: str,
        cover_image_id: str | None = None,
        ordered_image_ids: list[str] | None = None,
        remove_image_id: str | None = None,
    ) -> None:
        """Reorder photos, select cover photo, or deactivate an unused image cleanly."""
        client = self._service()
        if remove_image_id:
            client.table("service_images").update({"is_active": False, "is_primary": False}).eq(
                "id", remove_image_id
            ).eq("service_id", service_id).execute()

        if cover_image_id:
            client.table("service_images").update(
                {"is_primary": False, "image_role": "gallery"}
            ).eq("service_id", service_id).eq("is_active", True).execute()
            client.table("service_images").update(
                {"is_primary": True, "image_role": "cover", "sort_order": 0}
            ).eq("id", cover_image_id).eq("service_id", service_id).eq("is_active", True).execute()

        if ordered_image_ids:
            for idx, img_id in enumerate(ordered_image_ids):
                client.table("service_images").update({"sort_order": idx}).eq(
                    "id", img_id
                ).eq("service_id", service_id).eq("is_active", True).execute()

    def replace_service_availability(
        self,
        *,
        service_id: str,
        schedule_data: dict[str, Any],
        override_rows: list[dict[str, Any]],
    ) -> None:
        client = self._service()
        client.table("service_availability_schedules").upsert(
            {"service_id": service_id, **schedule_data},
            on_conflict="service_id",
        ).execute()

        existing_all = (
            client.table("service_availability")
            .select("id, available_date, reserved_capacity")
            .eq("service_id", service_id)
            .execute()
            .data
            or []
        )
        reserved_by_date = {
            str(r["available_date"]): int(r.get("reserved_capacity") or 0) for r in existing_all
        }

        if override_rows:
            keep_dates = {str(r["available_date"]) for r in override_rows}
            for row in override_rows:
                d_iso = str(row["available_date"])
                client.table("service_availability").upsert(
                    {
                        "service_id": service_id,
                        **row,
                        "reserved_capacity": reserved_by_date.get(d_iso, 0),
                    },
                    on_conflict="service_id,available_date",
                ).execute()
            removable_ids = [
                str(r["id"])
                for r in existing_all
                if str(r["available_date"]) not in keep_dates and int(r.get("reserved_capacity") or 0) == 0
            ]
            if removable_ids:
                client.table("service_availability").delete().in_("id", removable_ids).execute()
        else:
            removable_ids = [
                str(r["id"]) for r in existing_all if int(r.get("reserved_capacity") or 0) == 0
            ]
            if removable_ids:
                client.table("service_availability").delete().in_("id", removable_ids).execute()

    def transition_service_status(
        self,
        *,
        service_id: str,
        prev_status: str,
        new_status: str,
        patch: dict[str, Any],
    ) -> None:
        res = (
            self._service()
            .table("services")
            .update({"publication_status": new_status, **patch})
            .eq("id", service_id)
            .eq("publication_status", prev_status)
            .execute()
        )
        if not res.data:
            raise RuntimeError("STATUS_CONFLICT")

    def record_moderation_log(
        self,
        *,
        service_id: str,
        moderator_admin_id: str,
        action: str,
        previous_status: str,
        new_status: str,
        reason: str | None,
    ) -> None:
        self._service().table("service_moderation_logs").insert(
            {
                "service_id": service_id,
                "moderator_admin_id": moderator_admin_id,
                "action": action,
                "previous_status": previous_status,
                "new_status": new_status,
                "reason": reason,
            }
        ).execute()

    def get_service_bundle(self, service_id: str) -> dict[str, Any] | None:
        client = self._service()
        rows = (
            client.table("services")
            .select("*")
            .eq("id", service_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            return None
        svc = dict(rows[0])
        cat_slug = str(svc["category_slug"])
        detail_table = CATEGORY_DETAIL_TABLE_MAP.get(cat_slug)

        with ThreadPoolExecutor(max_workers=6) as pool:
            f_biz = pool.submit(
                lambda: client.table("businesses")
                .select(
                    "id, owner_user_id, business_name, slug, district_id, locality, "
                    "verification_status, publication_status"
                )
                .eq("id", str(svc["business_id"]))
                .limit(1)
                .execute()
                .data
                or []
            )
            f_cat = pool.submit(
                lambda: client.table("business_categories")
                .select("id, slug, name")
                .eq("id", str(svc["category_id"]))
                .limit(1)
                .execute()
                .data
                or []
            )
            f_map = pool.submit(
                lambda: client.table("business_category_mappings")
                .select("verification_status")
                .eq("business_id", str(svc["business_id"]))
                .eq("category_id", str(svc["category_id"]))
                .limit(1)
                .execute()
                .data
                or []
            )
            f_imgs = pool.submit(
                lambda: client.table("service_images")
                .select("id, image_role, secure_url, alt_text, is_primary, sort_order")
                .eq("service_id", service_id)
                .eq("is_active", True)
                .order("is_primary", desc=True)
                .order("sort_order")
                .execute()
                .data
                or []
            )
            f_pricing = pool.submit(
                lambda: client.table("service_pricing")
                .select("*")
                .eq("service_id", service_id)
                .eq("is_active", True)
                .order("base_amount_paise")
                .execute()
                .data
                or []
            )
            f_seasonal = pool.submit(
                lambda: client.table("service_seasonal_pricing")
                .select("*")
                .eq("service_id", service_id)
                .eq("is_active", True)
                .order("priority")
                .order("start_date")
                .execute()
                .data
                or []
            )
            f_sched = pool.submit(
                lambda: client.table("service_availability_schedules")
                .select("*")
                .eq("service_id", service_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            f_dates = pool.submit(
                lambda: client.table("service_availability")
                .select("*")
                .eq("service_id", service_id)
                .order("available_date")
                .execute()
                .data
                or []
            )
            f_mod = pool.submit(
                lambda: client.table("service_moderation_logs")
                .select("*")
                .eq("service_id", service_id)
                .order("created_at", desc=True)
                .execute()
                .data
                or []
            )
            f_detail = (
                pool.submit(
                    lambda: client.table(detail_table)
                    .select("*")
                    .eq("service_id", service_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                if detail_table
                else None
            )

            biz_rows = f_biz.result()
            cat_rows = f_cat.result()
            map_rows = f_map.result()
            imgs = f_imgs.result()
            pricing_rows = f_pricing.result()
            seasonal_rows = f_seasonal.result()
            sched_rows = f_sched.result()
            date_rows = f_dates.result()
            mod_rows = f_mod.result()
            detail_rows = f_detail.result() if f_detail else []

        biz = dict(biz_rows[0]) if biz_rows else {}
        cat = dict(cat_rows[0]) if cat_rows else {}
        mapping = dict(map_rows[0]) if map_rows else {}

        dist_id = str(svc.get("district_id") or biz.get("district_id") or "")
        dist_name = None
        if dist_id:
            d_res = (
                client.table("districts").select("name").eq("id", dist_id).limit(1).execute().data or []
            )
            dist_name = str(d_res[0]["name"]) if d_res else None

        mod_admin_ids = list({str(m["moderator_admin_id"]) for m in mod_rows if m.get("moderator_admin_id")})
        mod_names: dict[str, str] = {}
        if mod_admin_ids:
            p_rows = (
                client.table("profiles").select("id, full_name").in_("id", mod_admin_ids).execute().data
                or []
            )
            mod_names = {str(p["id"]): str(p["full_name"]) for p in p_rows}

        clean_details: dict[str, Any] = {}
        if detail_rows:
            clean_details = {
                k: v
                for k, v in detail_rows[0].items()
                if k not in ("service_id", "category_slug", "created_at", "updated_at")
            }

        pricing_out = [
            {
                "id": str(p["id"]),
                "pricing_label": str(p["pricing_label"]),
                "unit_type": str(p["unit_type"]),
                "currency": str(p.get("currency") or "INR"),
                "base_amount_paise": int(p["base_amount_paise"]),
                "discounted_amount_paise": (
                    int(p["discounted_amount_paise"])
                    if p.get("discounted_amount_paise") is not None
                    else None
                ),
                "discount_percent": compute_discount_percent(
                    int(p["base_amount_paise"]),
                    int(p["discounted_amount_paise"])
                    if p.get("discounted_amount_paise") is not None
                    else None,
                ),
                "min_participants": int(p.get("min_participants") or 1),
                "max_participants": p.get("max_participants"),
                "tax_rate_bps": int(p.get("tax_rate_bps") or 0),
                "is_active": bool(p.get("is_active", True)),
            }
            for p in pricing_rows
        ]

        seasonal_out = [
            {
                "id": str(sp["id"]),
                "season_name": str(sp["season_name"]),
                "start_date": sp["start_date"],
                "end_date": sp["end_date"],
                "price_paise": int(sp["price_paise"]),
                "discounted_amount_paise": (
                    int(sp["discounted_amount_paise"])
                    if sp.get("discounted_amount_paise") is not None
                    else None
                ),
                "discount_percent": compute_discount_percent(
                    int(sp["price_paise"]),
                    int(sp["discounted_amount_paise"])
                    if sp.get("discounted_amount_paise") is not None
                    else None,
                ),
                "priority": int(sp.get("priority") or 1),
                "is_active": bool(sp.get("is_active", True)),
            }
            for sp in seasonal_rows
        ]

        sched = dict(sched_rows[0]) if sched_rows else None
        blocked_count = sum(1 for d in date_rows if d.get("is_blocked"))
        primary_img = next((str(i["secure_url"]) for i in imgs if i.get("is_primary")), None) or (
            str(imgs[0]["secure_url"]) if imgs else None
        )
        first_price = pricing_out[0] if pricing_out else None

        return {
            "id": str(svc["id"]),
            "business_id": str(svc["business_id"]),
            "owner_user_id": str(biz.get("owner_user_id") or ""),
            "business_name": biz.get("business_name"),
            "business_slug": biz.get("slug"),
            "business_verification_status": biz.get("verification_status"),
            "business_publication_status": biz.get("publication_status"),
            "category_id": str(svc["category_id"]),
            "category_slug": cat_slug,
            "category_name": cat.get("name"),
            "category_verification_status": mapping.get("verification_status"),
            "title": str(svc["title"]),
            "slug": str(svc["slug"]),
            "summary": svc.get("summary"),
            "description": svc.get("description"),
            "district_id": dist_id or None,
            "district_name": dist_name,
            "locality": svc.get("locality") or biz.get("locality"),
            "location_label": svc.get("location_label"),
            "latitude": float(svc["latitude"]) if svc.get("latitude") is not None else None,
            "longitude": float(svc["longitude"]) if svc.get("longitude") is not None else None,
            "included_items": list(svc.get("included_items") or []),
            "excluded_items": list(svc.get("excluded_items") or []),
            "publication_status": str(svc["publication_status"]),
            "is_active": bool(svc.get("is_active", True)),
            "primary_image_url": primary_img,
            "starting_price_paise": first_price["base_amount_paise"] if first_price else None,
            "discounted_price_paise": first_price["discounted_amount_paise"] if first_price else None,
            "discount_percent": first_price["discount_percent"] if first_price else 0,
            "pricing_unit": first_price["unit_type"] if first_price else None,
            "availability_summary": _format_availability_summary(sched, blocked_count),
            "is_temporarily_unavailable": bool(sched and sched.get("is_temporarily_unavailable")),
            "moderation_reason": svc.get("moderation_reason"),
            "published_at": svc.get("published_at"),
            "archived_at": svc.get("archived_at"),
            "moderated_at": svc.get("moderated_at"),
            "created_at": svc["created_at"],
            "updated_at": svc["updated_at"],
            "category_details": clean_details,
            "images": [
                {
                    "id": str(i["id"]),
                    "image_role": str(i.get("image_role") or ("cover" if i.get("is_primary") else "gallery")),
                    "secure_url": str(i["secure_url"]),
                    "alt_text": i.get("alt_text"),
                    "is_primary": bool(i.get("is_primary", False)),
                    "sort_order": int(i.get("sort_order") or 0),
                }
                for i in imgs
            ],
            "pricing": pricing_out,
            "seasonal_pricing": seasonal_out,
            "availability_schedule": (
                {
                    "availability_mode": str(sched["availability_mode"]),
                    "timezone": str(sched.get("timezone") or "Asia/Kolkata"),
                    "available_weekdays": list(sched.get("available_weekdays") or []),
                    "operating_start_time": (
                        str(sched["operating_start_time"])[:5] if sched.get("operating_start_time") else None
                    ),
                    "operating_end_time": (
                        str(sched["operating_end_time"])[:5] if sched.get("operating_end_time") else None
                    ),
                    "time_slots": list(sched.get("time_slots") or []),
                    "default_capacity": int(sched.get("default_capacity") or 0),
                    "is_temporarily_unavailable": bool(sched.get("is_temporarily_unavailable", False)),
                    "unavailability_reason": sched.get("unavailability_reason"),
                }
                if sched
                else None
            ),
            "date_overrides": [
                {
                    "id": str(d["id"]),
                    "available_date": d["available_date"],
                    "total_capacity": int(d.get("total_capacity") or 0),
                    "reserved_capacity": int(d.get("reserved_capacity") or 0),
                    "is_blocked": bool(d.get("is_blocked", False)),
                    "start_time": str(d["start_time"])[:5] if d.get("start_time") else None,
                    "end_time": str(d["end_time"])[:5] if d.get("end_time") else None,
                    "notes": d.get("notes"),
                }
                for d in date_rows
            ],
            "moderation_logs": [
                {
                    "id": str(m["id"]),
                    "action": str(m["action"]),
                    "previous_status": str(m["previous_status"]),
                    "new_status": str(m["new_status"]),
                    "reason": m.get("reason"),
                    "moderator_name": mod_names.get(str(m["moderator_admin_id"])),
                    "created_at": m["created_at"],
                }
                for m in mod_rows
            ],
        }

    def list_services_paginated(
        self,
        *,
        owner_user_id: str | None = None,
        business_id: str | None = None,
        category_slug: str | None = None,
        publication_status: str | None = None,
        q: str | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> dict[str, Any]:
        client = self._service()
        scoped_biz_ids: list[str] | None = None
        if owner_user_id:
            owned = (
                client.table("businesses")
                .select("id")
                .eq("owner_user_id", owner_user_id)
                .is_("deleted_at", "null")
                .execute()
                .data
                or []
            )
            scoped_biz_ids = [str(b["id"]) for b in owned]
            if not scoped_biz_ids:
                return {"items": [], "total": 0, "status_counts": {}}
            if business_id:
                if business_id not in scoped_biz_ids:
                    return {"items": [], "total": 0, "status_counts": {}}
                scoped_biz_ids = [business_id]

        # Lightweight status counts query
        count_q = client.table("services").select("publication_status").is_("deleted_at", "null")
        if scoped_biz_ids is not None:
            count_q = count_q.in_("business_id", scoped_biz_ids)
        elif business_id:
            count_q = count_q.eq("business_id", business_id)
        count_rows = count_q.execute().data or []
        status_counts: dict[str, int] = {}
        for cr in count_rows:
            st = str(cr.get("publication_status") or "draft")
            status_counts[st] = status_counts.get(st, 0) + 1

        if not count_rows:
            return {"items": [], "total": 0, "status_counts": status_counts}

        query = (
            client.table("services")
            .select(
                "id, business_id, category_id, category_slug, title, slug, summary, "
                "district_id, locality, latitude, longitude, publication_status, is_active, moderation_reason, created_at, updated_at",
                count="exact",
            )
            .is_("deleted_at", "null")
        )
        if scoped_biz_ids is not None:
            query = query.in_("business_id", scoped_biz_ids)
        elif business_id:
            query = query.eq("business_id", business_id)
        if category_slug:
            query = query.eq("category_slug", category_slug.strip().lower())
        if publication_status:
            query = query.eq("publication_status", publication_status.strip().lower())
        term = (q or "").strip()
        if term:
            clean = re.sub(r"[^a-zA-Z0-9\s-]", "", term).strip()
            if clean:
                query = query.or_(f"title.ilike.%{clean}%,summary.ilike.%{clean}%,locality.ilike.%{clean}%")

        start = max(0, (page - 1) * page_size)
        res = (
            query.order("updated_at", desc=True)
            .range(start, start + page_size - 1)
            .execute()
        )
        page_rows = [dict(r) for r in (res.data or [])]
        total = int(res.count if res.count is not None else len(page_rows))
        if not page_rows:
            return {"items": [], "total": total, "status_counts": status_counts}

        svc_ids = [str(r["id"]) for r in page_rows]
        biz_ids = list({str(r["business_id"]) for r in page_rows})
        dist_ids = list({str(r["district_id"]) for r in page_rows if r.get("district_id")})

        with ThreadPoolExecutor(max_workers=6) as pool:
            f_biz = pool.submit(
                lambda: client.table("businesses")
                .select("id, business_name, slug, district_id, locality, verification_status, publication_status")
                .in_("id", biz_ids)
                .execute()
                .data
                or []
            )
            f_cats = pool.submit(
                lambda: client.table("business_categories").select("id, slug, name").execute().data or []
            )
            f_maps = pool.submit(
                lambda: client.table("business_category_mappings")
                .select("business_id, category_id, verification_status")
                .in_("business_id", biz_ids)
                .execute()
                .data
                or []
            )
            f_imgs = pool.submit(
                lambda: client.table("service_images")
                .select("service_id, secure_url, is_primary, sort_order")
                .in_("service_id", svc_ids)
                .eq("is_active", True)
                .order("is_primary", desc=True)
                .order("sort_order")
                .execute()
                .data
                or []
            )
            f_pricing = pool.submit(
                lambda: client.table("service_pricing")
                .select("service_id, unit_type, base_amount_paise, discounted_amount_paise")
                .in_("service_id", svc_ids)
                .eq("is_active", True)
                .order("base_amount_paise")
                .execute()
                .data
                or []
            )
            f_scheds = pool.submit(
                lambda: client.table("service_availability_schedules")
                .select("service_id, availability_mode, available_weekdays, time_slots, default_capacity, is_temporarily_unavailable")
                .in_("service_id", svc_ids)
                .execute()
                .data
                or []
            )
            f_blocks = pool.submit(
                lambda: client.table("service_availability")
                .select("service_id, is_blocked")
                .in_("service_id", svc_ids)
                .eq("is_blocked", True)
                .execute()
                .data
                or []
            )

            biz_map = {str(b["id"]): dict(b) for b in f_biz.result()}
            cat_map = {str(c["id"]): dict(c) for c in f_cats.result()}
            map_lookup = {
                (str(m["business_id"]), str(m["category_id"])): str(m.get("verification_status") or "")
                for m in f_maps.result()
            }
            imgs = f_imgs.result()
            pricing = f_pricing.result()
            sched_map = {str(s["service_id"]): dict(s) for s in f_scheds.result()}
            block_counts: dict[str, int] = {}
            for bl in f_blocks.result():
                sid = str(bl["service_id"])
                block_counts[sid] = block_counts.get(sid, 0) + 1

        all_dist_ids = list(
            set(dist_ids) | {str(b["district_id"]) for b in biz_map.values() if b.get("district_id")}
        )
        dist_map: dict[str, str] = {}
        if all_dist_ids:
            d_rows = client.table("districts").select("id, name").in_("id", all_dist_ids).execute().data or []
            dist_map = {str(d["id"]): str(d["name"]) for d in d_rows}

        img_by_svc: dict[str, str] = {}
        for img in imgs:
            sid = str(img["service_id"])
            if sid not in img_by_svc:
                img_by_svc[sid] = str(img["secure_url"])

        price_by_svc: dict[str, dict[str, Any]] = {}
        for p in pricing:
            sid = str(p["service_id"])
            if sid not in price_by_svc:
                price_by_svc[sid] = dict(p)

        items = []
        for r in page_rows:
            sid = str(r["id"])
            bid = str(r["business_id"])
            cid = str(r["category_id"])
            biz = biz_map.get(bid, {})
            cat = cat_map.get(cid, {})
            pr = price_by_svc.get(sid)
            sched = sched_map.get(sid)
            did = str(r.get("district_id") or biz.get("district_id") or "")
            base_p = int(pr["base_amount_paise"]) if pr else None
            disc_p = (
                int(pr["discounted_amount_paise"])
                if pr and pr.get("discounted_amount_paise") is not None
                else None
            )
            items.append(
                {
                    "id": sid,
                    "business_id": bid,
                    "business_name": biz.get("business_name"),
                    "business_slug": biz.get("slug"),
                    "business_verification_status": biz.get("verification_status"),
                    "business_publication_status": biz.get("publication_status"),
                    "category_id": cid,
                    "category_slug": str(r["category_slug"]),
                    "category_name": cat.get("name"),
                    "category_verification_status": map_lookup.get((bid, cid)),
                    "title": str(r["title"]),
                    "slug": str(r["slug"]),
                    "summary": r.get("summary"),
                    "district_name": dist_map.get(did),
                    "locality": r.get("locality") or biz.get("locality"),
                    "latitude": float(r["latitude"]) if r.get("latitude") is not None else None,
                    "longitude": float(r["longitude"]) if r.get("longitude") is not None else None,
                    "publication_status": str(r["publication_status"]),
                    "is_active": bool(r.get("is_active", True)),
                    "primary_image_url": img_by_svc.get(sid),
                    "starting_price_paise": base_p,
                    "discounted_price_paise": disc_p,
                    "discount_percent": compute_discount_percent(base_p or 0, disc_p) if base_p is not None else 0,
                    "pricing_unit": str(pr["unit_type"]) if pr else None,
                    "availability_summary": _format_availability_summary(sched, block_counts.get(sid, 0)),
                    "is_temporarily_unavailable": bool(sched and sched.get("is_temporarily_unavailable")),
                    "moderation_reason": r.get("moderation_reason"),
                    "created_at": r["created_at"],
                    "updated_at": r["updated_at"],
                }
            )

        return {"items": items, "total": total, "status_counts": status_counts}
