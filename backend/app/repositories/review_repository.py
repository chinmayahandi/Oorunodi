"""Supabase repository for booking-verified reviews, owner responses, rating aggregates, and moderation."""

from datetime import datetime, timezone
import logging
from typing import Any

from supabase import Client

from app.integrations.supabase import get_service_supabase_client

logger = logging.getLogger("oorunodi.repositories.review")


class ReviewRepository:
    """Data access layer for Phase 8 verified customer reviews and ratings."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def get_completed_bookings_for_tourist(self, user_id: str) -> list[dict[str, Any]]:
        """Fetch completed paid bookings owned by tourist_user_id."""
        return (
            self._service()
            .table("bookings")
            .select(
                "id, booking_ref, tourist_user_id, business_id, service_id, "
                "status, payment_status_snapshot, service_start_date, is_test_mode"
            )
            .eq("tourist_user_id", user_id)
            .eq("status", "completed")
            .eq("payment_status_snapshot", "captured")
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )

    def get_booking_for_review(self, booking_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("bookings")
            .select(
                "id, booking_ref, tourist_user_id, business_id, service_id, "
                "status, payment_status_snapshot, service_start_date, is_test_mode"
            )
            .eq("id", booking_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def get_review_by_booking(self, booking_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("reviews")
            .select("*")
            .eq("booking_id", booking_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def get_review_raw(self, review_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("reviews")
            .select("*")
            .eq("id", review_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def insert_review(self, row: dict[str, Any], images: list[dict[str, Any]]) -> dict[str, Any]:
        client = self._service()
        res = client.table("reviews").insert(row).execute()
        created = dict((res.data or [row])[0])
        if images:
            img_rows = [
                {
                    "review_id": created["id"],
                    "cloudinary_asset_id": img["cloudinary_asset_id"],
                    "cloudinary_public_id": img["cloudinary_public_id"],
                    "secure_url": img["secure_url"],
                    "sort_order": idx,
                }
                for idx, img in enumerate(images)
            ]
            client.table("review_images").insert(img_rows).execute()
        return created

    def update_review(self, review_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = (
            self._service()
            .table("reviews")
            .update(updates)
            .eq("id", review_id)
            .execute()
        )
        return dict((res.data or [{}])[0])

    def soft_delete_review(self, review_id: str) -> None:
        now_iso = datetime.now(timezone.utc).isoformat()
        (
            self._service()
            .table("reviews")
            .update({"deleted_at": now_iso, "is_published": False, "moderation_status": "removed"})
            .eq("id", review_id)
            .execute()
        )

    def recalculate_aggregates(self, *, service_id: str, business_id: str) -> None:
        """Recalculate average_rating & review_count on services and businesses cleanly."""
        try:
            self._service().rpc(
                "recalculate_review_aggregates",
                {"p_service_id": service_id, "p_business_id": business_id},
            ).execute()
            return
        except Exception as exc:
            logger.debug("RPC recalculate_review_aggregates fallback (%s).", type(exc).__name__)

        client = self._service()
        svc_rows = (
            client.table("reviews")
            .select("rating")
            .eq("service_id", service_id)
            .eq("is_published", True)
            .eq("moderation_status", "published")
            .is_("deleted_at", "null")
            .execute()
            .data
            or []
        )
        svc_cnt = len(svc_rows)
        svc_avg = round(sum(int(r["rating"]) for r in svc_rows) / svc_cnt, 2) if svc_cnt else 0.0
        client.table("services").update({"average_rating": svc_avg, "review_count": svc_cnt}).eq(
            "id", service_id
        ).execute()

        biz_rows = (
            client.table("reviews")
            .select("rating")
            .eq("business_id", business_id)
            .eq("is_published", True)
            .eq("moderation_status", "published")
            .is_("deleted_at", "null")
            .execute()
            .data
            or []
        )
        biz_cnt = len(biz_rows)
        biz_avg = round(sum(int(r["rating"]) for r in biz_rows) / biz_cnt, 2) if biz_cnt else 0.0
        client.table("businesses").update({"average_rating": biz_avg, "review_count": biz_cnt}).eq(
            "id", business_id
        ).execute()

    def list_reviews_raw(
        self,
        *,
        service_id: str | None = None,
        business_id: str | None = None,
        business_ids: list[str] | None = None,
        tourist_user_id: str | None = None,
        published_only: bool = True,
        moderation_status: str | None = None,
        rating: int | None = None,
    ) -> list[dict[str, Any]]:
        q = self._service().table("reviews").select("*").is_("deleted_at", "null")
        if service_id:
            q = q.eq("service_id", service_id)
        if business_id:
            q = q.eq("business_id", business_id)
        if business_ids is not None:
            if not business_ids:
                return []
            q = q.in_("business_id", business_ids)
        if tourist_user_id:
            q = q.eq("tourist_user_id", tourist_user_id)
        if published_only:
            q = q.eq("is_published", True).eq("moderation_status", "published")
        elif moderation_status:
            q = q.eq("moderation_status", moderation_status)
        if rating is not None:
            q = q.eq("rating", rating)
        return q.order("created_at", desc=True).limit(200).execute().data or []

    def upsert_business_response(
        self, *, review_id: str, business_id: str, owner_user_id: str, response_text: str
    ) -> dict[str, Any]:
        res = (
            self._service()
            .table("review_responses")
            .upsert(
                {
                    "review_id": review_id,
                    "business_id": business_id,
                    "owner_user_id": owner_user_id,
                    "response_text": response_text.strip(),
                },
                on_conflict="review_id",
            )
            .execute()
        )
        return dict((res.data or [{}])[0])

    def insert_moderation_log(self, row: dict[str, Any]) -> None:
        self._service().table("review_moderation_logs").insert(row).execute()

    def list_moderation_logs(self, review_id: str | None = None) -> list[dict[str, Any]]:
        q = self._service().table("review_moderation_logs").select("*")
        if review_id:
            q = q.eq("review_id", review_id)
        return q.order("created_at", desc=True).limit(100).execute().data or []

    def list_owned_business_ids(self, owner_user_id: str) -> list[str]:
        rows = (
            self._service()
            .table("businesses")
            .select("id")
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .execute()
            .data
            or []
        )
        return [str(r["id"]) for r in rows]

    def hydrate_reviews(self, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not rows:
            return []
        client = self._service()
        r_ids = [str(r["id"]) for r in rows]
        t_ids = list({str(r["tourist_user_id"]) for r in rows})
        s_ids = list({str(r["service_id"]) for r in rows})
        b_ids = list({str(r["business_id"]) for r in rows})
        bk_ids = list({str(r["booking_id"]) for r in rows})

        imgs = (
            client.table("review_images")
            .select("id, review_id, secure_url, sort_order")
            .in_("review_id", r_ids)
            .order("sort_order")
            .execute()
            .data
            or []
        )
        responses = (
            client.table("review_responses")
            .select("review_id, response_text, updated_at")
            .in_("review_id", r_ids)
            .execute()
            .data
            or []
        )
        profiles = (
            client.table("profiles")
            .select("id, full_name")
            .in_("id", t_ids)
            .execute()
            .data
            or []
        )
        services = (
            client.table("services")
            .select("id, title, slug")
            .in_("id", s_ids)
            .execute()
            .data
            or []
        )
        businesses = (
            client.table("businesses")
            .select("id, business_name")
            .in_("id", b_ids)
            .execute()
            .data
            or []
        )
        bookings = (
            client.table("bookings")
            .select("id, booking_ref")
            .in_("id", bk_ids)
            .execute()
            .data
            or []
        )

        imgs_by_rev: dict[str, list[dict[str, Any]]] = {}
        for im in imgs:
            imgs_by_rev.setdefault(str(im["review_id"]), []).append(dict(im))
        resp_by_rev = {str(rp["review_id"]): rp for rp in responses}
        prof_map = {str(p["id"]): str(p.get("full_name") or "Verified Traveler") for p in profiles}
        svc_map = {str(s["id"]): s for s in services}
        biz_map = {str(b["id"]): str(b.get("business_name") or "") for b in businesses}
        bk_map = {str(bk["id"]): str(bk.get("booking_ref") or "") for bk in bookings}

        hydrated: list[dict[str, Any]] = []
        for r in rows:
            rid = str(r["id"])
            svc = svc_map.get(str(r["service_id"]), {})
            resp = resp_by_rev.get(rid)
            hydrated.append(
                {
                    **r,
                    "booking_ref": bk_map.get(str(r["booking_id"])),
                    "reviewer_name": prof_map.get(str(r["tourist_user_id"]), "Verified Traveler"),
                    "business_name": biz_map.get(str(r["business_id"])),
                    "service_title": svc.get("title"),
                    "service_slug": svc.get("slug"),
                    "images": imgs_by_rev.get(rid, []),
                    "business_response": resp.get("response_text") if resp else None,
                    "business_responded_at": resp.get("updated_at") if resp else None,
                }
            )
        return hydrated

    def hydrate_bookings_meta(self, bookings: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not bookings:
            return []
        client = self._service()
        s_ids = list({str(b["service_id"]) for b in bookings})
        b_ids = list({str(b["business_id"]) for b in bookings})
        bk_ids = [str(b["id"]) for b in bookings]
        svcs = {str(s["id"]): str(s.get("title") or "") for s in (client.table("services").select("id, title").in_("id", s_ids).execute().data or [])}
        bizs = {str(b["id"]): str(b.get("business_name") or "") for b in (client.table("businesses").select("id, business_name").in_("id", b_ids).execute().data or [])}
        reviewed_ids = {
            str(r["booking_id"])
            for r in (
                client.table("reviews")
                .select("booking_id")
                .in_("booking_id", bk_ids)
                .is_("deleted_at", "null")
                .execute()
                .data
                or []
            )
        }
        return [
            {
                "booking_id": str(b["id"]),
                "booking_ref": str(b["booking_ref"]),
                "service_id": str(b["service_id"]),
                "service_title": svcs.get(str(b["service_id"]), "Booked Service"),
                "business_id": str(b["business_id"]),
                "business_name": bizs.get(str(b["business_id"]), "Partner"),
                "service_start_date": b.get("service_start_date"),
                "is_test_mode": bool(b.get("is_test_mode", True)),
                "already_reviewed": str(b["id"]) in reviewed_ids,
            }
            for b in bookings
        ]
