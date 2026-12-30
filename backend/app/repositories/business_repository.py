"""PostgreSQL repository for Phase 4 business registration, applications, verification, and notifications."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import re
import threading
import time
from typing import Any
import uuid

from supabase import Client

from app.integrations.supabase import get_service_supabase_client

_CAT_REQ_CACHE_LOCK = threading.Lock()
_CAT_REQ_CACHE_VALUE: list[dict[str, Any]] | None = None
_CAT_REQ_CACHE_EXPIRES_AT: float = 0.0
_CAT_REQ_CACHE_TTL_SECONDS = 300.0


def _slugify_business(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")[:60] or "business"
    return f"{base}-{uuid.uuid4().hex[:6]}"


class BusinessRepository:
    """Data access layer for owned businesses, applications, documents, verification, and notifications."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def next_registration_ref(self) -> str:
        """Allocate a transaction-safe permanent reference such as ON-KA-2026-000001."""
        client = self._service()
        res = client.rpc("next_business_registration_ref", {}).execute()
        if isinstance(res.data, str) and res.data.startswith("ON-KA-"):
            return res.data
        if isinstance(res.data, list) and res.data:
            return str(res.data[0])
        raise RuntimeError("Could not allocate permanent business registration reference.")

    def get_karnataka_state_id(self) -> str:
        res = (
            self._service()
            .table("states")
            .select("id")
            .eq("code", "KA")
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            raise RuntimeError("Karnataka state seed record not found.")
        return str(rows[0]["id"])

    def list_categories_with_requirements(self) -> list[dict[str, Any]]:
        global _CAT_REQ_CACHE_VALUE, _CAT_REQ_CACHE_EXPIRES_AT
        # Skip cache cleanly when an explicit unit-test mock client is injected
        if self._service_client is None:
            with _CAT_REQ_CACHE_LOCK:
                if (
                    _CAT_REQ_CACHE_VALUE is not None
                    and time.monotonic() < _CAT_REQ_CACHE_EXPIRES_AT
                ):
                    return _CAT_REQ_CACHE_VALUE

        client = self._service()
        cats = (
            client.table("business_categories")
            .select("id, slug, name, description, icon_name, display_order")
            .eq("is_active", True)
            .order("display_order")
            .execute()
            .data
            or []
        )
        try:
            reqs = (
                client.table("category_document_requirements")
                .select(
                    "id, category_id, category_slug, requirement_key, document_type, "
                    "label, description, is_required, display_order"
                )
                .eq("is_active", True)
                .order("display_order")
                .execute()
                .data
                or []
            )
        except Exception:
            reqs = []

        req_by_cat: dict[str, list[dict[str, Any]]] = {}
        for req in reqs:
            req_by_cat.setdefault(str(req["category_id"]), []).append(dict(req))

        out: list[dict[str, Any]] = []
        for cat in cats:
            item = dict(cat)
            item["document_requirements"] = req_by_cat.get(str(cat["id"]), [])
            out.append(item)

        if self._service_client is None:
            with _CAT_REQ_CACHE_LOCK:
                _CAT_REQ_CACHE_VALUE = out
                _CAT_REQ_CACHE_EXPIRES_AT = time.monotonic() + _CAT_REQ_CACHE_TTL_SECONDS
        return out

    def get_categories_by_slugs(self, slugs: list[str]) -> dict[str, dict[str, Any]]:
        if not slugs:
            return {}
        rows = (
            self._service()
            .table("business_categories")
            .select("id, slug, name, description, is_active")
            .in_("slug", slugs)
            .eq("is_active", True)
            .execute()
            .data
            or []
        )
        return {str(r["slug"]): dict(r) for r in rows}

    def get_district_and_taluk_names(
        self, district_ids: list[str], taluk_ids: list[str]
    ) -> tuple[dict[str, str], dict[str, str]]:
        client = self._service()
        dist_map: dict[str, str] = {}
        taluk_map: dict[str, str] = {}
        clean_d = [d for d in set(district_ids) if d]
        clean_t = [t for t in set(taluk_ids) if t]
        if clean_d:
            d_rows = client.table("districts").select("id, name").in_("id", clean_d).execute().data or []
            dist_map = {str(r["id"]): str(r["name"]) for r in d_rows}
        if clean_t:
            t_rows = client.table("taluks").select("id, name").in_("id", clean_t).execute().data or []
            taluk_map = {str(r["id"]): str(r["name"]) for r in t_rows}
        return dist_map, taluk_map

    def validate_district_taluk(self, district_id: str | None, taluk_id: str | None) -> bool:
        if not district_id:
            return True
        client = self._service()
        d_rows = (
            client.table("districts")
            .select("id")
            .eq("id", district_id)
            .eq("is_active", True)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not d_rows:
            return False
        if taluk_id:
            t_rows = (
                client.table("taluks")
                .select("id, district_id")
                .eq("id", taluk_id)
                .eq("district_id", district_id)
                .eq("is_active", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not t_rows:
                return False
        return True

    def get_owned_businesses(self, owner_user_id: str) -> list[dict[str, Any]]:
        """List non-deleted businesses owned by the specified user."""
        client = self._service()
        rows = (
            client.table("businesses")
            .select("*")
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        if not rows:
            return []

        biz_ids = [str(r["id"]) for r in rows]
        dist_ids = [str(r["district_id"]) for r in rows if r.get("district_id")]
        dist_map, _ = self.get_district_and_taluk_names(dist_ids, [])

        cats = (
            client.table("business_categories")
            .select("id, slug, name")
            .execute()
            .data
            or []
        )
        cat_lookup = {str(c["id"]): dict(c) for c in cats}
        mappings = (
            client.table("business_category_mappings")
            .select("*")
            .in_("business_id", biz_ids)
            .execute()
            .data
            or []
        )
        cats_by_biz: dict[str, list[dict[str, Any]]] = {}
        for m in mappings:
            c = cat_lookup.get(str(m["category_id"]))
            if c:
                cats_by_biz.setdefault(str(m["business_id"]), []).append(
                    {
                        "id": str(m["id"]),
                        "category_id": str(m["category_id"]),
                        "category_slug": str(c["slug"]),
                        "category_name": str(c["name"]),
                        "is_primary": bool(m.get("is_primary", False)),
                        "verification_status": str(m.get("verification_status") or "draft"),
                        "decision_reason": m.get("decision_reason"),
                        "reviewed_at": m.get("reviewed_at"),
                        "details": {},
                    }
                )

        enriched: list[dict[str, Any]] = []
        for r in rows:
            item = dict(r)
            bid = str(item["id"])
            item["district_name"] = dist_map.get(str(item.get("district_id") or ""))
            item["application_status"] = str(
                item.get("application_status")
                or ("submitted" if item.get("verification_status") == "pending" else item.get("verification_status") or "draft")
            )
            item["categories"] = cats_by_biz.get(bid, [])
            enriched.append(item)
        return enriched

    def user_owns_business(self, *, owner_user_id: str, business_id: str) -> bool:
        """Verify ownership of a specific business UUID."""
        res = (
            self._service()
            .table("businesses")
            .select("id")
            .eq("id", business_id)
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        return bool(res.data)

    def create_business_draft(
        self,
        *,
        owner_user_id: str,
        business_data: dict[str, Any],
        location_data: dict[str, Any],
        category_entries: list[dict[str, Any]],
    ) -> str:
        """Create draft business, address, application v1, and category details."""
        client = self._service()
        reg_ref = self.next_registration_ref()
        slug = _slugify_business(str(business_data["business_name"]))
        state_id = self.get_karnataka_state_id()

        biz_insert = {
            "registration_ref": reg_ref,
            "owner_user_id": owner_user_id,
            "business_name": business_data["business_name"],
            "slug": slug,
            "ownership_type": business_data.get("ownership_type"),
            "description": business_data.get("description"),
            "contact_email": business_data.get("contact_email"),
            "contact_phone": business_data.get("contact_phone"),
            "alternate_phone": business_data.get("alternate_phone"),
            "website_url": business_data.get("website_url"),
            "state_id": state_id,
            "district_id": location_data.get("district_id"),
            "taluk_id": location_data.get("taluk_id"),
            "locality": location_data.get("locality") or None,
            "verification_status": "draft",
            "application_status": "draft",
            "publication_status": "draft",
            "onboarding_completed": False,
            "current_version": 1,
        }
        biz_rows = client.table("businesses").insert(biz_insert).execute().data or []
        if not biz_rows:
            raise RuntimeError("Failed to create business record.")
        business_id = str(biz_rows[0]["id"])

        client.table("business_applications").insert(
            {
                "business_id": business_id,
                "owner_user_id": owner_user_id,
                "application_status": "draft",
                "current_version_number": 1,
            }
        ).execute()

        if location_data.get("district_id") and location_data.get("postal_code"):
            client.table("business_addresses").insert(
                {
                    "business_id": business_id,
                    "address_line_1": location_data.get("address_line_1") or "",
                    "address_line_2": location_data.get("address_line_2"),
                    "locality": location_data.get("locality") or None,
                    "state_id": state_id,
                    "district_id": location_data["district_id"],
                    "taluk_id": location_data.get("taluk_id"),
                    "postal_code": location_data["postal_code"],
                    "is_primary": True,
                }
            ).execute()

        self._sync_business_categories(
            business_id=business_id,
            category_entries=category_entries,
            default_status="draft",
        )
        return business_id

    def _sync_business_categories(
        self,
        *,
        business_id: str,
        category_entries: list[dict[str, Any]],
        default_status: str = "draft",
    ) -> None:
        client = self._service()
        existing_mappings = (
            client.table("business_category_mappings")
            .select("id, category_id, verification_status")
            .eq("business_id", business_id)
            .execute()
            .data
            or []
        )
        existing_by_cat = {str(m["category_id"]): dict(m) for m in existing_mappings}
        desired_cat_ids = {str(c["category_id"]) for c in category_entries}

        # Preserve approved categories; only delete deselected unapproved categories
        for cat_id, m in existing_by_cat.items():
            if cat_id not in desired_cat_ids and m.get("verification_status") != "approved":
                client.table("business_category_details").delete().eq("business_id", business_id).eq(
                    "category_id", cat_id
                ).execute()
                client.table("business_category_mappings").delete().eq("id", str(m["id"])).execute()

        for entry in category_entries:
            cat_id = str(entry["category_id"])
            if cat_id in existing_by_cat:
                (
                    client.table("business_category_mappings")
                    .update({"is_primary": bool(entry.get("is_primary", False))})
                    .eq("id", str(existing_by_cat[cat_id]["id"]))
                    .execute()
                )
            else:
                (
                    client.table("business_category_mappings")
                    .insert(
                        {
                            "business_id": business_id,
                            "category_id": cat_id,
                            "is_primary": bool(entry.get("is_primary", False)),
                            "verification_status": default_status,
                        }
                    )
                    .execute()
                )

            (
                client.table("business_category_details")
                .upsert(
                    {
                        "business_id": business_id,
                        "category_id": cat_id,
                        "category_slug": str(entry["category_slug"]),
                        "details": entry.get("details") or {},
                    },
                    on_conflict="business_id,category_id",
                )
                .execute()
            )

    def update_business_draft(
        self,
        *,
        business_id: str,
        business_patch: dict[str, Any],
        location_data: dict[str, Any] | None,
        category_entries: list[dict[str, Any]] | None,
    ) -> None:
        client = self._service()
        if location_data is not None:
            if "district_id" in location_data:
                business_patch["district_id"] = location_data.get("district_id")
            if "taluk_id" in location_data:
                business_patch["taluk_id"] = location_data.get("taluk_id")
            if "locality" in location_data:
                business_patch["locality"] = location_data.get("locality") or None

        if business_patch:
            client.table("businesses").update(business_patch).eq("id", business_id).execute()

        if location_data is not None and location_data.get("district_id") and location_data.get("postal_code"):
            state_id = self.get_karnataka_state_id()
            existing_addr = (
                client.table("business_addresses")
                .select("id")
                .eq("business_id", business_id)
                .eq("is_primary", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            addr_payload = {
                "address_line_1": location_data.get("address_line_1") or "",
                "address_line_2": location_data.get("address_line_2"),
                "locality": location_data.get("locality") or None,
                "state_id": state_id,
                "district_id": location_data["district_id"],
                "taluk_id": location_data.get("taluk_id"),
                "postal_code": location_data["postal_code"],
                "is_primary": True,
            }
            if existing_addr:
                client.table("business_addresses").update(addr_payload).eq(
                    "id", str(existing_addr[0]["id"])
                ).execute()
            else:
                addr_payload["business_id"] = business_id
                client.table("business_addresses").insert(addr_payload).execute()

        if category_entries is not None:
            self._sync_business_categories(business_id=business_id, category_entries=category_entries)

    def update_approved_public_profile(
        self,
        *,
        business_id: str,
        business_patch: dict[str, Any],
        address_patch: dict[str, Any],
    ) -> None:
        """Update authorized public profile & contact details without altering verification state."""
        client = self._service()
        if business_patch:
            client.table("businesses").update(business_patch).eq("id", business_id).execute()

        if address_patch:
            existing_addr = (
                client.table("business_addresses")
                .select("id")
                .eq("business_id", business_id)
                .eq("is_primary", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            if existing_addr:
                client.table("business_addresses").update(address_patch).eq(
                    "id", str(existing_addr[0]["id"])
                ).execute()

    def get_business_bundle(
        self,
        *,
        business_id: str,
        include_admin_notes: bool = False,
    ) -> dict[str, Any] | None:
        """Fetch full business details, location, categories, media, documents, versions, and history."""
        client = self._service()
        rows = (
            client.table("businesses")
            .select("*")
            .eq("id", business_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            return None
        biz = dict(rows[0])

        # Execute independent per-business queries concurrently to minimize verification page latency
        with ThreadPoolExecutor(max_workers=6) as pool:
            f_addr = pool.submit(
                lambda: client.table("business_addresses")
                .select("*")
                .eq("business_id", business_id)
                .eq("is_primary", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            f_cats_meta = pool.submit(self.list_categories_with_requirements)
            f_mappings = pool.submit(
                lambda: client.table("business_category_mappings")
                .select("*")
                .eq("business_id", business_id)
                .execute()
                .data
                or []
            )
            f_details = pool.submit(
                lambda: client.table("business_category_details")
                .select("*")
                .eq("business_id", business_id)
                .execute()
                .data
                or []
            )
            f_images = pool.submit(
                lambda: client.table("business_images")
                .select("id, image_role, secure_url, alt_text, sort_order, created_at")
                .eq("business_id", business_id)
                .eq("is_active", True)
                .order("sort_order")
                .execute()
                .data
                or []
            )
            f_docs = pool.submit(
                lambda: client.table("business_documents")
                .select("*")
                .eq("business_id", business_id)
                .eq("is_archived", False)
                .order("uploaded_at", desc=True)
                .execute()
                .data
                or []
            )
            f_history = pool.submit(
                lambda: client.table("business_verifications")
                .select("*")
                .eq("business_id", business_id)
                .order("reviewed_at", desc=True)
                .execute()
                .data
                or []
            )
            f_versions = pool.submit(
                lambda: client.table("business_application_versions")
                .select("id, version_number, application_status, submission_notes, snapshot_data, created_at")
                .eq("business_id", business_id)
                .order("version_number", desc=True)
                .execute()
                .data
                or []
            )
            f_owner = pool.submit(
                lambda: client.table("profiles")
                .select("id, full_name, email, phone")
                .eq("id", str(biz["owner_user_id"]))
                .limit(1)
                .execute()
                .data
                or []
            )
            f_notes = (
                pool.submit(
                    lambda: client.table("business_admin_notes")
                    .select("id, author_admin_id, note, created_at")
                    .eq("business_id", business_id)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                )
                if include_admin_notes
                else None
            )

            addr_rows = f_addr.result()
            cats_meta = f_cats_meta.result()
            mappings = f_mappings.result()
            detail_rows = f_details.result()
            images = f_images.result()
            docs_raw = f_docs.result()
            history_rows = f_history.result()
            versions_rows = f_versions.result()
            owner_row = f_owner.result()
            notes_rows = f_notes.result() if f_notes else []

        addr = dict(addr_rows[0]) if addr_rows else {}
        d_id = str(addr.get("district_id") or biz.get("district_id") or "")
        t_id = str(addr.get("taluk_id") or biz.get("taluk_id") or "")
        dist_map, taluk_map = self.get_district_and_taluk_names(
            [d_id] if d_id else [], [t_id] if t_id else []
        )

        cat_by_id = {str(c["id"]): c for c in cats_meta}
        details_by_cat = {str(d["category_id"]): dict(d.get("details") or {}) for d in detail_rows}

        categories_out: list[dict[str, Any]] = []
        doc_requirements_out: list[dict[str, Any]] = []
        for m in mappings:
            cid = str(m["category_id"])
            cinfo = cat_by_id.get(cid)
            if not cinfo:
                continue
            categories_out.append(
                {
                    "id": str(m["id"]),
                    "category_id": cid,
                    "category_slug": str(cinfo["slug"]),
                    "category_name": str(cinfo["name"]),
                    "is_primary": bool(m.get("is_primary", False)),
                    "verification_status": str(m.get("verification_status") or "draft"),
                    "decision_reason": m.get("decision_reason"),
                    "reviewed_at": m.get("reviewed_at"),
                    "details": details_by_cat.get(cid, {}),
                }
            )
            doc_requirements_out.extend(cinfo.get("document_requirements") or [])

        # Resolve media_asset_id if missing on legacy rows
        pub_ids = [str(d["cloudinary_public_id"]) for d in docs_raw if not d.get("media_asset_id")]
        asset_id_by_pub: dict[str, str] = {}
        if pub_ids:
            m_rows = (
                client.table("media_assets")
                .select("id, cloudinary_public_id")
                .in_("cloudinary_public_id", pub_ids)
                .execute()
                .data
                or []
            )
            asset_id_by_pub = {str(r["cloudinary_public_id"]): str(r["id"]) for r in m_rows}

        documents_out = []
        for d in docs_raw:
            meta = dict(d.get("file_metadata") or {})
            documents_out.append(
                {
                    "id": str(d["id"]),
                    "business_id": str(d["business_id"]),
                    "media_asset_id": str(
                        d.get("media_asset_id") or asset_id_by_pub.get(str(d["cloudinary_public_id"])) or ""
                    )
                    or None,
                    "category_id": str(d["category_id"]) if d.get("category_id") else None,
                    "document_type": str(d["document_type"]),
                    "document_label": d.get("document_label"),
                    "resource_type": str(d["resource_type"]),
                    "delivery_type": str(d["delivery_type"]),
                    "filename": str(meta.get("filename") or "verification-document"),
                    "mime_type": meta.get("mime"),
                    "bytes_size": meta.get("bytes"),
                    "version_number": int(d.get("version_number") or 1),
                    "verification_status": str(d.get("verification_status") or "pending"),
                    "rejection_reason": d.get("rejection_reason"),
                    "verified_at": d.get("verified_at"),
                    "uploaded_at": d.get("uploaded_at"),
                }
            )

        profile_ids = list(
            {str(h["reviewed_by"]) for h in history_rows if h.get("reviewed_by")}
            | {str(n["author_admin_id"]) for n in notes_rows if n.get("author_admin_id")}
        )
        profile_names: dict[str, str] = {}
        if profile_ids:
            prof_rows = (
                client.table("profiles")
                .select("id, full_name")
                .in_("id", profile_ids)
                .execute()
                .data
                or []
            )
            profile_names = {str(p["id"]): str(p["full_name"]) for p in prof_rows}

        history_out = [
            {
                "id": str(h["id"]),
                "previous_status": str(h["previous_status"]),
                "new_status": str(h["new_status"]),
                "previous_app_status": h.get("previous_app_status"),
                "new_app_status": h.get("new_app_status"),
                "decision_action": h.get("decision_action"),
                "application_version": h.get("application_version"),
                "category_id": str(h["category_id"]) if h.get("category_id") else None,
                "document_id": str(h["document_id"]) if h.get("document_id") else None,
                "reviewed_by": str(h["reviewed_by"]),
                "reviewer_name": profile_names.get(str(h["reviewed_by"])),
                "review_notes": h.get("review_notes") if include_admin_notes else None,
                "rejection_reason": h.get("rejection_reason"),
                "reviewed_at": h["reviewed_at"],
            }
            for h in history_rows
        ]

        owner_info = dict(owner_row[0]) if owner_row else {}
        admin_notes_out = [
            {
                "id": str(n["id"]),
                "author_admin_id": str(n["author_admin_id"]),
                "author_name": profile_names.get(str(n["author_admin_id"])),
                "note": str(n["note"]),
                "created_at": n["created_at"],
            }
            for n in notes_rows
        ]

        return {
            "id": str(biz["id"]),
            "registration_ref": str(biz["registration_ref"]),
            "slug": str(biz["slug"]),
            "owner_user_id": str(biz["owner_user_id"]),
            "owner_name": owner_info.get("full_name"),
            "owner_email": owner_info.get("email"),
            "owner_phone": owner_info.get("phone"),
            "business_name": str(biz["business_name"]),
            "ownership_type": biz.get("ownership_type"),
            "description": biz.get("description"),
            "contact_email": biz.get("contact_email"),
            "contact_phone": biz.get("contact_phone"),
            "alternate_phone": biz.get("alternate_phone"),
            "website_url": biz.get("website_url"),
            "verification_status": str(biz["verification_status"]),
            "application_status": str(biz.get("application_status") or "draft"),
            "publication_status": str(biz["publication_status"]),
            "onboarding_completed": bool(biz["onboarding_completed"]),
            "current_version": int(biz.get("current_version") or 1),
            "last_decision_reason": biz.get("last_decision_reason"),
            "registered_at": biz.get("registered_at"),
            "submitted_at": biz.get("submitted_at"),
            "under_review_at": biz.get("under_review_at"),
            "approved_at": biz.get("approved_at"),
            "suspended_at": biz.get("suspended_at"),
            "location": {
                "address_line_1": addr.get("address_line_1") or "",
                "address_line_2": addr.get("address_line_2") or "",
                "locality": addr.get("locality") or biz.get("locality") or "",
                "district_id": d_id or None,
                "district_name": dist_map.get(d_id),
                "taluk_id": t_id or None,
                "taluk_name": taluk_map.get(t_id),
                "postal_code": addr.get("postal_code") or "",
            },
            "categories": categories_out,
            "images": [dict(img) for img in images],
            "documents": documents_out,
            "document_requirements": doc_requirements_out,
            "verification_history": history_out,
            "versions": [dict(v) for v in versions_rows],
            "admin_notes": admin_notes_out,
        }

    def record_application_submission(
        self,
        *,
        business_id: str,
        actor_user_id: str,
        prev_ver_status: str,
        prev_app_status: str,
        next_version: int,
        is_resubmission: bool,
        submission_notes: str | None,
        snapshot_data: dict[str, Any],
    ) -> None:
        client = self._service()
        now_iso = datetime.now(timezone.utc).isoformat()

        (
            client.table("businesses")
            .update(
                {
                    "verification_status": "pending",
                    "application_status": "submitted",
                    "publication_status": "draft",
                    "onboarding_completed": True,
                    "current_version": next_version,
                    "submitted_at": now_iso,
                }
            )
            .eq("id", business_id)
            .execute()
        )

        # Move non-approved categories into submitted status cleanly
        (
            client.table("business_category_mappings")
            .update({"verification_status": "submitted", "decision_reason": None})
            .eq("business_id", business_id)
            .in_("verification_status", ["draft", "correction_required"])
            .execute()
        )

        app_rows = (
            client.table("business_applications")
            .select("id")
            .eq("business_id", business_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if app_rows:
            app_id = str(app_rows[0]["id"])
            (
                client.table("business_applications")
                .update(
                    {
                        "application_status": "submitted",
                        "current_version_number": next_version,
                        "submitted_at": now_iso,
                    }
                )
                .eq("id", app_id)
                .execute()
            )
        else:
            inserted = (
                client.table("business_applications")
                .insert(
                    {
                        "business_id": business_id,
                        "owner_user_id": actor_user_id,
                        "application_status": "submitted",
                        "current_version_number": next_version,
                        "submitted_at": now_iso,
                    }
                )
                .execute()
                .data
                or []
            )
            app_id = str(inserted[0]["id"])

        client.table("business_application_versions").insert(
            {
                "application_id": app_id,
                "business_id": business_id,
                "version_number": next_version,
                "submitted_by": actor_user_id,
                "application_status": "submitted",
                "snapshot_data": snapshot_data,
                "submission_notes": submission_notes,
            }
        ).execute()

        client.table("business_verifications").insert(
            {
                "business_id": business_id,
                "previous_status": prev_ver_status,
                "new_status": "pending",
                "previous_app_status": prev_app_status,
                "new_app_status": "submitted",
                "decision_action": "resubmit" if is_resubmission else "submit",
                "application_version": next_version,
                "reviewed_by": actor_user_id,
                "review_notes": submission_notes,
                "reviewed_at": now_iso,
            }
        ).execute()

    def list_owner_notifications(self, user_id: str, limit: int = 30) -> list[dict[str, Any]]:
        rows = (
            self._service()
            .table("notifications")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
            .data
            or []
        )
        return [dict(r) for r in rows]

    def count_unread_notifications(self, user_id: str) -> int:
        rows = (
            self._service()
            .table("notifications")
            .select("id")
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
            .data
            or []
        )
        return len(rows)

    def create_notification(
        self,
        *,
        user_id: str,
        notification_type: str,
        title: str,
        body: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        try:
            self._service().table("notifications").insert(
                {
                    "user_id": user_id,
                    "notification_type": notification_type,
                    "title": title[:200],
                    "body": body[:1000],
                    "is_read": False,
                    "metadata": metadata or {},
                }
            ).execute()
        except Exception:
            pass

    def mark_notification_read(self, *, user_id: str, notification_id: str) -> bool:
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

    # -----------------------------------------------------------------------
    # Administrator Verification Queries & Updates
    # -----------------------------------------------------------------------

    def list_admin_businesses(
        self,
        *,
        status_filter: str | None = None,
        q: str | None = None,
        district_id: str | None = None,
        category_slug: str | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> dict[str, Any]:
        client = self._service()
        summary_cols = (
            "id, registration_ref, slug, business_name, owner_user_id, district_id, "
            "locality, verification_status, application_status, publication_status, "
            "current_version, submitted_at, registered_at, last_decision_reason"
        )

        # Fetch lightweight counts + category list concurrently
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_counts = pool.submit(
                lambda: client.table("businesses")
                .select("application_status")
                .is_("deleted_at", "null")
                .execute()
                .data
                or []
            )
            f_cats = pool.submit(self.list_categories_with_requirements)
            status_rows = f_counts.result()
            cats_all = f_cats.result()

        status_counts: dict[str, int] = {}
        for sr in status_rows:
            st = str(sr.get("application_status") or "draft")
            status_counts[st] = status_counts.get(st, 0) + 1

        if not status_rows:
            return {"items": [], "total": 0, "status_counts": status_counts}

        cat_map = {str(c["id"]): {"slug": str(c["slug"]), "name": str(c["name"])} for c in cats_all}

        # Filter category_slug upfront at DB level so pagination only scans matching rows
        matched_cat_biz_ids: list[str] | None = None
        if category_slug:
            target_cat_ids = [str(cid) for cid, info in cat_map.items() if info["slug"] == category_slug]
            if not target_cat_ids:
                return {"items": [], "total": 0, "status_counts": status_counts}
            cat_rows = (
                client.table("business_category_mappings")
                .select("business_id")
                .in_("category_id", target_cat_ids)
                .execute()
                .data
                or []
            )
            matched_cat_biz_ids = list({str(cr["business_id"]) for cr in cat_rows})
            if not matched_cat_biz_ids:
                return {"items": [], "total": 0, "status_counts": status_counts}

        term = (q or "").strip().lower()
        start = max(0, (page - 1) * page_size)

        query = (
            client.table("businesses")
            .select(summary_cols, count="exact")
            .is_("deleted_at", "null")
        )
        if status_filter == "active_queue":
            query = query.in_("application_status", ["submitted", "under_review"])
        elif status_filter:
            query = query.eq("application_status", status_filter)
        if district_id:
            query = query.eq("district_id", district_id)
        if matched_cat_biz_ids is not None:
            query = query.in_("id", matched_cat_biz_ids)

        query = query.order("submitted_at", desc=True).order("created_at", desc=True)

        if not term:
            res = query.range(start, start + page_size - 1).execute()
            page_rows = [dict(r) for r in (res.data or [])]
            total = int(res.count if res.count is not None else len(page_rows))
            owner_map: dict[str, dict[str, Any]] = {}
        else:
            all_rows = [dict(r) for r in (query.execute().data or [])]
            if not all_rows:
                return {"items": [], "total": 0, "status_counts": status_counts}
            owner_ids = list({str(r["owner_user_id"]) for r in all_rows})
            owners = (
                client.table("profiles")
                .select("id, full_name, email")
                .in_("id", owner_ids)
                .execute()
                .data
                or []
            )
            owner_map = {str(o["id"]): dict(o) for o in owners}
            matched_rows = []
            for r in all_rows:
                owner = owner_map.get(str(r["owner_user_id"]), {})
                hay = " ".join(
                    [
                        str(r.get("business_name") or ""),
                        str(r.get("registration_ref") or ""),
                        str(r.get("locality") or ""),
                        str(owner.get("full_name") or ""),
                        str(owner.get("email") or ""),
                    ]
                ).lower()
                if term in hay:
                    matched_rows.append(r)
            total = len(matched_rows)
            page_rows = matched_rows[start : start + page_size]

        if not page_rows:
            return {"items": [], "total": total, "status_counts": status_counts}

        page_biz_ids = [str(r["id"]) for r in page_rows]
        page_dist_ids = [str(r["district_id"]) for r in page_rows if r.get("district_id")]
        page_owner_ids = [str(r["owner_user_id"]) for r in page_rows if str(r["owner_user_id"]) not in owner_map]

        # Hydrate only the visible paginated slice concurrently
        with ThreadPoolExecutor(max_workers=4) as pool:
            f_dist = pool.submit(self.get_district_and_taluk_names, page_dist_ids, [])
            f_map = pool.submit(
                lambda: client.table("business_category_mappings")
                .select("business_id, category_id")
                .in_("business_id", page_biz_ids)
                .execute()
                .data
                or []
            )
            f_docs = pool.submit(
                lambda: client.table("business_documents")
                .select("business_id, verification_status")
                .in_("business_id", page_biz_ids)
                .eq("is_archived", False)
                .execute()
                .data
                or []
            )
            f_owners = (
                pool.submit(
                    lambda: client.table("profiles")
                    .select("id, full_name, email")
                    .in_("id", list(set(page_owner_ids)))
                    .execute()
                    .data
                    or []
                )
                if page_owner_ids
                else None
            )

            dist_map, _ = f_dist.result()
            mappings = f_map.result()
            docs = f_docs.result()
            if f_owners:
                for o in f_owners.result():
                    owner_map[str(o["id"])] = dict(o)

        cats_by_biz: dict[str, list[dict[str, str]]] = {}
        for m in mappings:
            c = cat_map.get(str(m["category_id"]))
            if c:
                cats_by_biz.setdefault(str(m["business_id"]), []).append(c)

        doc_counts: dict[str, tuple[int, int]] = {}
        for d in docs:
            bid = str(d["business_id"])
            tot, pend = doc_counts.get(bid, (0, 0))
            doc_counts[bid] = (tot + 1, pend + (1 if d.get("verification_status") == "pending" else 0))

        items = []
        for r in page_rows:
            bid = str(r["id"])
            owner = owner_map.get(str(r["owner_user_id"]), {})
            b_cats = cats_by_biz.get(bid, [])
            tot_docs, pend_docs = doc_counts.get(bid, (0, 0))
            items.append(
                {
                    "id": bid,
                    "registration_ref": str(r["registration_ref"]),
                    "slug": str(r["slug"]),
                    "business_name": str(r["business_name"]),
                    "owner_user_id": str(r["owner_user_id"]),
                    "owner_name": owner.get("full_name"),
                    "owner_email": owner.get("email"),
                    "district_name": dist_map.get(str(r.get("district_id") or "")),
                    "locality": r.get("locality"),
                    "verification_status": str(r["verification_status"]),
                    "application_status": str(r.get("application_status") or "draft"),
                    "publication_status": str(r["publication_status"]),
                    "current_version": int(r.get("current_version") or 1),
                    "category_names": [c["name"] for c in b_cats],
                    "document_count": tot_docs,
                    "pending_document_count": pend_docs,
                    "submitted_at": r.get("submitted_at"),
                    "registered_at": r.get("registered_at"),
                    "last_decision_reason": r.get("last_decision_reason"),
                }
            )

        return {
            "items": items,
            "total": total,
            "status_counts": status_counts,
        }

    def update_document_decision(
        self,
        *,
        business_id: str,
        document_id: str,
        admin_user_id: str,
        decision: str,
        rejection_reason: str | None,
        internal_note: str | None,
        current_ver_status: str,
        current_app_status: str,
    ) -> dict[str, Any]:
        client = self._service()
        now_iso = datetime.now(timezone.utc).isoformat()
        res = (
            client.table("business_documents")
            .update(
                {
                    "verification_status": decision,
                    "verified_by": admin_user_id,
                    "verified_at": now_iso,
                    "rejection_reason": rejection_reason if decision == "rejected" else None,
                }
            )
            .eq("id", document_id)
            .eq("business_id", business_id)
            .execute()
        )
        if not res.data:
            raise RuntimeError("Document not found for business.")

        client.table("business_verifications").insert(
            {
                "business_id": business_id,
                "previous_status": current_ver_status,
                "new_status": current_ver_status,
                "previous_app_status": current_app_status,
                "new_app_status": current_app_status,
                "decision_action": "document_decision",
                "document_id": document_id,
                "reviewed_by": admin_user_id,
                "review_notes": internal_note,
                "rejection_reason": rejection_reason,
                "reviewed_at": now_iso,
            }
        ).execute()
        if internal_note:
            self.add_admin_note(business_id=business_id, admin_user_id=admin_user_id, note=internal_note)
        return dict(res.data[0])

    def update_category_decision(
        self,
        *,
        business_id: str,
        category_id: str,
        admin_user_id: str,
        decision: str,
        reason: str | None,
        internal_note: str | None,
        current_ver_status: str,
        current_app_status: str,
    ) -> dict[str, Any]:
        client = self._service()
        now_iso = datetime.now(timezone.utc).isoformat()
        res = (
            client.table("business_category_mappings")
            .update(
                {
                    "verification_status": decision,
                    "reviewed_by": admin_user_id,
                    "reviewed_at": now_iso,
                    "decision_reason": reason,
                }
            )
            .eq("business_id", business_id)
            .eq("category_id", category_id)
            .execute()
        )
        if not res.data:
            raise RuntimeError("Category mapping not found for business.")

        client.table("business_verifications").insert(
            {
                "business_id": business_id,
                "previous_status": current_ver_status,
                "new_status": current_ver_status,
                "previous_app_status": current_app_status,
                "new_app_status": current_app_status,
                "decision_action": "category_decision",
                "category_id": category_id,
                "reviewed_by": admin_user_id,
                "review_notes": internal_note,
                "rejection_reason": reason,
                "reviewed_at": now_iso,
            }
        ).execute()
        if internal_note:
            self.add_admin_note(business_id=business_id, admin_user_id=admin_user_id, note=internal_note)
        return dict(res.data[0])

    def apply_admin_business_transition(
        self,
        *,
        business_id: str,
        admin_user_id: str,
        action: str,
        prev_ver_status: str,
        new_ver_status: str,
        prev_app_status: str,
        new_app_status: str,
        new_pub_status: str,
        reason: str | None,
        internal_note: str | None,
        current_version: int,
        approved_category_ids: list[str] | None = None,
    ) -> None:
        client = self._service()
        now_iso = datetime.now(timezone.utc).isoformat()

        biz_update: dict[str, Any] = {
            "verification_status": new_ver_status,
            "application_status": new_app_status,
            "publication_status": new_pub_status,
            "last_decision_reason": reason,
            "last_reviewed_by": admin_user_id,
            "last_reviewed_at": now_iso,
        }
        if new_app_status == "under_review":
            biz_update["under_review_at"] = now_iso
        elif new_app_status == "approved":
            biz_update["approved_at"] = now_iso
            biz_update["onboarding_completed"] = True
        elif new_app_status == "suspended":
            biz_update["suspended_at"] = now_iso

        # Optimistic concurrency guard: only transition if current status matches expected prev_app_status
        upd_res = (
            client.table("businesses")
            .update(biz_update)
            .eq("id", business_id)
            .eq("application_status", prev_app_status)
            .execute()
        )
        if not upd_res.data:
            raise RuntimeError("STATUS_CONFLICT")

        # Sync category verification statuses on business-level transitions
        if new_app_status == "under_review":
            (
                client.table("business_category_mappings")
                .update({"verification_status": "under_review"})
                .eq("business_id", business_id)
                .in_("verification_status", ["submitted", "draft"])
                .execute()
            )
        elif new_app_status == "correction_required":
            (
                client.table("business_category_mappings")
                .update({"verification_status": "correction_required", "decision_reason": reason})
                .eq("business_id", business_id)
                .in_("verification_status", ["submitted", "under_review"])
                .execute()
            )
        elif new_app_status == "approved":
            if action == "reinstate":
                (
                    client.table("business_category_mappings")
                    .update({"verification_status": "approved", "reviewed_by": admin_user_id, "reviewed_at": now_iso})
                    .eq("business_id", business_id)
                    .eq("verification_status", "suspended")
                    .execute()
                )
            elif approved_category_ids is not None:
                (
                    client.table("business_category_mappings")
                    .update(
                        {
                            "verification_status": "approved",
                            "reviewed_by": admin_user_id,
                            "reviewed_at": now_iso,
                            "decision_reason": None,
                        }
                    )
                    .eq("business_id", business_id)
                    .in_("category_id", approved_category_ids)
                    .execute()
                )
            else:
                (
                    client.table("business_category_mappings")
                    .update(
                        {
                            "verification_status": "approved",
                            "reviewed_by": admin_user_id,
                            "reviewed_at": now_iso,
                            "decision_reason": None,
                        }
                    )
                    .eq("business_id", business_id)
                    .in_("verification_status", ["submitted", "under_review", "correction_required"])
                    .execute()
                )
        elif new_app_status == "rejected":
            (
                client.table("business_category_mappings")
                .update(
                    {
                        "verification_status": "rejected",
                        "reviewed_by": admin_user_id,
                        "reviewed_at": now_iso,
                        "decision_reason": reason,
                    }
                )
                .eq("business_id", business_id)
                .execute()
            )
        elif new_app_status == "suspended":
            (
                client.table("business_category_mappings")
                .update(
                    {
                        "verification_status": "suspended",
                        "reviewed_by": admin_user_id,
                        "reviewed_at": now_iso,
                        "decision_reason": reason,
                    }
                )
                .eq("business_id", business_id)
                .eq("verification_status", "approved")
                .execute()
            )

        app_update: dict[str, Any] = {
            "application_status": new_app_status,
            "reviewed_at": now_iso,
            "reviewed_by": admin_user_id,
            "decision_reason": reason,
        }
        if new_app_status == "under_review":
            app_update["under_review_at"] = now_iso
        client.table("business_applications").update(app_update).eq("business_id", business_id).execute()

        client.table("business_verifications").insert(
            {
                "business_id": business_id,
                "previous_status": prev_ver_status,
                "new_status": new_ver_status,
                "previous_app_status": prev_app_status,
                "new_app_status": new_app_status,
                "decision_action": action,
                "application_version": current_version,
                "reviewed_by": admin_user_id,
                "review_notes": internal_note,
                "rejection_reason": reason,
                "reviewed_at": now_iso,
            }
        ).execute()

        if internal_note:
            self.add_admin_note(business_id=business_id, admin_user_id=admin_user_id, note=internal_note)

    def add_admin_note(self, *, business_id: str, admin_user_id: str, note: str) -> None:
        cleaned = note.strip()
        if not cleaned:
            return
        app_rows = (
            self._service()
            .table("business_applications")
            .select("id")
            .eq("business_id", business_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        self._service().table("business_admin_notes").insert(
            {
                "business_id": business_id,
                "application_id": str(app_rows[0]["id"]) if app_rows else None,
                "author_admin_id": admin_user_id,
                "note": cleaned[:2000],
            }
        ).execute()
