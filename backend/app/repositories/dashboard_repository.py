"""Data access layer for Phase 6 Role-Based Dashboards (Admin, Business Owner, Tourist)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import re
from typing import Any, Callable

from supabase import Client

from app.integrations.supabase import get_service_supabase_client

_SLUG_RE = re.compile(r"[^a-z0-9]+")


def _run_parallel(tasks: dict[str, Callable[[], Any]]) -> dict[str, Any]:
    """Execute independent read-only Supabase calls concurrently."""
    if len(tasks) <= 1:
        return {k: fn() for k, fn in tasks.items()}
    results: dict[str, Any] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(tasks))) as pool:
        futures = {name: pool.submit(fn) for name, fn in tasks.items()}
        for name, future in futures.items():
            results[name] = future.result()
    return results


def _slugify(value: str) -> str:
    slug = _SLUG_RE.sub("-", value.strip().lower()).strip("-")
    return slug or "karnataka-destination"


def _parse_iso_dt(raw: Any) -> datetime | None:
    if isinstance(raw, datetime):
        return raw if raw.tzinfo else raw.replace(tzinfo=timezone.utc)
    if not raw:
        return None
    text = str(raw).replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _in_date_range(raw: Any, start_date: str | None, end_date: str | None) -> bool:
    if not start_date and not end_date:
        return True
    dt = _parse_iso_dt(raw)
    if dt is None:
        return False
    day = dt.astimezone(timezone.utc).date().isoformat()
    if start_date and day < start_date:
        return False
    if end_date and day > end_date:
        return False
    return True


class DashboardRepository:
    """Efficient aggregate, catalog, report, audit, owner, and tourist favorites data access."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    # -----------------------------------------------------------------------
    # Shared Actor / Notification Helpers
    # -----------------------------------------------------------------------

    def _load_profile_map(self, user_ids: list[str]) -> dict[str, dict[str, Any]]:
        clean_ids = sorted({uid for uid in user_ids if uid})
        if not clean_ids:
            return {}
        rows = (
            self._service()
            .table("profiles")
            .select("id, full_name, email, phone, avatar_url, account_status, created_at, updated_at")
            .in_("id", clean_ids)
            .execute()
            .data
            or []
        )
        return {str(r["id"]): dict(r) for r in rows}

    def create_notification(
        self,
        *,
        user_id: str,
        notification_type: str,
        title: str,
        body: str,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        res = (
            self._service()
            .table("notifications")
            .insert(
                {
                    "user_id": user_id,
                    "notification_type": notification_type,
                    "title": title,
                    "body": body,
                    "is_read": False,
                    "metadata": metadata or {},
                }
            )
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def list_user_notifications(self, user_id: str, limit: int = 30) -> list[dict[str, Any]]:
        rows = (
            self._service()
            .table("notifications")
            .select("id, notification_type, title, body, is_read, read_at, metadata, created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
            .data
            or []
        )
        return [dict(r) for r in rows]

    def count_unread_user_notifications(self, user_id: str) -> int:
        res = (
            self._service()
            .table("notifications")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        return int(res.count or len(res.data or []))

    def mark_user_notification_read(self, *, user_id: str, notification_id: str) -> bool:
        now_iso = datetime.now(timezone.utc).isoformat()
        res = (
            self._service()
            .table("notifications")
            .update({"is_read": True, "read_at": now_iso})
            .eq("id", notification_id)
            .eq("user_id", user_id)
            .execute()
        )
        return bool(res.data)

    def mark_all_user_notifications_read(self, *, user_id: str) -> int:
        now_iso = datetime.now(timezone.utc).isoformat()
        res = (
            self._service()
            .table("notifications")
            .update({"is_read": True, "read_at": now_iso})
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        return len(res.data or [])

    # -----------------------------------------------------------------------
    # Admin Overview, Tourist Oversight, Catalog, Reports & Audit Logs
    # -----------------------------------------------------------------------

    def get_admin_overview_snapshot(self) -> dict[str, Any]:
        """Fetch raw counts and recent activities concurrently in a single pass."""
        client = self._service()
        data = _run_parallel(
            {
                "roles": lambda: (
                    client.table("user_roles")
                    .select("user_id, role")
                    .eq("is_active", True)
                    .execute()
                    .data
                    or []
                ),
                "businesses": lambda: (
                    client.table("businesses")
                    .select("id, application_status, verification_status")
                    .is_("deleted_at", "null")
                    .execute()
                    .data
                    or []
                ),
                "services": lambda: (
                    client.table("services")
                    .select("id, category_slug, publication_status")
                    .is_("deleted_at", "null")
                    .execute()
                    .data
                    or []
                ),
                "categories": lambda: (
                    client.table("business_categories")
                    .select("slug, name, display_order")
                    .order("display_order")
                    .execute()
                    .data
                    or []
                ),
                "destinations": lambda: (
                    client.table("destinations")
                    .select("id, publication_status")
                    .is_("deleted_at", "null")
                    .execute()
                    .data
                    or []
                ),
                "audit_logs": lambda: (
                    client.table("audit_logs")
                    .select(
                        "id, actor_user_id, actor_role, event_type, resource_type, resource_id, metadata, created_at"
                    )
                    .order("created_at", desc=True)
                    .limit(10)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        actor_ids = [str(row["actor_user_id"]) for row in data["audit_logs"] if row.get("actor_user_id")]
        data["actor_profiles"] = self._load_profile_map(actor_ids)
        return data

    def list_admin_tourists(self) -> list[dict[str, Any]]:
        """Load permitted tourist account records (no tokens/passwords)."""
        client = self._service()
        role_rows = (
            client.table("user_roles")
            .select("user_id")
            .eq("role", "tourist")
            .eq("is_active", True)
            .execute()
            .data
            or []
        )
        tourist_ids = sorted({str(r["user_id"]) for r in role_rows if r.get("user_id")})
        if not tourist_ids:
            return []

        fetched = _run_parallel(
            {
                "profiles": lambda: (
                    client.table("profiles")
                    .select(
                        "id, full_name, email, phone, avatar_url, account_status, created_at, updated_at"
                    )
                    .in_("id", tourist_ids)
                    .is_("deleted_at", "null")
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "tourist_profiles": lambda: (
                    client.table("tourist_profiles")
                    .select("user_id, home_city, home_state, travel_interests")
                    .in_("user_id", tourist_ids)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        tp_map = {str(r["user_id"]): dict(r) for r in fetched["tourist_profiles"]}
        items: list[dict[str, Any]] = []
        for p in fetched["profiles"]:
            uid = str(p["id"])
            tp = tp_map.get(uid, {})
            items.append(
                {
                    "user_id": uid,
                    "full_name": p["full_name"],
                    "email": p["email"],
                    "phone": p.get("phone"),
                    "avatar_url": p.get("avatar_url"),
                    "account_status": str(p.get("account_status") or "active"),
                    "home_city": tp.get("home_city"),
                    "home_state": tp.get("home_state"),
                    "travel_interests": list(tp.get("travel_interests") or []),
                    "created_at": p.get("created_at"),
                    "updated_at": p.get("updated_at"),
                }
            )
        return items

    def update_profile_account_status(self, *, user_id: str, account_status: str) -> dict[str, Any] | None:
        res = (
            self._service()
            .table("profiles")
            .update({"account_status": account_status})
            .eq("id", user_id)
            .is_("deleted_at", "null")
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def list_admin_destinations(self) -> list[dict[str, Any]]:
        client = self._service()
        fetched = _run_parallel(
            {
                "destinations": lambda: (
                    client.table("destinations")
                    .select(
                        "id, slug, name, district_id, locality, description, historical_info, "
                        "cultural_info, best_time_to_visit, tourism_types, latitude, longitude, "
                        "publication_status, is_featured, created_at, updated_at"
                    )
                    .is_("deleted_at", "null")
                    .order("is_featured", desc=True)
                    .order("name")
                    .execute()
                    .data
                    or []
                ),
                "districts": lambda: (
                    client.table("districts").select("id, name").execute().data or []
                ),
                "images": lambda: (
                    client.table("destination_images")
                    .select("destination_id, secure_url, is_primary, sort_order")
                    .order("is_primary", desc=True)
                    .order("sort_order")
                    .execute()
                    .data
                    or []
                ),
            }
        )
        district_map = {str(d["id"]): str(d["name"]) for d in fetched["districts"]}
        image_urls_by_dest: dict[str, list[str]] = {}
        for img in fetched["images"]:
            did = str(img["destination_id"])
            image_urls_by_dest.setdefault(did, []).append(str(img["secure_url"]))

        items: list[dict[str, Any]] = []
        for d in fetched["destinations"]:
            did = str(d["id"])
            imgs = image_urls_by_dest.get(did, [])
            items.append(
                {
                    **d,
                    "id": did,
                    "district_id": str(d["district_id"]),
                    "district_name": district_map.get(str(d["district_id"])),
                    "tourism_types": list(d.get("tourism_types") or []),
                    "latitude": float(d["latitude"]) if d.get("latitude") is not None else None,
                    "longitude": float(d["longitude"]) if d.get("longitude") is not None else None,
                    "primary_image_url": imgs[0] if imgs else None,
                    "image_count": len(imgs),
                }
            )
        return items

    def get_district_with_state(self, district_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("districts")
            .select("id, state_id, name")
            .eq("id", district_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def create_admin_destination(self, payload: dict[str, Any]) -> dict[str, Any]:
        client = self._service()
        base_slug = _slugify(payload.get("slug") or payload["name"])
        candidate_slug = base_slug
        existing = (
            client.table("destinations").select("id").eq("slug", candidate_slug).limit(1).execute().data
            or []
        )
        if existing:
            suffix = int(datetime.now(timezone.utc).timestamp()) % 10000
            candidate_slug = f"{base_slug}-{suffix}"

        insert_row = {
            "state_id": payload["state_id"],
            "district_id": payload["district_id"],
            "slug": candidate_slug,
            "name": payload["name"].strip(),
            "locality": payload.get("locality"),
            "description": payload["description"].strip(),
            "historical_info": payload.get("historical_info"),
            "cultural_info": payload.get("cultural_info"),
            "best_time_to_visit": payload.get("best_time_to_visit"),
            "tourism_types": payload.get("tourism_types") or [],
            "latitude": payload.get("latitude"),
            "longitude": payload.get("longitude"),
            "publication_status": payload.get("publication_status", "published"),
            "is_featured": bool(payload.get("is_featured", False)),
        }
        res = client.table("destinations").insert(insert_row).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Destination creation failed.")
        return dict(rows[0])

    def update_admin_destination(
        self, *, destination_id: str, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        if not updates:
            rows = (
                self._service()
                .table("destinations")
                .select("*")
                .eq("id", destination_id)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
                .data
                or []
            )
            return dict(rows[0]) if rows else None
        res = (
            self._service()
            .table("destinations")
            .update(updates)
            .eq("id", destination_id)
            .is_("deleted_at", "null")
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def get_destination_with_district(self, destination_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("destinations")
            .select("id, district_id, name")
            .eq("id", destination_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def list_admin_attractions(self) -> list[dict[str, Any]]:
        client = self._service()
        try:
            attr_rows = (
                client.table("tourist_attractions")
                .select(
                    "id, slug, destination_id, district_id, name, attraction_type, summary, "
                    "description, visiting_hours, entry_fees, estimated_visit_minutes, "
                    "latitude, longitude, image_url, cloudinary_public_id, accessibility_info, "
                    "visitor_tips, publication_status, is_featured, created_at, updated_at"
                )
                .is_("deleted_at", "null")
                .order("is_featured", desc=True)
                .order("name")
                .execute()
                .data
                or []
            )
        except Exception:
            return []

        fetched = _run_parallel(
            {
                "destinations": lambda: (
                    client.table("destinations").select("id, name").execute().data or []
                ),
                "districts": lambda: (
                    client.table("districts").select("id, name").execute().data or []
                ),
            }
        )
        dest_map = {str(d["id"]): str(d["name"]) for d in fetched["destinations"]}
        dist_map = {str(d["id"]): str(d["name"]) for d in fetched["districts"]}

        items: list[dict[str, Any]] = []
        for row in attr_rows:
            dest_id = str(row["destination_id"])
            dist_id = str(row["district_id"])
            items.append(
                {
                    **row,
                    "id": str(row["id"]),
                    "destination_id": dest_id,
                    "destination_name": dest_map.get(dest_id),
                    "district_id": dist_id,
                    "district_name": dist_map.get(dist_id),
                    "latitude": float(row["latitude"]) if row.get("latitude") is not None else None,
                    "longitude": float(row["longitude"]) if row.get("longitude") is not None else None,
                }
            )
        return items

    def create_admin_attraction(self, payload: dict[str, Any]) -> dict[str, Any]:
        client = self._service()
        base_slug = _slugify(payload.get("slug") or payload["name"])
        candidate_slug = base_slug
        existing = (
            client.table("tourist_attractions")
            .select("id")
            .eq("slug", candidate_slug)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            suffix = int(datetime.now(timezone.utc).timestamp()) % 10000
            candidate_slug = f"{base_slug}-{suffix}"

        insert_row = {
            "destination_id": payload["destination_id"],
            "district_id": payload["district_id"],
            "slug": candidate_slug,
            "name": payload["name"].strip(),
            "attraction_type": str(payload.get("attraction_type") or "landmark").strip(),
            "summary": payload.get("summary"),
            "description": payload["description"].strip(),
            "visiting_hours": payload.get("visiting_hours"),
            "entry_fees": payload.get("entry_fees"),
            "estimated_visit_minutes": payload.get("estimated_visit_minutes"),
            "latitude": payload.get("latitude"),
            "longitude": payload.get("longitude"),
            "image_url": payload.get("image_url"),
            "cloudinary_public_id": payload.get("cloudinary_public_id"),
            "accessibility_info": payload.get("accessibility_info"),
            "visitor_tips": [
                line.strip()
                for line in str(payload.get("visitor_tips") or "").splitlines()
                if line.strip()
            ],
            "publication_status": payload.get("publication_status", "published"),
            "is_featured": bool(payload.get("is_featured", False)),
        }
        res = client.table("tourist_attractions").insert(insert_row).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Attraction creation failed.")
        return dict(rows[0])

    def update_admin_attraction(
        self, *, attraction_id: str, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        client = self._service()
        if "visitor_tips" in updates and not isinstance(updates["visitor_tips"], list):
            updates = {
                **updates,
                "visitor_tips": [
                    line.strip()
                    for line in str(updates["visitor_tips"] or "").splitlines()
                    if line.strip()
                ],
            }
        if not updates:
            rows = (
                client.table("tourist_attractions")
                .select("*")
                .eq("id", attraction_id)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
                .data
                or []
            )
            return dict(rows[0]) if rows else None
        res = (
            client.table("tourist_attractions")
            .update(updates)
            .eq("id", attraction_id)
            .is_("deleted_at", "null")
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def list_admin_categories(self) -> list[dict[str, Any]]:
        client = self._service()
        fetched = _run_parallel(
            {
                "categories": lambda: (
                    client.table("business_categories")
                    .select("id, slug, name, description, icon_name, display_order, is_active")
                    .order("display_order")
                    .execute()
                    .data
                    or []
                ),
                "mappings": lambda: (
                    client.table("business_category_mappings")
                    .select("category_id, business_id")
                    .execute()
                    .data
                    or []
                ),
                "services": lambda: (
                    client.table("services")
                    .select("category_id, publication_status")
                    .is_("deleted_at", "null")
                    .execute()
                    .data
                    or []
                ),
            }
        )
        biz_counts: dict[str, set[str]] = {}
        for m in fetched["mappings"]:
            biz_counts.setdefault(str(m["category_id"]), set()).add(str(m["business_id"]))

        total_svc: dict[str, int] = {}
        pub_svc: dict[str, int] = {}
        for s in fetched["services"]:
            cid = str(s["category_id"])
            total_svc[cid] = total_svc.get(cid, 0) + 1
            if s.get("publication_status") == "published":
                pub_svc[cid] = pub_svc.get(cid, 0) + 1

        return [
            {
                **c,
                "id": str(c["id"]),
                "business_count": len(biz_counts.get(str(c["id"]), set())),
                "total_service_count": total_svc.get(str(c["id"]), 0),
                "published_service_count": pub_svc.get(str(c["id"]), 0),
            }
            for c in fetched["categories"]
        ]

    def update_admin_category(self, *, category_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        if not updates:
            rows = (
                self._service()
                .table("business_categories")
                .select("*")
                .eq("id", category_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            return dict(rows[0]) if rows else None
        res = (
            self._service()
            .table("business_categories")
            .update(updates)
            .eq("id", category_id)
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def get_report_source_data(self) -> dict[str, Any]:
        """Fetch source data for non-financial platform reports concurrently."""
        client = self._service()
        return _run_parallel(
            {
                "tourist_roles": lambda: (
                    client.table("user_roles")
                    .select("user_id")
                    .eq("role", "tourist")
                    .eq("is_active", True)
                    .execute()
                    .data
                    or []
                ),
                "profiles": lambda: (
                    client.table("profiles")
                    .select("id, full_name, email, phone, account_status, created_at")
                    .is_("deleted_at", "null")
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "businesses": lambda: (
                    client.table("businesses")
                    .select(
                        "id, registration_ref, business_name, owner_user_id, district_id, locality, "
                        "application_status, verification_status, submitted_at, approved_at, created_at"
                    )
                    .is_("deleted_at", "null")
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "districts": lambda: (
                    client.table("districts").select("id, name, region").execute().data or []
                ),
                "categories": lambda: (
                    client.table("business_categories").select("id, slug, name, is_active").execute().data
                    or []
                ),
                "services": lambda: (
                    client.table("services")
                    .select("id, business_id, category_slug, title, publication_status, created_at, updated_at")
                    .is_("deleted_at", "null")
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
            }
        )

    def list_admin_audit_logs(self) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
        rows = (
            self._service()
            .table("audit_logs")
            .select(
                "id, actor_user_id, actor_role, event_type, resource_type, resource_id, metadata, created_at"
            )
            .order("created_at", desc=True)
            .limit(400)
            .execute()
            .data
            or []
        )
        actor_ids = [str(r["actor_user_id"]) for r in rows if r.get("actor_user_id")]
        profiles = self._load_profile_map(actor_ids)
        return [dict(r) for r in rows], profiles

    # -----------------------------------------------------------------------
    # Business Owner Dashboard Overview
    # -----------------------------------------------------------------------

    def get_owner_dashboard_raw(self, owner_user_id: str) -> dict[str, Any]:
        """Load owner businesses, services, pricing, availability, and notifications concurrently."""
        client = self._service()
        businesses = (
            client.table("businesses")
            .select(
                "id, registration_ref, business_name, slug, verification_status, "
                "application_status, publication_status, onboarding_completed, "
                "district_id, locality, created_at, updated_at"
            )
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .order("updated_at", desc=True)
            .execute()
            .data
            or []
        )
        biz_ids = [str(b["id"]) for b in businesses]

        def _fetch_services() -> list[dict[str, Any]]:
            if not biz_ids:
                return []
            return (
                client.table("services")
                .select(
                    "id, business_id, category_slug, title, slug, publication_status, updated_at"
                )
                .in_("business_id", biz_ids)
                .is_("deleted_at", "null")
                .order("updated_at", desc=True)
                .execute()
                .data
                or []
            )

        fetched = _run_parallel(
            {
                "services": _fetch_services,
                "notifications": lambda: self.list_user_notifications(owner_user_id, limit=8),
                "unread_count": lambda: self.count_unread_user_notifications(owner_user_id),
            }
        )
        services = fetched["services"]
        svc_ids = [str(s["id"]) for s in services]
        pricing_rows: list[dict[str, Any]] = []
        avail_rows: list[dict[str, Any]] = []
        if svc_ids:
            extra = _run_parallel(
                {
                    "pricing": lambda: (
                        client.table("service_pricing")
                        .select("service_id")
                        .in_("service_id", svc_ids)
                        .eq("is_active", True)
                        .execute()
                        .data
                        or []
                    ),
                    "availability": lambda: (
                        client.table("service_availability")
                        .select("service_id")
                        .in_("service_id", svc_ids)
                        .execute()
                        .data
                        or []
                    ),
                }
            )
            pricing_rows = extra["pricing"]
            avail_rows = extra["availability"]

        return {
            "businesses": businesses,
            "services": services,
            "pricing_service_ids": {str(r["service_id"]) for r in pricing_rows},
            "availability_service_ids": {str(r["service_id"]) for r in avail_rows},
            "notifications": fetched["notifications"],
            "unread_count": fetched["unread_count"],
        }

    # -----------------------------------------------------------------------
    # Tourist Dashboard, Saved Items & Notifications
    # -----------------------------------------------------------------------

    def get_saved_collections(self, user_id: str) -> dict[str, Any]:
        """Fetch saved destinations and saved services enriched with live availability."""
        client = self._service()
        saved = _run_parallel(
            {
                "saved_dest": lambda: (
                    client.table("saved_destinations")
                    .select("id, destination_id, created_at")
                    .eq("user_id", user_id)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "saved_svc": lambda: (
                    client.table("saved_services")
                    .select("id, service_id, created_at")
                    .eq("user_id", user_id)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        dest_ids = [str(r["destination_id"]) for r in saved["saved_dest"]]
        svc_ids = [str(r["service_id"]) for r in saved["saved_svc"]]

        details = _run_parallel(
            {
                "destinations": lambda: (
                    client.table("destinations")
                    .select(
                        "id, slug, name, district_id, locality, best_time_to_visit, tourism_types, "
                        "publication_status, deleted_at"
                    )
                    .in_("id", dest_ids)
                    .execute()
                    .data
                    or []
                )
                if dest_ids
                else [],
                "dest_images": lambda: (
                    client.table("destination_images")
                    .select("destination_id, secure_url, is_primary, sort_order")
                    .in_("destination_id", dest_ids)
                    .order("is_primary", desc=True)
                    .order("sort_order")
                    .execute()
                    .data
                    or []
                )
                if dest_ids
                else [],
                "services": lambda: (
                    client.table("services")
                    .select(
                        "id, business_id, category_slug, title, slug, publication_status, is_active, deleted_at"
                    )
                    .in_("id", svc_ids)
                    .execute()
                    .data
                    or []
                )
                if svc_ids
                else [],
                "svc_images": lambda: (
                    client.table("service_images")
                    .select("service_id, secure_url, is_primary, sort_order")
                    .in_("service_id", svc_ids)
                    .eq("is_active", True)
                    .order("is_primary", desc=True)
                    .order("sort_order")
                    .execute()
                    .data
                    or []
                )
                if svc_ids
                else [],
                "svc_pricing": lambda: (
                    client.table("service_pricing")
                    .select("service_id, base_amount_paise, discounted_amount_paise, unit_type")
                    .in_("service_id", svc_ids)
                    .eq("is_active", True)
                    .order("base_amount_paise")
                    .execute()
                    .data
                    or []
                )
                if svc_ids
                else [],
                "categories": lambda: (
                    client.table("business_categories").select("slug, name").execute().data or []
                ),
                "districts": lambda: (
                    client.table("districts").select("id, name").execute().data or []
                ),
            }
        )

        biz_ids = sorted({str(s["business_id"]) for s in details["services"] if s.get("business_id")})
        businesses = (
            client.table("businesses")
            .select("id, business_name, district_id, verification_status, application_status")
            .in_("id", biz_ids)
            .execute()
            .data
            or []
        ) if biz_ids else []

        district_map = {str(d["id"]): str(d["name"]) for d in details["districts"]}
        cat_map = {str(c["slug"]): str(c["name"]) for c in details["categories"]}
        biz_map = {str(b["id"]): dict(b) for b in businesses}
        dest_map = {str(d["id"]): dict(d) for d in details["destinations"]}
        svc_map = {str(s["id"]): dict(s) for s in details["services"]}

        dest_img_map: dict[str, str] = {}
        for img in details["dest_images"]:
            dest_img_map.setdefault(str(img["destination_id"]), str(img["secure_url"]))

        svc_img_map: dict[str, str] = {}
        for img in details["svc_images"]:
            svc_img_map.setdefault(str(img["service_id"]), str(img["secure_url"]))

        svc_price_map: dict[str, dict[str, Any]] = {}
        for p in details["svc_pricing"]:
            svc_price_map.setdefault(str(p["service_id"]), dict(p))

        dest_items: list[dict[str, Any]] = []
        for row in saved["saved_dest"]:
            did = str(row["destination_id"])
            d = dest_map.get(did)
            if not d:
                continue
            is_avail = d.get("publication_status") == "published" and d.get("deleted_at") is None
            dest_items.append(
                {
                    "saved_id": str(row["id"]),
                    "destination_id": did,
                    "slug": str(d["slug"]),
                    "name": str(d["name"]),
                    "district_name": district_map.get(str(d.get("district_id") or "")),
                    "locality": d.get("locality"),
                    "best_time_to_visit": d.get("best_time_to_visit"),
                    "tourism_types": list(d.get("tourism_types") or []),
                    "primary_image_url": dest_img_map.get(did),
                    "is_available": is_avail,
                    "unavailable_reason": None if is_avail else "Destination is currently archived.",
                    "saved_at": row["created_at"],
                }
            )

        svc_items: list[dict[str, Any]] = []
        for row in saved["saved_svc"]:
            sid = str(row["service_id"])
            s = svc_map.get(sid)
            if not s:
                continue
            biz = biz_map.get(str(s.get("business_id") or ""), {})
            biz_status = str(biz.get("application_status") or biz.get("verification_status") or "")
            is_avail = (
                s.get("publication_status") == "published"
                and bool(s.get("is_active", True))
                and s.get("deleted_at") is None
                and biz_status == "approved"
            )
            price = svc_price_map.get(sid, {})
            svc_items.append(
                {
                    "saved_id": str(row["id"]),
                    "service_id": sid,
                    "slug": str(s["slug"]),
                    "title": str(s["title"]),
                    "category_slug": str(s["category_slug"]),
                    "category_name": cat_map.get(str(s["category_slug"])),
                    "business_name": biz.get("business_name"),
                    "district_name": district_map.get(str(biz.get("district_id") or "")),
                    "primary_image_url": svc_img_map.get(sid),
                    "starting_price_paise": price.get("base_amount_paise"),
                    "discounted_price_paise": price.get("discounted_amount_paise"),
                    "pricing_unit": price.get("unit_type"),
                    "is_available": is_avail,
                    "unavailable_reason": None if is_avail else "Service is currently unavailable.",
                    "saved_at": row["created_at"],
                }
            )

        return {"destinations": dest_items, "services": svc_items}

    def get_saved_ids(self, user_id: str) -> dict[str, list[str]]:
        client = self._service()
        fetched = _run_parallel(
            {
                "dest": lambda: (
                    client.table("saved_destinations")
                    .select("destination_id")
                    .eq("user_id", user_id)
                    .execute()
                    .data
                    or []
                ),
                "svc": lambda: (
                    client.table("saved_services")
                    .select("service_id")
                    .eq("user_id", user_id)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        return {
            "destination_ids": [str(r["destination_id"]) for r in fetched["dest"]],
            "service_ids": [str(r["service_id"]) for r in fetched["svc"]],
        }

    def destination_is_published(self, destination_id: str) -> bool:
        rows = (
            self._service()
            .table("destinations")
            .select("id")
            .eq("id", destination_id)
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        return bool(rows)

    def service_is_published(self, service_id: str) -> bool:
        rows = (
            self._service()
            .table("services")
            .select("id, business_id")
            .eq("id", service_id)
            .eq("publication_status", "published")
            .eq("is_active", True)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            return False
        biz = (
            self._service()
            .table("businesses")
            .select("verification_status, application_status")
            .eq("id", str(rows[0]["business_id"]))
            .limit(1)
            .execute()
            .data
            or []
        )
        if not biz:
            return False
        status_val = str(biz[0].get("application_status") or biz[0].get("verification_status") or "")
        return status_val == "approved"

    def save_destination(self, *, user_id: str, destination_id: str) -> None:
        (
            self._service()
            .table("saved_destinations")
            .upsert(
                {"user_id": user_id, "destination_id": destination_id},
                on_conflict="user_id,destination_id",
            )
            .execute()
        )

    def remove_saved_destination(self, *, user_id: str, destination_id: str) -> None:
        (
            self._service()
            .table("saved_destinations")
            .delete()
            .eq("user_id", user_id)
            .eq("destination_id", destination_id)
            .execute()
        )

    def save_service(self, *, user_id: str, service_id: str) -> None:
        (
            self._service()
            .table("saved_services")
            .upsert(
                {"user_id": user_id, "service_id": service_id},
                on_conflict="user_id,service_id",
            )
            .execute()
        )

    def remove_saved_service(self, *, user_id: str, service_id: str) -> None:
        (
            self._service()
            .table("saved_services")
            .delete()
            .eq("user_id", user_id)
            .eq("service_id", service_id)
            .execute()
        )
