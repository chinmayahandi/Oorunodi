"""RLS-enforced public tourism repository querying Supabase via anon client."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date
import hashlib
import logging
import math
import re
import threading
import time
from typing import Any, Callable
import uuid

from fastapi import status
from supabase import Client

from app.core.exceptions import AppException
from app.integrations.supabase import get_anon_supabase_client, get_service_supabase_client
from app.schemas.public import (
    ContactInquiryRequest,
    ContactInquiryResponse,
    PaginatedData,
    PaginationMeta,
    PublicBusinessDetail,
    PublicBusinessSummary,
    PublicCategoryDetail,
    PublicCategoryItem,
    PublicCultureItem,
    PublicDestinationDetail,
    PublicDestinationSummary,
    PublicDistrictDetail,
    PublicDistrictSummary,
    PublicEventItem,
    PublicHomeData,
    PublicImageItem,
    PublicMapMarker,
    PublicReviewItem,
    PublicSearchResultItem,
    PublicSearchSuggestion,
    PublicSeasonalPricingItem,
    PublicServiceAvailabilitySummary,
    PublicServiceDetail,
    PublicServicePricingItem,
    PublicServiceSummary,
    PublicStateItem,
    PublicTalukItem,
)
from app.schemas.service import compute_discount_percent

logger = logging.getLogger("oorunodi.repositories.public")

# Short-lived, thread-safe public lookup cache (never stores private/user records).
# Bypassed automatically when a test injects an explicit mock anon_client.
_CACHE_LOCK = threading.Lock()
_PUBLIC_LOOKUP_CACHE: dict[str, tuple[float, Any]] = {}


def invalidate_public_cache(prefix: str | None = None) -> None:
    """Clear in-memory public reference caches immediately after admin/business mutations."""
    with _CACHE_LOCK:
        if prefix is None:
            _PUBLIC_LOOKUP_CACHE.clear()
        else:
            for key in [k for k in _PUBLIC_LOOKUP_CACHE if k.startswith(prefix)]:
                _PUBLIC_LOOKUP_CACHE.pop(key, None)


def _run_parallel(tasks: dict[str, Callable[[], Any]]) -> dict[str, Any]:
    """Execute independent read-only DB calls concurrently with bounded worker threads."""
    if len(tasks) <= 1:
        return {k: fn() for k, fn in tasks.items()}
    results: dict[str, Any] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(tasks))) as pool:
        futures = {name: pool.submit(fn) for name, fn in tasks.items()}
        for name, future in futures.items():
            results[name] = future.result()
    return results

CATEGORY_DETAIL_TABLE_MAP: dict[str, str] = {
    "accommodation": "accommodation_details",
    "tourist-guides": "tourist_guide_details",
    "cultural-activities": "cultural_activity_details",
    "local-food": "food_service_details",
    "adventure-tourism": "adventure_service_details",
    "transportation": "transportation_details",
    "handicrafts": "handicraft_details",
    "rural-tourism": "rural_tourism_details",
}


def _sanitize_search_term(raw: str | None) -> str:
    """Remove PostgREST filter control characters from user search input."""
    if not raw:
        return ""
    cleaned = re.sub(r"[(),\"'\\;%]+", " ", raw).strip()
    return cleaned[:100]


def _paginate(items: list[Any], page: int, page_size: int, total: int | None = None) -> tuple[list[Any], PaginationMeta]:
    resolved_total = len(items) if total is None else total
    total_pages = math.ceil(resolved_total / page_size) if resolved_total > 0 else 0
    return items, PaginationMeta(
        page=page,
        page_size=page_size,
        total=resolved_total,
        total_pages=total_pages,
    )


def _to_float(val: Any) -> float | None:
    if val is None:
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _safe_query_cat_details(client: Client, business_id: str) -> list[dict[str, Any]]:
    try:
        return (
            client.table("business_category_details")
            .select("category_id, category_slug, details")
            .eq("business_id", business_id)
            .execute()
            .data
            or []
        )
    except Exception:
        return []


class PublicRepository:
    """Public read-only tourism queries executed with anon RLS client."""

    def __init__(
        self,
        anon_client: Client | None = None,
        service_client: Client | None = None,
    ) -> None:
        self._anon_client = anon_client
        self._service_client = service_client

    def _anon(self) -> Client:
        return self._anon_client or get_anon_supabase_client()

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def _cache_get(self, key: str) -> Any | None:
        if self._anon_client is not None:
            return None
        now = time.monotonic()
        with _CACHE_LOCK:
            entry = _PUBLIC_LOOKUP_CACHE.get(key)
            if entry and entry[0] > now:
                return entry[1]
            if entry:
                _PUBLIC_LOOKUP_CACHE.pop(key, None)
        return None

    def _cache_set(self, key: str, value: Any, ttl_seconds: float) -> Any:
        if self._anon_client is not None:
            return value
        with _CACHE_LOCK:
            _PUBLIC_LOOKUP_CACHE[key] = (time.monotonic() + ttl_seconds, value)
        return value

    def _district_lookup(self) -> dict[str, dict[str, Any]]:
        cached = self._cache_get("districts_lookup")
        if cached is not None:
            return cached
        try:
            rows = (
                self._anon()
                .table("districts")
                .select("id, name, name_kn, slug, region, code")
                .eq("is_active", True)
                .execute()
                .data
                or []
            )
        except Exception as exc:
            logger.warning("District lookup fallback (%s): selecting pre-0010 columns.", type(exc).__name__)
            rows = (
                self._anon()
                .table("districts")
                .select("id, name, name_kn, region, code")
                .eq("is_active", True)
                .execute()
                .data
                or []
            )
        result: dict[str, dict[str, Any]] = {}
        for r in rows:
            item = dict(r)
            if not item.get("slug"):
                item["slug"] = re.sub(r"[^a-z0-9]+", "-", str(item["name"]).lower()).strip("-")
            result[str(item["id"])] = item
        return self._cache_set("districts_lookup", result, 120.0)

    def _category_lookup(self) -> dict[str, dict[str, Any]]:
        cached = self._cache_get("categories_lookup")
        if cached is not None:
            return cached
        rows = (
            self._anon()
            .table("business_categories")
            .select("id, slug, name, name_kn, description, icon_name, display_order")
            .eq("is_active", True)
            .order("display_order")
            .execute()
            .data
            or []
        )
        return self._cache_set("categories_lookup", {str(r["id"]): dict(r) for r in rows}, 120.0)

    def _approved_business_map(self) -> dict[str, dict[str, Any]]:
        cached = self._cache_get("approved_businesses_map")
        if cached is not None:
            return cached
        rows = (
            self._anon()
            .table("businesses")
            .select(
                "id, registration_ref, slug, business_name, description, "
                "district_id, locality, verification_status, publication_status"
            )
            .eq("verification_status", "approved")
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .execute()
            .data
            or []
        )
        return self._cache_set("approved_businesses_map", {str(r["id"]): dict(r) for r in rows}, 30.0)

    def list_states(self) -> list[PublicStateItem]:
        rows = (
            self._anon()
            .table("states")
            .select("id, code, name, name_kn, country")
            .eq("is_active", True)
            .order("name")
            .execute()
            .data
            or []
        )
        return [PublicStateItem(**r) for r in rows]

    def list_taluks(
        self, *, district_id: str | None = None, district_slug: str | None = None
    ) -> list[PublicTalukItem]:
        resolved_district_id = district_id
        if not resolved_district_id and district_slug:
            d_rows = (
                self._anon()
                .table("districts")
                .select("id")
                .eq("slug", district_slug.strip())
                .eq("is_active", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not d_rows:
                return []
            resolved_district_id = str(d_rows[0]["id"])

        query = self._anon().table("taluks").select("id, district_id, name, name_kn").eq("is_active", True)
        if resolved_district_id:
            query = query.eq("district_id", resolved_district_id)
        rows = query.order("name").execute().data or []
        return [PublicTalukItem(**r) for r in rows]

    def list_districts(
        self,
        *,
        q: str | None = None,
        region: str | None = None,
        tourism_type: str | None = None,
        featured: bool | None = None,
        sort: str = "featured",
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicDistrictSummary]:
        client = self._anon()
        term = _sanitize_search_term(q)
        def _fetch_district_rows() -> list[dict[str, Any]]:
            select_cols = (
                "id, code, slug, name, name_kn, region, overview, overview_kn, "
                "tourism_types, cover_image_url, image_attribution, latitude, longitude, is_featured"
            )
            try:
                query = client.table("districts").select(select_cols).eq("is_active", True)
                if region:
                    query = query.ilike("region", f"%{_sanitize_search_term(region)}%")
                if featured is not None:
                    query = query.eq("is_featured", featured)
                if tourism_type:
                    query = query.contains("tourism_types", [tourism_type.strip().lower()])
                if term:
                    query = query.or_(f"name.ilike.%{term}%,name_kn.ilike.%{term}%,overview.ilike.%{term}%,region.ilike.%{term}%")

                if sort == "alpha_desc":
                    query = query.order("name", desc=True)
                elif sort == "alpha_asc":
                    query = query.order("name", desc=False)
                else:
                    query = query.order("is_featured", desc=True).order("name", desc=False)

                return query.execute().data or []
            except Exception as exc:
                logger.warning("Districts query fallback (%s): using pre-0010 schema compatibility.", type(exc).__name__)
                fallback_rows = client.table("districts").select("*").eq("is_active", True).order("name").execute().data or []
                if region:
                    r_low = _sanitize_search_term(region).lower()
                    fallback_rows = [r for r in fallback_rows if r_low in str(r.get("region") or "").lower()]
                if term:
                    t_low = term.lower()
                    fallback_rows = [
                        r
                        for r in fallback_rows
                        if t_low in str(r.get("name") or "").lower()
                        or t_low in str(r.get("name_kn") or "").lower()
                        or t_low in str(r.get("region") or "").lower()
                    ]
                if sort == "alpha_desc":
                    fallback_rows = sorted(fallback_rows, key=lambda r: str(r.get("name") or ""), reverse=True)
                return fallback_rows

        def _fetch_dest_counts() -> dict[str, int]:
            dest_rows = (
                client.table("destinations")
                .select("district_id")
                .eq("publication_status", "published")
                .is_("deleted_at", "null")
                .execute()
                .data
                or []
            )
            counts: dict[str, int] = {}
            for d in dest_rows:
                did = str(d["district_id"])
                counts[did] = counts.get(did, 0) + 1
            return counts

        def _fetch_biz_counts() -> dict[str, int]:
            biz_map = self._approved_business_map()
            counts: dict[str, int] = {}
            for b in biz_map.values():
                if b.get("district_id"):
                    did = str(b["district_id"])
                    counts[did] = counts.get(did, 0) + 1
            return counts

        parallel = _run_parallel(
            {
                "rows": _fetch_district_rows,
                "dest_counts": _fetch_dest_counts,
                "biz_counts": _fetch_biz_counts,
            }
        )
        rows = parallel["rows"]
        dest_counts = parallel["dest_counts"]
        biz_counts = parallel["biz_counts"]

        total = len(rows)
        start = (page - 1) * page_size
        sliced = rows[start : start + page_size]

        items = [
            PublicDistrictSummary(
                id=str(r["id"]),
                code=str(r["code"]),
                slug=str(r.get("slug") or r["name"].lower().replace(" ", "-")),
                name=str(r["name"]),
                name_kn=r.get("name_kn"),
                region=r.get("region"),
                overview=r.get("overview"),
                overview_kn=r.get("overview_kn"),
                tourism_types=list(r.get("tourism_types") or []),
                cover_image_url=r.get("cover_image_url"),
                image_attribution=r.get("image_attribution"),
                latitude=_to_float(r.get("latitude")),
                longitude=_to_float(r.get("longitude")),
                is_featured=bool(r.get("is_featured", False)),
                destination_count=dest_counts.get(str(r["id"]), 0),
                business_count=biz_counts.get(str(r["id"]), 0),
            )
            for r in sliced
        ]
        _, meta = _paginate(items, page, page_size, total)
        return PaginatedData(items=items, pagination=meta)

    def get_district_by_slug(self, slug: str) -> PublicDistrictDetail:
        client = self._anon()
        target = slug.strip().lower()
        try:
            rows = (
                client.table("districts")
                .select("*")
                .eq("slug", target)
                .eq("is_active", True)
                .limit(1)
                .execute()
                .data
                or []
            )
        except Exception as exc:
            logger.warning("District detail fallback (%s): matching derived slug.", type(exc).__name__)
            all_rows = client.table("districts").select("*").eq("is_active", True).execute().data or []
            rows = [
                row
                for row in all_rows
                if re.sub(r"[^a-z0-9]+", "-", str(row.get("name") or "").lower()).strip("-") == target
            ]
        if not rows:
            raise AppException(
                message="Karnataka district not found.",
                code="DISTRICT_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        r = rows[0]
        did = str(r["id"])
        resolved_slug = str(
            r.get("slug") or re.sub(r"[^a-z0-9]+", "-", str(r["name"]).lower()).strip("-")
        )

        # Warm district lookup once so child queries reuse it in parallel
        self._district_lookup()
        bundle = _run_parallel(
            {
                "taluks": lambda: self.list_taluks(district_id=did),
                "destinations": lambda: self.list_destinations(district_slug=resolved_slug, page=1, page_size=50).items,
                "businesses": lambda: self.list_businesses(district_slug=resolved_slug, page=1, page_size=24).items,
                "culture": lambda: self.list_culture(district_slug=resolved_slug, page=1, page_size=20).items,
                "events": lambda: self.list_events(district_slug=resolved_slug, page=1, page_size=20).items,
                "categories": self.list_categories,
            }
        )
        taluks = bundle["taluks"]
        destinations = bundle["destinations"]
        businesses = bundle["businesses"]
        culture = bundle["culture"]
        events = bundle["events"]
        categories = bundle["categories"]

        return PublicDistrictDetail(
            id=did,
            code=str(r["code"]),
            slug=resolved_slug,
            name=str(r["name"]),
            name_kn=r.get("name_kn"),
            region=r.get("region"),
            overview=r.get("overview"),
            overview_kn=r.get("overview_kn"),
            tourism_types=list(r.get("tourism_types") or []),
            cover_image_url=r.get("cover_image_url"),
            image_attribution=r.get("image_attribution"),
            latitude=_to_float(r.get("latitude")),
            longitude=_to_float(r.get("longitude")),
            is_featured=bool(r.get("is_featured", False)),
            destination_count=len(destinations),
            business_count=len(businesses),
            historical_background=r.get("historical_background"),
            geographical_info=r.get("geographical_info"),
            culture_summary=r.get("culture_summary"),
            traditional_food=r.get("traditional_food"),
            local_handicrafts=r.get("local_handicrafts"),
            source_reference=r.get("source_reference"),
            taluks=taluks,
            destinations=destinations,
            businesses=businesses,
            culture_highlights=culture,
            events=events,
            available_categories=categories,
        )

    def _hydrate_destinations(self, rows: list[dict[str, Any]]) -> list[PublicDestinationSummary]:
        if not rows:
            return []
        districts = self._district_lookup()
        dest_ids = [str(r["id"]) for r in rows]
        img_rows = (
            self._anon()
            .table("destination_images")
            .select("destination_id, secure_url, alt_text, is_primary, sort_order")
            .in_("destination_id", dest_ids)
            .order("is_primary", desc=True)
            .order("sort_order", desc=False)
            .execute()
            .data
            or []
        )
        primary_imgs: dict[str, dict[str, Any]] = {}
        for img in img_rows:
            did = str(img["destination_id"])
            if did not in primary_imgs:
                primary_imgs[did] = img

        items: list[PublicDestinationSummary] = []
        for r in rows:
            did = str(r["id"])
            dist = districts.get(str(r["district_id"]), {})
            img = primary_imgs.get(did, {})
            items.append(
                PublicDestinationSummary(
                    id=did,
                    slug=str(r["slug"]),
                    name=str(r["name"]),
                    name_kn=r.get("name_kn"),
                    district_id=str(r["district_id"]),
                    district_name=dist.get("name"),
                    district_slug=dist.get("slug"),
                    locality=r.get("locality"),
                    description=str(r["description"]),
                    description_kn=r.get("description_kn"),
                    tourism_types=list(r.get("tourism_types") or []),
                    best_time_to_visit=r.get("best_time_to_visit"),
                    best_time_to_visit_kn=r.get("best_time_to_visit_kn"),
                    latitude=_to_float(r.get("latitude")),
                    longitude=_to_float(r.get("longitude")),
                    primary_image_url=img.get("secure_url"),
                    primary_image_alt=img.get("alt_text"),
                    is_featured=bool(r.get("is_featured", False)),
                )
            )
        return items

    def list_destinations(
        self,
        *,
        q: str | None = None,
        district_slug: str | None = None,
        taluk_id: str | None = None,
        tourism_type: str | None = None,
        featured: bool | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicDestinationSummary]:
        client = self._anon()
        query = (
            client.table("destinations")
            .select(
                "id, slug, name, name_kn, district_id, locality, description, description_kn, "
                "tourism_types, best_time_to_visit, best_time_to_visit_kn, latitude, longitude, is_featured"
            )
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
        )

        if district_slug:
            dist = next(
                (d for d in self._district_lookup().values() if d.get("slug") == district_slug.strip()),
                None,
            )
            if not dist:
                _, meta = _paginate([], page, page_size, 0)
                return PaginatedData(items=[], pagination=meta)
            query = query.eq("district_id", dist["id"])

        if taluk_id:
            query = query.eq("taluk_id", taluk_id)
        if featured is not None:
            query = query.eq("is_featured", featured)
        if tourism_type:
            query = query.contains("tourism_types", [tourism_type.strip().lower()])
        term = _sanitize_search_term(q)
        if term:
            query = query.or_(
                f"name.ilike.%{term}%,name_kn.ilike.%{term}%,locality.ilike.%{term}%,description.ilike.%{term}%"
            )

        rows = query.order("is_featured", desc=True).order("name").execute().data or []
        total = len(rows)
        start = (page - 1) * page_size
        items = self._hydrate_destinations(rows[start : start + page_size])
        _, meta = _paginate(items, page, page_size, total)
        return PaginatedData(items=items, pagination=meta)

    def get_destination_by_slug(self, slug: str) -> PublicDestinationDetail:
        client = self._anon()
        rows = (
            client.table("destinations")
            .select("*")
            .eq("slug", slug.strip())
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            raise AppException(
                message="Tourist destination not found.",
                code="DESTINATION_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        r = rows[0]
        did = str(r["id"])
        districts = self._district_lookup()
        dist = districts.get(str(r["district_id"]), {})

        def _fetch_dest_images() -> list[dict[str, Any]]:
            return (
                client.table("destination_images")
                .select("id, secure_url, alt_text, alt_text_kn, attribution, is_primary")
                .eq("destination_id", did)
                .order("is_primary", desc=True)
                .order("sort_order")
                .execute()
                .data
                or []
            )

        def _fetch_nearby_dests() -> list[PublicDestinationSummary]:
            nearby_rows = (
                client.table("destinations")
                .select(
                    "id, slug, name, name_kn, district_id, locality, description, "
                    "description_kn, tourism_types, best_time_to_visit, best_time_to_visit_kn, "
                    "latitude, longitude, is_featured"
                )
                .eq("district_id", r["district_id"])
                .neq("id", did)
                .eq("publication_status", "published")
                .is_("deleted_at", "null")
                .limit(4)
                .execute()
                .data
                or []
            )
            return self._hydrate_destinations(nearby_rows)

        bundle = _run_parallel(
            {
                "images": _fetch_dest_images,
                "nearby_destinations": _fetch_nearby_dests,
                "nearby_businesses": lambda: (
                    self.list_businesses(district_slug=dist.get("slug"), page=1, page_size=6).items
                    if dist.get("slug")
                    else []
                ),
            }
        )
        img_rows = bundle["images"]
        images = [
            PublicImageItem(
                id=str(i["id"]),
                secure_url=str(i["secure_url"]),
                alt_text=i.get("alt_text"),
                alt_text_kn=i.get("alt_text_kn"),
                attribution=i.get("attribution"),
                is_primary=bool(i.get("is_primary", False)),
            )
            for i in img_rows
        ]
        primary_img = images[0] if images else None
        nearby_destinations = bundle["nearby_destinations"]
        nearby_businesses = bundle["nearby_businesses"]

        return PublicDestinationDetail(
            id=did,
            slug=str(r["slug"]),
            name=str(r["name"]),
            name_kn=r.get("name_kn"),
            district_id=str(r["district_id"]),
            district_name=dist.get("name"),
            district_slug=dist.get("slug"),
            locality=r.get("locality"),
            description=str(r["description"]),
            description_kn=r.get("description_kn"),
            tourism_types=list(r.get("tourism_types") or []),
            best_time_to_visit=r.get("best_time_to_visit"),
            best_time_to_visit_kn=r.get("best_time_to_visit_kn"),
            latitude=_to_float(r.get("latitude")),
            longitude=_to_float(r.get("longitude")),
            primary_image_url=primary_img.secure_url if primary_img else None,
            primary_image_alt=primary_img.alt_text if primary_img else None,
            is_featured=bool(r.get("is_featured", False)),
            historical_info=r.get("historical_info"),
            historical_info_kn=r.get("historical_info_kn"),
            cultural_info=r.get("cultural_info"),
            cultural_info_kn=r.get("cultural_info_kn"),
            main_attractions=list(r.get("main_attractions") or []),
            visiting_hours=r.get("visiting_hours"),
            entry_fees=r.get("entry_fees"),
            accessibility_info=r.get("accessibility_info"),
            visitor_guidelines=list(r.get("visitor_guidelines") or []),
            source_references=list(r.get("source_references") or []),
            images=images,
            nearby_destinations=nearby_destinations,
            nearby_businesses=nearby_businesses,
        )

    def list_categories(self) -> list[PublicCategoryItem]:
        cats = list(self._category_lookup().values())
        approved_businesses = set(self._approved_business_map().keys())
        counts: dict[str, int] = {}

        if approved_businesses:
            svc_rows = (
                self._anon()
                .table("services")
                .select("category_id, business_id")
                .eq("publication_status", "published")
                .eq("is_active", True)
                .is_("deleted_at", "null")
                .execute()
                .data
                or []
            )
            for s in svc_rows:
                if str(s["business_id"]) in approved_businesses:
                    cid = str(s["category_id"])
                    counts[cid] = counts.get(cid, 0) + 1

        return [
            PublicCategoryItem(
                id=str(c["id"]),
                slug=str(c["slug"]),
                name=str(c["name"]),
                name_kn=str(c["name_kn"]),
                description=str(c["description"]),
                icon_name=str(c["icon_name"]),
                display_order=int(c["display_order"]),
                published_service_count=counts.get(str(c["id"]), 0),
            )
            for c in cats
        ]

    def get_category_by_slug(
        self,
        slug: str,
        *,
        q: str | None = None,
        district_slug: str | None = None,
        min_price_paise: int | None = None,
        max_price_paise: int | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> PublicCategoryDetail:
        categories = self.list_categories()
        cat = next((c for c in categories if c.slug == slug.strip()), None)
        if not cat:
            raise AppException(
                message="Service category not found.",
                code="CATEGORY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        services = self.list_services(
            category_slug=cat.slug,
            q=q,
            district_slug=district_slug,
            min_price_paise=min_price_paise,
            max_price_paise=max_price_paise,
            page=page,
            page_size=page_size,
        )
        return PublicCategoryDetail(category=cat, services=services)

    def _hydrate_services(self, rows: list[dict[str, Any]]) -> list[PublicServiceSummary]:
        if not rows:
            return []
        client = self._anon()
        businesses = self._approved_business_map()
        districts = self._district_lookup()
        categories = {c["slug"]: c for c in self._category_lookup().values()}

        eligible_biz_rows = [r for r in rows if str(r["business_id"]) in businesses]
        if not eligible_biz_rows:
            return []

        eligible_biz_ids = list({str(r["business_id"]) for r in eligible_biz_rows})
        mapping_rows = (
            client.table("business_category_mappings")
            .select("business_id, category_id, verification_status")
            .in_("business_id", eligible_biz_ids)
            .execute()
            .data
            or []
        )
        approved_pairs = {
            (str(m["business_id"]), str(m["category_id"]))
            for m in mapping_rows
            if m.get("verification_status") is None or str(m.get("verification_status")) == "approved"
        }
        eligible_rows = [
            r
            for r in eligible_biz_rows
            if (str(r["business_id"]), str(r["category_id"])) in approved_pairs
        ]
        if not eligible_rows:
            return []

        service_ids = [str(r["id"]) for r in eligible_rows]
        by_cat: dict[str, list[str]] = {}
        for r in eligible_rows:
            by_cat.setdefault(str(r["category_slug"]), []).append(str(r["id"]))

        def _fetch_svc_images() -> list[dict[str, Any]]:
            return (
                client.table("service_images")
                .select("service_id, secure_url, is_primary, sort_order")
                .in_("service_id", service_ids)
                .eq("is_active", True)
                .order("is_primary", desc=True)
                .order("sort_order")
                .execute()
                .data
                or []
            )

        def _fetch_svc_pricing() -> list[dict[str, Any]]:
            return (
                client.table("service_pricing")
                .select("service_id, base_amount_paise, discounted_amount_paise, unit_type")
                .in_("service_id", service_ids)
                .eq("is_active", True)
                .order("base_amount_paise")
                .execute()
                .data
                or []
            )

        def _fetch_svc_scheds() -> list[dict[str, Any]]:
            try:
                return (
                    client.table("service_availability_schedules")
                    .select("service_id, availability_mode, available_weekdays, default_capacity, is_temporarily_unavailable")
                    .in_("service_id", service_ids)
                    .execute()
                    .data
                    or []
                )
            except Exception:
                return []

        tasks: dict[str, Callable[[], Any]] = {
            "images": _fetch_svc_images,
            "pricing": _fetch_svc_pricing,
            "scheds": _fetch_svc_scheds,
        }
        for cat_slug, sids in by_cat.items():
            table_name = CATEGORY_DETAIL_TABLE_MAP.get(cat_slug)
            if table_name:
                tasks[f"cat:{cat_slug}"] = (
                    lambda tn=table_name, ids=sids: client.table(tn)
                    .select("*")
                    .in_("service_id", ids)
                    .execute()
                    .data
                    or []
                )

        bundle = _run_parallel(tasks)
        primary_imgs: dict[str, str] = {}
        for img in bundle["images"]:
            sid = str(img["service_id"])
            if sid not in primary_imgs:
                primary_imgs[sid] = str(img["secure_url"])

        min_pricing: dict[str, dict[str, Any]] = {}
        for pr in bundle["pricing"]:
            sid = str(pr["service_id"])
            if sid not in min_pricing:
                min_pricing[sid] = pr

        details_by_service: dict[str, dict[str, Any]] = {}
        for key, d_rows in bundle.items():
            if not key.startswith("cat:"):
                continue
            for dr in d_rows:
                details_by_service[str(dr["service_id"])] = {
                    k: v
                    for k, v in dr.items()
                    if k not in ("service_id", "category_slug", "created_at", "updated_at")
                }

        sched_by_service = {str(sc["service_id"]): sc for sc in (bundle.get("scheds") or [])}

        results: list[PublicServiceSummary] = []
        for r in eligible_rows:
            sid = str(r["id"])
            biz = businesses[str(r["business_id"])]
            dist = districts.get(str(r.get("district_id") or biz.get("district_id") or ""), {})
            cat = categories.get(str(r["category_slug"]), {})
            pr = min_pricing.get(sid, {})
            sc = sched_by_service.get(sid)
            base_p = int(pr["base_amount_paise"]) if pr.get("base_amount_paise") is not None else None
            disc_p = (
                int(pr["discounted_amount_paise"])
                if pr.get("discounted_amount_paise") is not None
                else None
            )
            avail_text: str | None = None
            if sc:
                if sc.get("is_temporarily_unavailable"):
                    avail_text = "Temporarily unavailable"
                elif sc.get("default_capacity"):
                    avail_text = f"Capacity: {sc['default_capacity']}"
            results.append(
                PublicServiceSummary(
                    id=sid,
                    slug=str(r["slug"]),
                    title=str(r["title"]),
                    title_kn=r.get("title_kn"),
                    summary=r.get("summary"),
                    category_slug=str(r["category_slug"]),
                    category_name=cat.get("name"),
                    business_id=str(biz["id"]),
                    business_name=str(biz["business_name"]),
                    business_slug=str(biz["slug"]),
                    business_verified=True,
                    district_name=dist.get("name"),
                    district_slug=dist.get("slug"),
                    locality=r.get("locality") or biz.get("locality"),
                    primary_image_url=primary_imgs.get(sid),
                    starting_price_paise=base_p,
                    discounted_price_paise=disc_p,
                    discount_percent=(
                        compute_discount_percent(base_p, disc_p) if base_p is not None else 0
                    ),
                    pricing_unit=pr.get("unit_type"),
                    availability_summary=avail_text,
                    category_details=details_by_service.get(sid, {}),
                )
            )
        return results

    def list_services(
        self,
        *,
        category_slug: str | None = None,
        district_slug: str | None = None,
        business_slug: str | None = None,
        q: str | None = None,
        min_price_paise: int | None = None,
        max_price_paise: int | None = None,
        difficulty: str | None = None,
        language: str | None = None,
        capacity: int | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicServiceSummary]:
        client = self._anon()
        query = (
            client.table("services")
            .select("*")
            .eq("publication_status", "published")
            .eq("is_active", True)
            .is_("deleted_at", "null")
        )
        if category_slug:
            query = query.eq("category_slug", category_slug.strip())
        term = _sanitize_search_term(q)
        if term:
            query = query.or_(f"title.ilike.%{term}%,title_kn.ilike.%{term}%,summary.ilike.%{term}%")

        rows = query.order("created_at", desc=True).execute().data or []
        hydrated = self._hydrate_services(rows)

        if district_slug:
            hydrated = [s for s in hydrated if s.district_slug == district_slug.strip()]
        if business_slug:
            hydrated = [s for s in hydrated if s.business_slug == business_slug.strip()]
        if min_price_paise is not None:
            hydrated = [
                s
                for s in hydrated
                if s.starting_price_paise is not None and s.starting_price_paise >= min_price_paise
            ]
        if max_price_paise is not None:
            hydrated = [
                s
                for s in hydrated
                if s.starting_price_paise is not None and s.starting_price_paise <= max_price_paise
            ]
        if difficulty:
            hydrated = [
                s
                for s in hydrated
                if str(s.category_details.get("difficulty_level", "")).lower() == difficulty.lower()
            ]
        if language:
            hydrated = [
                s
                for s in hydrated
                if language.lower() in [str(l).lower() for l in (s.category_details.get("languages_spoken") or [])]
            ]
        if capacity is not None:
            hydrated = [
                s
                for s in hydrated
                if int(
                    s.category_details.get("max_guests")
                    or s.category_details.get("passenger_capacity")
                    or s.category_details.get("max_group_size")
                    or 0
                )
                >= capacity
            ]

        total = len(hydrated)
        start = (page - 1) * page_size
        items = hydrated[start : start + page_size]
        _, meta = _paginate(items, page, page_size, total)
        return PaginatedData(items=items, pagination=meta)

    def get_service_by_slug(self, slug: str) -> PublicServiceDetail:
        client = self._anon()
        rows = (
            client.table("services")
            .select("*")
            .eq("slug", slug.strip())
            .eq("publication_status", "published")
            .eq("is_active", True)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            raise AppException(
                message="Service not found or not currently published.",
                code="SERVICE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        hydrated = self._hydrate_services(rows)
        if not hydrated:
            raise AppException(
                message="Service is unavailable because its provider is not verified.",
                code="SERVICE_NOT_AVAILABLE",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        summary = hydrated[0]
        raw = rows[0]

        bundle = _run_parallel(
            {
                "images": lambda: (
                    client.table("service_images")
                    .select("id, secure_url, alt_text, is_primary")
                    .eq("service_id", summary.id)
                    .eq("is_active", True)
                    .order("is_primary", desc=True)
                    .order("sort_order")
                    .execute()
                    .data
                    or []
                ),
                "pricing": lambda: (
                    client.table("service_pricing")
                    .select(
                        "id, pricing_label, unit_type, currency, base_amount_paise, "
                        "discounted_amount_paise, min_participants, max_participants, tax_rate_bps"
                    )
                    .eq("service_id", summary.id)
                    .eq("is_active", True)
                    .order("base_amount_paise")
                    .execute()
                    .data
                    or []
                ),
                "seasonal_pricing": lambda: (
                    client.table("service_seasonal_pricing")
                    .select(
                        "id, season_name, start_date, end_date, price_paise, "
                        "discounted_amount_paise, priority"
                    )
                    .eq("service_id", summary.id)
                    .eq("is_active", True)
                    .order("priority")
                    .order("start_date")
                    .execute()
                    .data
                    or []
                ),
                "availability_schedule": lambda: (
                    client.table("service_availability_schedules")
                    .select("*")
                    .eq("service_id", summary.id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                ),
                "availability_dates": lambda: (
                    client.table("service_availability")
                    .select("available_date, total_capacity, is_blocked, start_time, end_time, notes")
                    .eq("service_id", summary.id)
                    .order("available_date")
                    .limit(45)
                    .execute()
                    .data
                    or []
                ),
                "amenities": lambda: (
                    client.table("service_amenities")
                    .select("amenity_key, amenity_label, amenity_label_kn")
                    .eq("service_id", summary.id)
                    .execute()
                    .data
                    or []
                ),
                "reviews": lambda: (
                    client.table("reviews")
                    .select("id, rating, title, comment, created_at")
                    .eq("service_id", summary.id)
                    .eq("is_published", True)
                    .order("created_at", desc=True)
                    .limit(10)
                    .execute()
                    .data
                    or []
                ),
                "related": lambda: [
                    s
                    for s in self.list_services(
                        category_slug=summary.category_slug, page=1, page_size=4
                    ).items
                    if s.id != summary.id
                ][:3],
                "nearby_dests": lambda: (
                    self.list_destinations(district_slug=summary.district_slug, page=1, page_size=3).items
                    if summary.district_slug
                    else []
                ),
            }
        )
        images = [
            PublicImageItem(
                id=str(i["id"]),
                secure_url=str(i["secure_url"]),
                alt_text=i.get("alt_text"),
                is_primary=bool(i.get("is_primary", False)),
            )
            for i in bundle["images"]
        ]
        pricing = [
            PublicServicePricingItem(
                id=str(p["id"]),
                pricing_label=str(p["pricing_label"]),
                unit_type=str(p["unit_type"]),
                currency=str(p["currency"]),
                base_amount_paise=int(p["base_amount_paise"]),
                discounted_amount_paise=(
                    int(p["discounted_amount_paise"])
                    if p.get("discounted_amount_paise") is not None
                    else None
                ),
                discount_percent=compute_discount_percent(
                    int(p["base_amount_paise"]),
                    int(p["discounted_amount_paise"])
                    if p.get("discounted_amount_paise") is not None
                    else None,
                ),
                min_participants=int(p.get("min_participants") or 1),
                max_participants=p.get("max_participants"),
                tax_rate_bps=int(p["tax_rate_bps"]),
            )
            for p in bundle["pricing"]
        ]
        seasonal_pricing = [
            PublicSeasonalPricingItem(
                id=str(sp["id"]),
                season_name=str(sp["season_name"]),
                start_date=str(sp["start_date"]),
                end_date=str(sp["end_date"]),
                price_paise=int(sp["price_paise"]),
                discounted_amount_paise=(
                    int(sp["discounted_amount_paise"])
                    if sp.get("discounted_amount_paise") is not None
                    else None
                ),
                discount_percent=compute_discount_percent(
                    int(sp["price_paise"]),
                    int(sp["discounted_amount_paise"])
                    if sp.get("discounted_amount_paise") is not None
                    else None,
                ),
                priority=int(sp.get("priority") or 1),
            )
            for sp in (bundle.get("seasonal_pricing") or [])
        ]
        sched_rows = bundle.get("availability_schedule") or []
        date_rows = bundle.get("availability_dates") or []
        availability_out = (
            PublicServiceAvailabilitySummary(
                availability_mode=str(sched_rows[0]["availability_mode"]),
                timezone=str(sched_rows[0].get("timezone") or "Asia/Kolkata"),
                available_weekdays=list(sched_rows[0].get("available_weekdays") or []),
                operating_start_time=(
                    str(sched_rows[0]["operating_start_time"])[:5]
                    if sched_rows[0].get("operating_start_time")
                    else None
                ),
                operating_end_time=(
                    str(sched_rows[0]["operating_end_time"])[:5]
                    if sched_rows[0].get("operating_end_time")
                    else None
                ),
                time_slots=list(sched_rows[0].get("time_slots") or []),
                default_capacity=int(sched_rows[0].get("default_capacity") or 0),
                is_temporarily_unavailable=bool(
                    sched_rows[0].get("is_temporarily_unavailable", False)
                ),
                unavailability_reason=sched_rows[0].get("unavailability_reason"),
                blocked_dates=[
                    str(d["available_date"]) for d in date_rows if d.get("is_blocked")
                ],
                date_overrides=[
                    {
                        "available_date": str(d["available_date"]),
                        "total_capacity": int(d.get("total_capacity") or 0),
                        "is_blocked": bool(d.get("is_blocked", False)),
                        "start_time": str(d["start_time"])[:5] if d.get("start_time") else None,
                        "end_time": str(d["end_time"])[:5] if d.get("end_time") else None,
                        "notes": d.get("notes"),
                    }
                    for d in date_rows
                ],
            )
            if sched_rows
            else None
        )
        amenity_rows = bundle["amenities"]
        reviews = [PublicReviewItem(**rv) for rv in bundle["reviews"]]
        related = bundle["related"]
        nearby_dests = bundle["nearby_dests"]

        return PublicServiceDetail(
            **summary.model_dump(),
            description=raw.get("description"),
            location_label=raw.get("location_label"),
            included_items=list(raw.get("included_items") or []),
            excluded_items=list(raw.get("excluded_items") or []),
            images=images,
            pricing=pricing,
            seasonal_pricing=seasonal_pricing,
            availability=availability_out,
            amenities=amenity_rows,
            reviews=reviews,
            related_services=related,
            nearby_destinations=nearby_dests,
        )

    def _hydrate_businesses(self, rows: list[dict[str, Any]]) -> list[PublicBusinessSummary]:
        if not rows:
            return []
        client = self._anon()
        districts = self._district_lookup()
        categories = self._category_lookup()
        biz_ids = [str(r["id"]) for r in rows]

        bundle = _run_parallel(
            {
                "images": lambda: (
                    client.table("business_images")
                    .select("business_id, image_role, secure_url")
                    .in_("business_id", biz_ids)
                    .eq("is_active", True)
                    .execute()
                    .data
                    or []
                ),
                "mappings": lambda: (
                    client.table("business_category_mappings")
                    .select("*")
                    .in_("business_id", biz_ids)
                    .execute()
                    .data
                    or []
                ),
                "reviews": lambda: (
                    client.table("reviews")
                    .select("business_id, rating")
                    .in_("business_id", biz_ids)
                    .eq("is_published", True)
                    .execute()
                    .data
                    or []
                ),
            }
        )

        cover_imgs: dict[str, str] = {}
        profile_imgs: dict[str, str] = {}
        for img in bundle["images"]:
            bid = str(img["business_id"])
            if img["image_role"] == "cover" and bid not in cover_imgs:
                cover_imgs[bid] = str(img["secure_url"])
            if img["image_role"] == "profile" and bid not in profile_imgs:
                profile_imgs[bid] = str(img["secure_url"])

        biz_cats: dict[str, list[str]] = {}
        for m in bundle["mappings"]:
            # Expose only approved categories when per-category verification status is tracked
            cat_ver_status = m.get("verification_status")
            if cat_ver_status is not None and str(cat_ver_status) != "approved":
                continue
            cat = categories.get(str(m["category_id"]))
            if cat:
                biz_cats.setdefault(str(m["business_id"]), []).append(str(cat["slug"]))

        ratings: dict[str, list[int]] = {}
        for rv in bundle["reviews"]:
            ratings.setdefault(str(rv["business_id"]), []).append(int(rv["rating"]))

        results: list[PublicBusinessSummary] = []
        for r in rows:
            bid = str(r["id"])
            dist = districts.get(str(r.get("district_id") or ""), {})
            rev_list = ratings.get(bid, [])
            avg_rating = round(sum(rev_list) / len(rev_list), 1) if rev_list else None
            results.append(
                PublicBusinessSummary(
                    id=bid,
                    registration_ref=str(r["registration_ref"]),
                    slug=str(r["slug"]),
                    business_name=str(r["business_name"]),
                    description=r.get("description"),
                    district_name=dist.get("name"),
                    district_slug=dist.get("slug"),
                    locality=r.get("locality"),
                    verification_status="approved",
                    cover_image_url=cover_imgs.get(bid),
                    profile_image_url=profile_imgs.get(bid),
                    categories=biz_cats.get(bid, []),
                    average_rating=avg_rating,
                    review_count=len(rev_list),
                )
            )
        return results

    def list_businesses(
        self,
        *,
        q: str | None = None,
        district_slug: str | None = None,
        category_slug: str | None = None,
        min_rating: float | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicBusinessSummary]:
        client = self._anon()
        query = (
            client.table("businesses")
            .select("*")
            .eq("verification_status", "approved")
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
        )
        term = _sanitize_search_term(q)
        if term:
            query = query.or_(
                f"business_name.ilike.%{term}%,description.ilike.%{term}%,locality.ilike.%{term}%"
            )

        rows = query.order("business_name").execute().data or []
        hydrated = self._hydrate_businesses(rows)

        if district_slug:
            hydrated = [b for b in hydrated if b.district_slug == district_slug.strip()]
        if category_slug:
            hydrated = [b for b in hydrated if category_slug.strip() in b.categories]
        if min_rating is not None:
            hydrated = [
                b for b in hydrated if b.average_rating is not None and b.average_rating >= min_rating
            ]

        total = len(hydrated)
        start = (page - 1) * page_size
        items = hydrated[start : start + page_size]
        _, meta = _paginate(items, page, page_size, total)
        return PaginatedData(items=items, pagination=meta)

    def get_business_by_slug(self, slug: str) -> PublicBusinessDetail:
        client = self._anon()
        rows = (
            client.table("businesses")
            .select("*")
            .eq("slug", slug.strip())
            .eq("verification_status", "approved")
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            raise AppException(
                message="Verified business not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        r = rows[0]
        bid = str(r["id"])
        summary = self._hydrate_businesses([r])[0]

        bundle = _run_parallel(
            {
                "addr": lambda: (
                    client.table("business_addresses")
                    .select("latitude, longitude")
                    .eq("business_id", bid)
                    .eq("is_primary", True)
                    .limit(1)
                    .execute()
                    .data
                    or []
                ),
                "gallery": lambda: (
                    client.table("business_images")
                    .select("id, secure_url, alt_text, sort_order")
                    .eq("business_id", bid)
                    .eq("image_role", "gallery")
                    .eq("is_active", True)
                    .order("sort_order")
                    .execute()
                    .data
                    or []
                ),
                "cat_details": lambda: (
                    _safe_query_cat_details(client, bid)
                ),
                "services": lambda: self.list_services(
                    business_slug=summary.slug, page=1, page_size=50
                ).items,
                "reviews": lambda: (
                    client.table("reviews")
                    .select("id, rating, title, comment, created_at")
                    .eq("business_id", bid)
                    .eq("is_published", True)
                    .order("created_at", desc=True)
                    .limit(10)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        addr_rows = bundle["addr"]
        addr = addr_rows[0] if addr_rows else {}
        gallery_images = [
            PublicImageItem(
                id=str(g["id"]),
                secure_url=str(g["secure_url"]),
                alt_text=g.get("alt_text"),
                is_primary=False,
            )
            for g in (bundle.get("gallery") or [])
        ]
        approved_slugs = set(summary.categories)
        approved_cat_details = [
            {
                "category_slug": str(d["category_slug"]),
                "details": dict(d.get("details") or {}),
            }
            for d in (bundle.get("cat_details") or [])
            if str(d.get("category_slug")) in approved_slugs
        ]
        services = bundle["services"]
        reviews = [PublicReviewItem(**rv) for rv in bundle["reviews"]]

        return PublicBusinessDetail(
            **summary.model_dump(),
            ownership_type=r.get("ownership_type"),
            contact_email=r.get("contact_email"),
            contact_phone=r.get("contact_phone"),
            website_url=r.get("website_url"),
            latitude=_to_float(addr.get("latitude")),
            longitude=_to_float(addr.get("longitude")),
            gallery_images=gallery_images,
            approved_category_details=approved_cat_details,
            services=services,
            reviews=reviews,
        )

    def list_culture(
        self,
        *,
        category: str | None = None,
        region: str | None = None,
        district_slug: str | None = None,
        q: str | None = None,
        featured: bool | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicCultureItem]:
        client = self._anon()
        districts = self._district_lookup()
        try:
            query = (
                client.table("cultural_highlights")
                .select("*")
                .eq("publication_status", "published")
                .is_("deleted_at", "null")
            )
            if category:
                query = query.eq("category", category.strip())
            if region:
                query = query.ilike("region", f"%{_sanitize_search_term(region)}%")
            if featured is not None:
                query = query.eq("is_featured", featured)
            if district_slug:
                dist = next((d for d in districts.values() if d.get("slug") == district_slug.strip()), None)
                if not dist:
                    _, meta = _paginate([], page, page_size, 0)
                    return PaginatedData(items=[], pagination=meta)
                query = query.eq("district_id", dist["id"])
            term = _sanitize_search_term(q)
            if term:
                query = query.or_(
                    f"title.ilike.%{term}%,title_kn.ilike.%{term}%,summary.ilike.%{term}%,region.ilike.%{term}%"
                )
            rows = query.order("is_featured", desc=True).order("title").execute().data or []
        except Exception as exc:
            logger.warning("Culture query unavailable (%s).", type(exc).__name__)
            rows = []

        total = len(rows)
        start = (page - 1) * page_size
        sliced = rows[start : start + page_size]
        items = [
            PublicCultureItem(
                id=str(r["id"]),
                slug=str(r["slug"]),
                title=str(r["title"]),
                title_kn=r.get("title_kn"),
                category=str(r["category"]),
                region=str(r["region"]),
                district_name=districts.get(str(r.get("district_id") or ""), {}).get("name"),
                district_slug=districts.get(str(r.get("district_id") or ""), {}).get("slug"),
                summary=str(r["summary"]),
                summary_kn=r.get("summary_kn"),
                content=str(r["content"]),
                content_kn=r.get("content_kn"),
                image_url=r.get("image_url"),
                image_attribution=r.get("image_attribution"),
                source_reference=r.get("source_reference"),
                is_featured=bool(r.get("is_featured", False)),
            )
            for r in sliced
        ]
        _, meta = _paginate(items, page, page_size, total)
        return PaginatedData(items=items, pagination=meta)

    def get_culture_by_slug(self, slug: str) -> PublicCultureItem:
        districts = self._district_lookup()
        rows = (
            self._anon()
            .table("cultural_highlights")
            .select("*")
            .eq("slug", slug.strip())
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            raise AppException(
                message="Cultural highlight not found.",
                code="CULTURE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        r = rows[0]
        dist = districts.get(str(r.get("district_id") or ""), {})
        return PublicCultureItem(
            id=str(r["id"]),
            slug=str(r["slug"]),
            title=str(r["title"]),
            title_kn=r.get("title_kn"),
            category=str(r["category"]),
            region=str(r["region"]),
            district_name=dist.get("name"),
            district_slug=dist.get("slug"),
            summary=str(r["summary"]),
            summary_kn=r.get("summary_kn"),
            content=str(r["content"]),
            content_kn=r.get("content_kn"),
            image_url=r.get("image_url"),
            image_attribution=r.get("image_attribution"),
            source_reference=r.get("source_reference"),
            is_featured=bool(r.get("is_featured", False)),
        )

    def list_events(
        self,
        *,
        district_slug: str | None = None,
        event_type: str | None = None,
        timeframe: str = "all",
        q: str | None = None,
        featured: bool | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicEventItem]:
        client = self._anon()
        districts = self._district_lookup()
        try:
            query = (
                client.table("cultural_events")
                .select("*")
                .eq("publication_status", "published")
                .is_("deleted_at", "null")
            )
            if event_type:
                query = query.eq("event_type", event_type.strip())
            if featured is not None:
                query = query.eq("is_featured", featured)
            if district_slug:
                dist = next((d for d in districts.values() if d.get("slug") == district_slug.strip()), None)
                if not dist:
                    _, meta = _paginate([], page, page_size, 0)
                    return PaginatedData(items=[], pagination=meta)
                query = query.eq("district_id", dist["id"])
            term = _sanitize_search_term(q)
            if term:
                query = query.or_(
                    f"title.ilike.%{term}%,title_kn.ilike.%{term}%,description.ilike.%{term}%,venue.ilike.%{term}%"
                )
            rows = query.order("is_featured", desc=True).order("title").execute().data or []
        except Exception as exc:
            logger.warning("Events query unavailable (%s).", type(exc).__name__)
            rows = []

        today_str = date.today().isoformat()
        if timeframe == "upcoming":
            rows = [r for r in rows if not r.get("start_date") or str(r["start_date"]) >= today_str]
        elif timeframe == "past":
            rows = [r for r in rows if r.get("start_date") and str(r["start_date"]) < today_str]
        elif timeframe == "tba":
            rows = [r for r in rows if not r.get("dates_confirmed")]

        total = len(rows)
        start = (page - 1) * page_size
        sliced = rows[start : start + page_size]
        items = [
            PublicEventItem(
                id=str(r["id"]),
                slug=str(r["slug"]),
                title=str(r["title"]),
                title_kn=r.get("title_kn"),
                event_type=str(r["event_type"]),
                description=str(r["description"]),
                description_kn=r.get("description_kn"),
                district_name=districts.get(str(r.get("district_id") or ""), {}).get("name"),
                district_slug=districts.get(str(r.get("district_id") or ""), {}).get("slug"),
                venue=str(r["venue"]),
                start_date=r.get("start_date"),
                end_date=r.get("end_date"),
                dates_confirmed=bool(r.get("dates_confirmed", False)),
                date_note=r.get("date_note"),
                image_url=r.get("image_url"),
                image_attribution=r.get("image_attribution"),
                source_reference=r.get("source_reference"),
                is_featured=bool(r.get("is_featured", False)),
            )
            for r in sliced
        ]
        _, meta = _paginate(items, page, page_size, total)
        return PaginatedData(items=items, pagination=meta)

    def get_event_by_slug(self, slug: str) -> PublicEventItem:
        districts = self._district_lookup()
        rows = (
            self._anon()
            .table("cultural_events")
            .select("*")
            .eq("slug", slug.strip())
            .eq("publication_status", "published")
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not rows:
            raise AppException(
                message="Event not found.",
                code="EVENT_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        r = rows[0]
        dist = districts.get(str(r.get("district_id") or ""), {})
        return PublicEventItem(
            id=str(r["id"]),
            slug=str(r["slug"]),
            title=str(r["title"]),
            title_kn=r.get("title_kn"),
            event_type=str(r["event_type"]),
            description=str(r["description"]),
            description_kn=r.get("description_kn"),
            district_name=dist.get("name"),
            district_slug=dist.get("slug"),
            venue=str(r["venue"]),
            start_date=r.get("start_date"),
            end_date=r.get("end_date"),
            dates_confirmed=bool(r.get("dates_confirmed", False)),
            date_note=r.get("date_note"),
            image_url=r.get("image_url"),
            image_attribution=r.get("image_attribution"),
            source_reference=r.get("source_reference"),
            is_featured=bool(r.get("is_featured", False)),
        )

    def search_public(
        self,
        *,
        q: str = "",
        entity_type: str | None = None,
        district_slug: str | None = None,
        category_slug: str | None = None,
        sort: str = "relevance",
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedData[PublicSearchResultItem]:
        # Pre-warm reference lookups once so concurrent branches hit in-memory TTL cache
        _run_parallel(
            {
                "districts": self._district_lookup,
                "categories": self._category_lookup,
                "businesses": self._approved_business_map,
            }
        )

        search_tasks: dict[str, Callable[[], list[PublicSearchResultItem]]] = {}

        if entity_type in (None, "", "all", "district") and not category_slug:
            def _search_districts() -> list[PublicSearchResultItem]:
                out: list[PublicSearchResultItem] = []
                for d in self.list_districts(q=q, page=1, page_size=20).items:
                    if district_slug and d.slug != district_slug:
                        continue
                    out.append(
                        PublicSearchResultItem(
                            entity_type="district",
                            id=d.id,
                            slug=d.slug,
                            title=d.name,
                            title_kn=d.name_kn,
                            subtitle=d.region or "Karnataka District",
                            district_name=d.name,
                            image_url=d.cover_image_url,
                            href=f"/districts/{d.slug}",
                        )
                    )
                return out

            search_tasks["district"] = _search_districts

        if entity_type in (None, "", "all", "destination") and not category_slug:
            def _search_destinations() -> list[PublicSearchResultItem]:
                return [
                    PublicSearchResultItem(
                        entity_type="destination",
                        id=dest.id,
                        slug=dest.slug,
                        title=dest.name,
                        title_kn=dest.name_kn,
                        subtitle=dest.locality or dest.district_name,
                        district_name=dest.district_name,
                        category=(dest.tourism_types[0] if dest.tourism_types else "Destination"),
                        image_url=dest.primary_image_url,
                        href=f"/destinations/{dest.slug}",
                    )
                    for dest in self.list_destinations(
                        q=q, district_slug=district_slug, page=1, page_size=24
                    ).items
                ]

            search_tasks["destination"] = _search_destinations

        if entity_type in (None, "", "all", "service"):
            def _search_services() -> list[PublicSearchResultItem]:
                return [
                    PublicSearchResultItem(
                        entity_type="service",
                        id=svc.id,
                        slug=svc.slug,
                        title=svc.title,
                        title_kn=svc.title_kn,
                        subtitle=svc.business_name,
                        district_name=svc.district_name,
                        category=svc.category_name or svc.category_slug,
                        image_url=svc.primary_image_url,
                        href=f"/services/{svc.slug}",
                    )
                    for svc in self.list_services(
                        q=q,
                        district_slug=district_slug,
                        category_slug=category_slug,
                        page=1,
                        page_size=24,
                    ).items
                ]

            search_tasks["service"] = _search_services

        if entity_type in (None, "", "all", "business"):
            def _search_businesses() -> list[PublicSearchResultItem]:
                return [
                    PublicSearchResultItem(
                        entity_type="business",
                        id=biz.id,
                        slug=biz.slug,
                        title=biz.business_name,
                        subtitle=biz.locality or biz.district_name,
                        district_name=biz.district_name,
                        category=(biz.categories[0] if biz.categories else "Verified Business"),
                        image_url=biz.cover_image_url or biz.profile_image_url,
                        href=f"/businesses/{biz.slug}",
                    )
                    for biz in self.list_businesses(
                        q=q,
                        district_slug=district_slug,
                        category_slug=category_slug,
                        page=1,
                        page_size=24,
                    ).items
                ]

            search_tasks["business"] = _search_businesses

        if entity_type in (None, "", "all", "culture") and not category_slug:
            def _search_culture() -> list[PublicSearchResultItem]:
                return [
                    PublicSearchResultItem(
                        entity_type="culture",
                        id=cul.id,
                        slug=cul.slug,
                        title=cul.title,
                        title_kn=cul.title_kn,
                        subtitle=cul.region,
                        district_name=cul.district_name,
                        category=cul.category.replace("_", " ").title(),
                        image_url=cul.image_url,
                        href=f"/culture#{cul.slug}",
                    )
                    for cul in self.list_culture(
                        q=q, district_slug=district_slug, page=1, page_size=20
                    ).items
                ]

            search_tasks["culture"] = _search_culture

        if entity_type in (None, "", "all", "event") and not category_slug:
            def _search_events() -> list[PublicSearchResultItem]:
                return [
                    PublicSearchResultItem(
                        entity_type="event",
                        id=ev.id,
                        slug=ev.slug,
                        title=ev.title,
                        title_kn=ev.title_kn,
                        subtitle=ev.venue,
                        district_name=ev.district_name,
                        category=ev.event_type.replace("_", " ").title(),
                        image_url=ev.image_url,
                        href=f"/events/{ev.slug}",
                    )
                    for ev in self.list_events(
                        q=q, district_slug=district_slug, page=1, page_size=20
                    ).items
                ]

            search_tasks["event"] = _search_events

        completed = _run_parallel(search_tasks)
        results: list[PublicSearchResultItem] = []
        for branch in ("district", "destination", "service", "business", "culture", "event"):
            if branch in completed:
                results.extend(completed[branch])

        if sort == "alpha_asc":
            results.sort(key=lambda item: item.title.lower())
        elif sort == "alpha_desc":
            results.sort(key=lambda item: item.title.lower(), reverse=True)

        total = len(results)
        start = (page - 1) * page_size
        sliced = results[start : start + page_size]
        _, meta = _paginate(sliced, page, page_size, total)
        return PaginatedData(items=sliced, pagination=meta)

    def search_suggestions(self, q: str, limit: int = 8) -> list[PublicSearchSuggestion]:
        term = _sanitize_search_term(q)
        if len(term) < 2:
            return []
        hits = self.search_public(q=term, page=1, page_size=limit).items
        return [
            PublicSearchSuggestion(
                entity_type=h.entity_type,
                label=h.title,
                label_kn=h.title_kn,
                href=h.href,
                subtitle=h.district_name or h.subtitle,
            )
            for h in hits[:limit]
        ]

    def get_map_locations(self, *, district_slug: str | None = None) -> list[PublicMapMarker]:
        self._district_lookup()
        bundle = _run_parallel(
            {
                "destinations": lambda: self.list_destinations(
                    district_slug=district_slug, page=1, page_size=50
                ).items,
                "businesses": lambda: self.list_businesses(
                    district_slug=district_slug, page=1, page_size=50
                ).items,
            }
        )
        markers: list[PublicMapMarker] = []
        for dest in bundle["destinations"]:
            if dest.latitude is not None and dest.longitude is not None:
                markers.append(
                    PublicMapMarker(
                        marker_type="destination",
                        id=dest.id,
                        slug=dest.slug,
                        title=dest.name,
                        title_kn=dest.name_kn,
                        district_name=dest.district_name,
                        district_slug=dest.district_slug,
                        category=dest.tourism_types[0] if dest.tourism_types else "Destination",
                        latitude=dest.latitude,
                        longitude=dest.longitude,
                        href=f"/destinations/{dest.slug}",
                    )
                )

        businesses: list[PublicBusinessSummary] = bundle["businesses"]
        if businesses:
            biz_ids = [b.id for b in businesses]
            addr_rows = (
                self._anon()
                .table("business_addresses")
                .select("business_id, latitude, longitude")
                .in_("business_id", biz_ids)
                .eq("is_primary", True)
                .execute()
                .data
                or []
            )
            coords_by_biz = {str(a["business_id"]): a for a in addr_rows}
            for biz in businesses:
                coord = coords_by_biz.get(biz.id, {})
                lat = _to_float(coord.get("latitude"))
                lng = _to_float(coord.get("longitude"))
                if lat is not None and lng is not None:
                    markers.append(
                        PublicMapMarker(
                            marker_type="business",
                            id=biz.id,
                            slug=biz.slug,
                            title=biz.business_name,
                            district_name=biz.district_name,
                            district_slug=biz.district_slug,
                            category=biz.categories[0] if biz.categories else "Verified Business",
                            latitude=lat,
                            longitude=lng,
                            href=f"/businesses/{biz.slug}",
                        )
                    )
        return markers

    def get_home_data(self) -> PublicHomeData:
        # Warm shared lookup caches once, then fetch all 6 homepage sections concurrently
        _run_parallel(
            {
                "districts": self._district_lookup,
                "categories": self._category_lookup,
                "businesses": self._approved_business_map,
            }
        )
        bundle = _run_parallel(
            {
                "categories": self.list_categories,
                "featured_districts": lambda: self.list_districts(
                    featured=True, page=1, page_size=6
                ).items,
                "featured_destinations": lambda: self.list_destinations(
                    featured=True, page=1, page_size=6
                ).items,
                "featured_businesses": lambda: self.list_businesses(page=1, page_size=6).items,
                "featured_culture": lambda: self.list_culture(
                    featured=True, page=1, page_size=6
                ).items,
                "featured_events": lambda: self.list_events(
                    featured=True, page=1, page_size=4
                ).items,
            }
        )
        return PublicHomeData(
            categories=bundle["categories"],
            featured_districts=bundle["featured_districts"],
            featured_destinations=bundle["featured_destinations"],
            featured_businesses=bundle["featured_businesses"],
            featured_culture=bundle["featured_culture"],
            featured_events=bundle["featured_events"],
        )

    def create_contact_inquiry(
        self, payload: ContactInquiryRequest, *, ip_address: str | None = None
    ) -> ContactInquiryResponse:
        # Honeypot spam check: silently pretend received without persisting bot junk
        if payload.website and payload.website.strip():
            return ContactInquiryResponse(
                inquiry_ref="ON-INQ-ACCEPTED",
                status="received",
                message="Thank you for contacting OoruNodi.",
            )

        inquiry_ref = f"ON-INQ-{uuid.uuid4().hex[:8].upper()}"
        ip_hash = hashlib.sha256((ip_address or "unknown").encode("utf-8")).hexdigest()[:24]

        self._service().table("contact_inquiries").insert(
            {
                "inquiry_ref": inquiry_ref,
                "sender_name": payload.sender_name.strip(),
                "sender_email": payload.sender_email.strip().lower(),
                "subject": payload.subject.strip(),
                "message": payload.message.strip(),
                "status": "received",
                "ip_hash": ip_hash,
            }
        ).execute()

        return ContactInquiryResponse(
            inquiry_ref=inquiry_ref,
            status="received",
            message="Your inquiry has been saved. Thank you for reaching out to OoruNodi.",
        )
