"""Application service for Phase 6 Role-Based Dashboards (Admin, Business Owner, Tourist)."""

import csv
from datetime import datetime, timezone
import io
import math
from typing import Any

from fastapi import status

from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser
from app.repositories.audit_repository import AuditRepository
from app.repositories.dashboard_repository import DashboardRepository, _in_date_range
from app.repositories.public_repository import invalidate_public_cache
from app.repositories.user_repository import UserRepository
from app.schemas.business import BusinessSummary, OwnerNotificationRecord
from app.schemas.dashboard import (
    AdminActivityItem,
    AdminAttractionCreateRequest,
    AdminAttractionItem,
    AdminAttractionUpdateRequest,
    AdminCategoryItem,
    AdminCategoryServiceBreakdown,
    AdminCategoryUpdateRequest,
    AdminDestinationCreateRequest,
    AdminDestinationItem,
    AdminDestinationUpdateRequest,
    AdminOverviewResponse,
    AdminReportResponse,
    AdminReportType,
    AdminTouristListItem,
    AdminTouristStatusUpdateRequest,
    BusinessDashboardOverviewResponse,
    BusinessServiceAttentionItem,
    PaginatedAdminAttractionResponse,
    PaginatedAdminAuditLogResponse,
    PaginatedAdminDestinationResponse,
    PaginatedAdminTouristResponse,
    ProfileCompletionSummary,
    SavedCollectionsResponse,
    SavedDestinationItem,
    SavedIdsResponse,
    SavedServiceItem,
    TouristActivityEntry,
    TouristDashboardOverviewResponse,
)

_REPORT_TITLES: dict[AdminReportType, str] = {
    "tourist_registrations": "Tourist Registrations Report",
    "business_registrations": "Business Registrations Report",
    "verification_status": "Business Verification Status Summary",
    "services_by_category": "Services by Tourism Category Report",
    "businesses_by_district": "Businesses by Karnataka District Report",
    "service_publication_status": "Service Publication Status Report",
}


def _csv_safe(value: Any) -> str:
    """Neutralize spreadsheet formula injection (=, +, -, @, tab, cr) in CSV cells."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def _map_activity_item(
    row: dict[str, Any], actor_profiles: dict[str, dict[str, Any]]
) -> AdminActivityItem:
    actor_id = str(row["actor_user_id"]) if row.get("actor_user_id") else None
    actor = actor_profiles.get(actor_id or "", {})
    return AdminActivityItem(
        id=str(row["id"]),
        actor_user_id=actor_id,
        actor_name=actor.get("full_name"),
        actor_email=actor.get("email"),
        actor_role=row.get("actor_role"),
        event_type=str(row["event_type"]),
        resource_type=str(row["resource_type"]),
        resource_id=str(row["resource_id"]) if row.get("resource_id") else None,
        metadata=dict(row.get("metadata") or {}),
        created_at=row["created_at"],
    )


class DashboardService:
    """Orchestrates Admin, Business Owner, and Tourist dashboard workflows."""

    def __init__(
        self,
        dashboard_repo: DashboardRepository | None = None,
        user_repo: UserRepository | None = None,
        audit_repo: AuditRepository | None = None,
    ) -> None:
        self.repo = dashboard_repo or DashboardRepository()
        self.user_repo = user_repo or UserRepository()
        self.audit_repo = audit_repo or AuditRepository()

    # -----------------------------------------------------------------------
    # Administrator Overview
    # -----------------------------------------------------------------------

    def get_admin_overview(self) -> AdminOverviewResponse:
        snap = self.repo.get_admin_overview_snapshot()

        tourists: set[str] = set()
        owners: set[str] = set()
        for r in snap["roles"]:
            uid = str(r["user_id"])
            if r["role"] == "tourist":
                tourists.add(uid)
            elif r["role"] == "business_owner":
                owners.add(uid)

        biz_counts = {
            "approved": 0,
            "pending": 0,
            "correction": 0,
            "suspended": 0,
            "rejected": 0,
            "draft": 0,
        }
        for b in snap["businesses"]:
            st = str(b.get("application_status") or b.get("verification_status") or "draft")
            if st == "approved":
                biz_counts["approved"] += 1
            elif st in ("submitted", "under_review", "pending"):
                biz_counts["pending"] += 1
            elif st == "correction_required":
                biz_counts["correction"] += 1
            elif st == "suspended":
                biz_counts["suspended"] += 1
            elif st == "rejected":
                biz_counts["rejected"] += 1
            else:
                biz_counts["draft"] += 1

        cat_names = {str(c["slug"]): str(c["name"]) for c in snap["categories"]}
        cat_stats: dict[str, dict[str, int]] = {
            slug: {"total": 0, "published": 0, "draft": 0, "unpublished": 0}
            for slug in cat_names
        }
        svc_published = 0
        svc_draft = 0
        svc_unpublished = 0
        for s in snap["services"]:
            slug = str(s["category_slug"])
            pub = str(s.get("publication_status") or "draft")
            bucket = cat_stats.setdefault(
                slug, {"total": 0, "published": 0, "draft": 0, "unpublished": 0}
            )
            bucket["total"] += 1
            if pub == "published":
                svc_published += 1
                bucket["published"] += 1
            elif pub == "draft":
                svc_draft += 1
                bucket["draft"] += 1
            elif pub == "unpublished":
                svc_unpublished += 1
                bucket["unpublished"] += 1

        breakdown = [
            AdminCategoryServiceBreakdown(
                category_slug=slug,
                category_name=cat_names.get(slug, slug.replace("-", " ").title()),
                total_services=counts["total"],
                published_services=counts["published"],
                draft_services=counts["draft"],
                unpublished_services=counts["unpublished"],
            )
            for slug, counts in cat_stats.items()
        ]

        destinations = snap["destinations"]
        pub_destinations = sum(1 for d in destinations if d.get("publication_status") == "published")

        activities = [
            _map_activity_item(row, snap["actor_profiles"]) for row in snap["audit_logs"]
        ]

        return AdminOverviewResponse(
            total_tourists=len(tourists),
            total_business_owners=len(owners),
            total_businesses=len(snap["businesses"]),
            approved_businesses=biz_counts["approved"],
            pending_verification_applications=biz_counts["pending"],
            correction_required_applications=biz_counts["correction"],
            suspended_businesses=biz_counts["suspended"],
            rejected_businesses=biz_counts["rejected"],
            draft_businesses=biz_counts["draft"],
            total_services=len(snap["services"]),
            published_services=svc_published,
            draft_services=svc_draft,
            unpublished_services=svc_unpublished,
            total_destinations=len(destinations),
            published_destinations=pub_destinations,
            services_by_category=breakdown,
            recent_activities=activities,
        )

    # -----------------------------------------------------------------------
    # Administrator Tourist Management
    # -----------------------------------------------------------------------

    def admin_list_tourists(
        self,
        *,
        q: str | None = None,
        account_status: str | None = None,
        page: int = 1,
        page_size: int = 15,
    ) -> PaginatedAdminTouristResponse:
        rows = self.repo.list_admin_tourists()
        status_counts: dict[str, int] = {}
        for r in rows:
            st = str(r["account_status"])
            status_counts[st] = status_counts.get(st, 0) + 1

        filtered = rows
        if account_status and account_status != "all":
            filtered = [r for r in filtered if r["account_status"] == account_status]
        if q and q.strip():
            needle = q.strip().lower()
            filtered = [
                r
                for r in filtered
                if needle in str(r["full_name"]).lower()
                or needle in str(r["email"]).lower()
                or needle in str(r.get("phone") or "").lower()
                or needle in str(r.get("home_city") or "").lower()
            ]

        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        page_rows = filtered[start : start + page_size]

        return PaginatedAdminTouristResponse(
            items=[AdminTouristListItem(**r) for r in page_rows],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            status_counts=status_counts,
        )

    def admin_update_tourist_status(
        self,
        *,
        admin: AuthenticatedUser,
        user_id: str,
        payload: AdminTouristStatusUpdateRequest,
        request_id: str | None = None,
    ) -> AdminTouristListItem:
        if user_id == admin.user_id:
            raise AppException(
                message="You cannot change your own administrator account status here.",
                code="SELF_MODERATION_FORBIDDEN",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        ctx = self.user_repo.get_user_security_context(user_id)
        if not ctx:
            raise AppException(
                message="Tourist account not found.",
                code="TOURIST_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        roles = set(ctx.get("roles") or [])
        if "admin" in roles or "tourist" not in roles:
            raise AppException(
                message="Account status moderation in Tourist Management applies only to tourist accounts.",
                code="INVALID_TARGET_ACCOUNT",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        updated = self.repo.update_profile_account_status(
            user_id=user_id, account_status=payload.account_status
        )
        if not updated:
            raise AppException(
                message="Could not update tourist account status.",
                code="STATUS_UPDATE_FAILED",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        is_suspended = payload.account_status == "suspended"
        event_type = "tourist_account_suspended" if is_suspended else "tourist_account_restored"
        self.repo.create_notification(
            user_id=user_id,
            notification_type=event_type,
            title="Account Restricted" if is_suspended else "Account Access Restored",
            body=(
                f"Your OoruNodi traveler account was restricted by an administrator. Reason: {payload.reason}"
                if is_suspended
                else "Your OoruNodi traveler account has been restored and is now active."
            ),
            metadata={"reason": payload.reason, "status": payload.account_status},
        )
        self.audit_repo.record_event(
            actor_user_id=admin.user_id,
            actor_role=",".join(admin.roles),
            event_type=event_type,
            resource_type="profile",
            resource_id=user_id,
            request_id=request_id,
            metadata={"target_status": payload.account_status, "reason": payload.reason},
        )

        tp = self.user_repo.get_tourist_profile(user_id) or {}
        return AdminTouristListItem(
            user_id=user_id,
            full_name=str(updated["full_name"]),
            email=str(updated["email"]),
            phone=updated.get("phone"),
            avatar_url=updated.get("avatar_url"),
            account_status=str(updated["account_status"]),
            home_city=tp.get("home_city"),
            home_state=tp.get("home_state"),
            travel_interests=list(tp.get("travel_interests") or []),
            created_at=updated.get("created_at"),
            updated_at=updated.get("updated_at"),
        )

    # -----------------------------------------------------------------------
    # Administrator Destinations & Categories Catalog Management
    # -----------------------------------------------------------------------

    def admin_list_destinations(
        self,
        *,
        q: str | None = None,
        district_id: str | None = None,
        publication_status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedAdminDestinationResponse:
        rows = self.repo.list_admin_destinations()
        filtered = rows
        if district_id and district_id != "all":
            filtered = [r for r in filtered if r["district_id"] == district_id]
        if publication_status and publication_status != "all":
            filtered = [r for r in filtered if r["publication_status"] == publication_status]
        if q and q.strip():
            needle = q.strip().lower()
            filtered = [
                r
                for r in filtered
                if needle in str(r["name"]).lower()
                or needle in str(r.get("locality") or "").lower()
                or needle in str(r.get("district_name") or "").lower()
            ]
        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        return PaginatedAdminDestinationResponse(
            items=[AdminDestinationItem(**r) for r in filtered[start : start + page_size]],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def admin_create_destination(
        self,
        *,
        admin: AuthenticatedUser,
        payload: AdminDestinationCreateRequest,
        request_id: str | None = None,
    ) -> AdminDestinationItem:
        district = self.repo.get_district_with_state(payload.district_id)
        if not district:
            raise AppException(
                message="Selected Karnataka district was not found.",
                code="DISTRICT_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        row = self.repo.create_admin_destination(
            {
                **payload.model_dump(),
                "state_id": district["state_id"],
            }
        )
        invalidate_public_cache()
        self.audit_repo.record_event(
            actor_user_id=admin.user_id,
            actor_role=",".join(admin.roles),
            event_type="admin_destination_created",
            resource_type="destination",
            resource_id=str(row["id"]),
            request_id=request_id,
            metadata={"name": row["name"], "status": row["publication_status"]},
        )
        return AdminDestinationItem(
            id=str(row["id"]),
            slug=str(row["slug"]),
            name=str(row["name"]),
            district_id=str(row["district_id"]),
            district_name=str(district["name"]),
            locality=row.get("locality"),
            description=str(row["description"]),
            historical_info=row.get("historical_info"),
            cultural_info=row.get("cultural_info"),
            best_time_to_visit=row.get("best_time_to_visit"),
            tourism_types=list(row.get("tourism_types") or []),
            latitude=float(row["latitude"]) if row.get("latitude") is not None else None,
            longitude=float(row["longitude"]) if row.get("longitude") is not None else None,
            publication_status=row["publication_status"],
            is_featured=bool(row.get("is_featured")),
            created_at=row.get("created_at"),
            updated_at=row.get("updated_at"),
        )

    def admin_update_destination(
        self,
        *,
        admin: AuthenticatedUser,
        destination_id: str,
        payload: AdminDestinationUpdateRequest,
        request_id: str | None = None,
    ) -> AdminDestinationItem:
        updates = payload.model_dump(exclude_none=True)
        if "district_id" in updates:
            district = self.repo.get_district_with_state(str(updates["district_id"]))
            if not district:
                raise AppException(
                    message="Selected Karnataka district was not found.",
                    code="DISTRICT_NOT_FOUND",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
            updates["state_id"] = district["state_id"]

        updated = self.repo.update_admin_destination(destination_id=destination_id, updates=updates)
        if not updated:
            raise AppException(
                message="Destination not found.",
                code="DESTINATION_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        invalidate_public_cache()
        self.audit_repo.record_event(
            actor_user_id=admin.user_id,
            actor_role=",".join(admin.roles),
            event_type="admin_destination_updated",
            resource_type="destination",
            resource_id=destination_id,
            request_id=request_id,
            metadata={"updated_fields": sorted(updates.keys())},
        )
        matched = next(
            (d for d in self.repo.list_admin_destinations() if d["id"] == destination_id), None
        )
        if matched:
            return AdminDestinationItem(**matched)
        return AdminDestinationItem(
            id=str(updated["id"]),
            slug=str(updated["slug"]),
            name=str(updated["name"]),
            district_id=str(updated["district_id"]),
            locality=updated.get("locality"),
            description=str(updated["description"]),
            publication_status=updated["publication_status"],
            is_featured=bool(updated.get("is_featured")),
        )

    def admin_list_attractions(
        self,
        *,
        q: str | None = None,
        destination_id: str | None = None,
        district_id: str | None = None,
        publication_status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedAdminAttractionResponse:
        rows = self.repo.list_admin_attractions()
        filtered = rows
        if destination_id and destination_id != "all":
            filtered = [r for r in filtered if r["destination_id"] == destination_id]
        if district_id and district_id != "all":
            filtered = [r for r in filtered if r["district_id"] == district_id]
        if publication_status and publication_status != "all":
            filtered = [r for r in filtered if r["publication_status"] == publication_status]
        if q and q.strip():
            needle = q.strip().lower()
            filtered = [
                r
                for r in filtered
                if needle in str(r["name"]).lower()
                or needle in str(r.get("destination_name") or "").lower()
                or needle in str(r.get("district_name") or "").lower()
            ]
        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        return PaginatedAdminAttractionResponse(
            items=[AdminAttractionItem(**r) for r in filtered[start : start + page_size]],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def admin_create_attraction(
        self,
        *,
        admin: AuthenticatedUser,
        payload: AdminAttractionCreateRequest,
        request_id: str | None = None,
    ) -> AdminAttractionItem:
        destination = self.repo.get_destination_with_district(payload.destination_id)
        if not destination:
            raise AppException(
                message="Selected destination was not found.",
                code="DESTINATION_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        row = self.repo.create_admin_attraction(
            {
                **payload.model_dump(),
                "district_id": str(destination["district_id"]),
            }
        )
        invalidate_public_cache()
        self.audit_repo.record_event(
            actor_user_id=admin.user_id,
            actor_role=",".join(admin.roles),
            event_type="admin_attraction_created",
            resource_type="tourist_attraction",
            resource_id=str(row["id"]),
            request_id=request_id,
            metadata={"name": row["name"], "status": row["publication_status"]},
        )
        matched = next(
            (a for a in self.repo.list_admin_attractions() if a["id"] == str(row["id"])),
            None,
        )
        if matched:
            return AdminAttractionItem(**matched)
        return AdminAttractionItem(
            id=str(row["id"]),
            slug=str(row["slug"]),
            destination_id=str(row["destination_id"]),
            destination_name=str(destination["name"]),
            district_id=str(row["district_id"]),
            name=str(row["name"]),
            attraction_type=str(row.get("attraction_type") or "landmark"),
            description=str(row["description"]),
            publication_status=row["publication_status"],
            is_featured=bool(row.get("is_featured")),
        )

    def admin_update_attraction(
        self,
        *,
        admin: AuthenticatedUser,
        attraction_id: str,
        payload: AdminAttractionUpdateRequest,
        request_id: str | None = None,
    ) -> AdminAttractionItem:
        updates = payload.model_dump(exclude_none=True)
        if "destination_id" in updates:
            destination = self.repo.get_destination_with_district(str(updates["destination_id"]))
            if not destination:
                raise AppException(
                    message="Selected destination was not found.",
                    code="DESTINATION_NOT_FOUND",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
            updates["district_id"] = str(destination["district_id"])

        updated = self.repo.update_admin_attraction(attraction_id=attraction_id, updates=updates)
        if not updated:
            raise AppException(
                message="Tourist attraction not found.",
                code="ATTRACTION_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        invalidate_public_cache()
        self.audit_repo.record_event(
            actor_user_id=admin.user_id,
            actor_role=",".join(admin.roles),
            event_type="admin_attraction_updated",
            resource_type="tourist_attraction",
            resource_id=attraction_id,
            request_id=request_id,
            metadata={"updated_fields": sorted(updates.keys())},
        )
        matched = next(
            (a for a in self.repo.list_admin_attractions() if a["id"] == attraction_id), None
        )
        if matched:
            return AdminAttractionItem(**matched)
        return AdminAttractionItem(
            id=str(updated["id"]),
            slug=str(updated["slug"]),
            destination_id=str(updated["destination_id"]),
            district_id=str(updated["district_id"]),
            name=str(updated["name"]),
            attraction_type=str(updated.get("attraction_type") or "landmark"),
            description=str(updated["description"]),
            publication_status=updated["publication_status"],
            is_featured=bool(updated.get("is_featured")),
        )

    def admin_list_categories(self) -> list[AdminCategoryItem]:
        return [AdminCategoryItem(**c) for c in self.repo.list_admin_categories()]

    def admin_update_category(
        self,
        *,
        admin: AuthenticatedUser,
        category_id: str,
        payload: AdminCategoryUpdateRequest,
        request_id: str | None = None,
    ) -> AdminCategoryItem:
        updates = payload.model_dump(exclude_none=True)
        updated = self.repo.update_admin_category(category_id=category_id, updates=updates)
        if not updated:
            raise AppException(
                message="Tourism category not found.",
                code="CATEGORY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        invalidate_public_cache()
        self.audit_repo.record_event(
            actor_user_id=admin.user_id,
            actor_role=",".join(admin.roles),
            event_type="admin_category_updated",
            resource_type="business_category",
            resource_id=category_id,
            request_id=request_id,
            metadata={"updated_fields": sorted(updates.keys()), "is_active": updated.get("is_active")},
        )
        refreshed = next(
            (c for c in self.repo.list_admin_categories() if c["id"] == category_id), None
        )
        if refreshed:
            return AdminCategoryItem(**refreshed)
        return AdminCategoryItem(**updated)

    # -----------------------------------------------------------------------
    # Administrator Reports & CSV Export (No Bookings / Revenue / Payments)
    # -----------------------------------------------------------------------

    def admin_generate_report(
        self,
        *,
        report_type: AdminReportType,
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> AdminReportResponse:
        src = self.repo.get_report_source_data()
        district_map = {str(d["id"]): dict(d) for d in src["districts"]}
        cat_map = {str(c["slug"]): str(c["name"]) for c in src["categories"]}
        profile_map = {str(p["id"]): dict(p) for p in src["profiles"]}
        biz_map = {str(b["id"]): dict(b) for b in src["businesses"]}
        tourist_ids = {str(r["user_id"]) for r in src["tourist_roles"]}

        columns: list[str] = []
        rows: list[dict[str, Any]] = []
        summary: dict[str, Any] = {}

        if report_type == "tourist_registrations":
            columns = ["User ID", "Full Name", "Email", "Account Status", "Registered Date"]
            tourists = [
                p
                for p in src["profiles"]
                if str(p["id"]) in tourist_ids
                and _in_date_range(p.get("created_at"), start_date, end_date)
            ]
            for p in tourists:
                rows.append(
                    {
                        "User ID": str(p["id"]),
                        "Full Name": p["full_name"],
                        "Email": p["email"],
                        "Account Status": p["account_status"],
                        "Registered Date": str(p.get("created_at") or "")[:10],
                    }
                )
            summary = {
                "active": sum(1 for p in tourists if p["account_status"] == "active"),
                "suspended": sum(1 for p in tourists if p["account_status"] == "suspended"),
            }

        elif report_type == "business_registrations":
            columns = [
                "Reference",
                "Business Name",
                "Owner Name",
                "District",
                "Status",
                "Registered Date",
            ]
            businesses = [
                b
                for b in src["businesses"]
                if _in_date_range(b.get("created_at"), start_date, end_date)
            ]
            for b in businesses:
                owner = profile_map.get(str(b.get("owner_user_id") or ""), {})
                dist = district_map.get(str(b.get("district_id") or ""), {})
                st = str(b.get("application_status") or b.get("verification_status") or "draft")
                rows.append(
                    {
                        "Reference": b.get("registration_ref") or "",
                        "Business Name": b["business_name"],
                        "Owner Name": owner.get("full_name") or "Unknown",
                        "District": dist.get("name") or "Karnataka",
                        "Status": st,
                        "Registered Date": str(b.get("created_at") or "")[:10],
                    }
                )
            summary = {"businesses_in_range": len(businesses)}

        elif report_type == "verification_status":
            columns = ["Application Status", "Business Count", "Share (%)"]
            businesses = [
                b
                for b in src["businesses"]
                if _in_date_range(b.get("created_at"), start_date, end_date)
            ]
            counts: dict[str, int] = {}
            for b in businesses:
                st = str(b.get("application_status") or b.get("verification_status") or "draft")
                counts[st] = counts.get(st, 0) + 1
            total_b = max(1, len(businesses))
            for st, cnt in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])):
                rows.append(
                    {
                        "Application Status": st.replace("_", " ").title(),
                        "Business Count": cnt,
                        "Share (%)": round((cnt / total_b) * 100, 1),
                    }
                )
            summary = {"total_businesses": len(businesses)}

        elif report_type == "services_by_category":
            columns = ["Category", "Total Services", "Published", "Draft", "Unpublished"]
            services = [
                s
                for s in src["services"]
                if _in_date_range(s.get("created_at"), start_date, end_date)
            ]
            grouped: dict[str, dict[str, int]] = {
                slug: {"total": 0, "published": 0, "draft": 0, "unpublished": 0}
                for slug in cat_map
            }
            for s in services:
                slug = str(s["category_slug"])
                bucket = grouped.setdefault(
                    slug, {"total": 0, "published": 0, "draft": 0, "unpublished": 0}
                )
                bucket["total"] += 1
                pub = str(s.get("publication_status") or "draft")
                if pub in ("published", "draft", "unpublished"):
                    bucket[pub] += 1
            for slug, bucket in grouped.items():
                rows.append(
                    {
                        "Category": cat_map.get(slug, slug.replace("-", " ").title()),
                        "Total Services": bucket["total"],
                        "Published": bucket["published"],
                        "Draft": bucket["draft"],
                        "Unpublished": bucket["unpublished"],
                    }
                )
            summary = {"total_services": len(services)}

        elif report_type == "businesses_by_district":
            columns = ["District", "Region", "Total Businesses", "Approved", "Pending / Review"]
            businesses = [
                b
                for b in src["businesses"]
                if _in_date_range(b.get("created_at"), start_date, end_date)
            ]
            by_dist: dict[str, dict[str, Any]] = {}
            for b in businesses:
                did = str(b.get("district_id") or "unassigned")
                dist = district_map.get(did, {"name": "Unassigned", "region": "Karnataka"})
                entry = by_dist.setdefault(
                    did,
                    {
                        "District": dist.get("name") or "Unassigned",
                        "Region": dist.get("region") or "Karnataka",
                        "Total Businesses": 0,
                        "Approved": 0,
                        "Pending / Review": 0,
                    },
                )
                entry["Total Businesses"] += 1
                st = str(b.get("application_status") or b.get("verification_status") or "draft")
                if st == "approved":
                    entry["Approved"] += 1
                elif st in ("submitted", "under_review", "pending"):
                    entry["Pending / Review"] += 1
            rows = sorted(
                by_dist.values(),
                key=lambda r: (-int(r["Total Businesses"]), str(r["District"])),
            )
            summary = {"districts_with_businesses": len(rows)}

        elif report_type == "service_publication_status":
            columns = [
                "Service Title",
                "Business Name",
                "Category",
                "Publication Status",
                "Created Date",
            ]
            services = [
                s
                for s in src["services"]
                if _in_date_range(s.get("created_at"), start_date, end_date)
            ]
            for s in services:
                biz = biz_map.get(str(s.get("business_id") or ""), {})
                rows.append(
                    {
                        "Service Title": s["title"],
                        "Business Name": biz.get("business_name") or "Unknown",
                        "Category": cat_map.get(str(s["category_slug"]), str(s["category_slug"])),
                        "Publication Status": str(s.get("publication_status") or "draft").title(),
                        "Created Date": str(s.get("created_at") or "")[:10],
                    }
                )
            summary = {
                "published": sum(1 for s in services if s.get("publication_status") == "published"),
                "unpublished": sum(
                    1 for s in services if s.get("publication_status") == "unpublished"
                ),
            }

        return AdminReportResponse(
            report_type=report_type,
            title=_REPORT_TITLES[report_type],
            generated_at=datetime.now(timezone.utc),
            start_date=start_date,
            end_date=end_date,
            columns=columns,
            rows=rows,
            total_records=len(rows),
            summary=summary,
        )

    def render_report_csv(self, report: AdminReportResponse) -> str:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow([_csv_safe(col) for col in report.columns])
        for row in report.rows:
            writer.writerow([_csv_safe(row.get(col, "")) for col in report.columns])
        return buf.getvalue()

    # -----------------------------------------------------------------------
    # Administrator Audit Logs
    # -----------------------------------------------------------------------

    def admin_list_audit_logs(
        self,
        *,
        event_type: str | None = None,
        resource_type: str | None = None,
        q: str | None = None,
        start_date: str | None = None,
        end_date: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedAdminAuditLogResponse:
        rows, profiles = self.repo.list_admin_audit_logs()
        avail_events = sorted({str(r["event_type"]) for r in rows if r.get("event_type")})
        avail_resources = sorted({str(r["resource_type"]) for r in rows if r.get("resource_type")})

        filtered = []
        needle = q.strip().lower() if q and q.strip() else None
        for r in rows:
            if event_type and event_type != "all" and r.get("event_type") != event_type:
                continue
            if resource_type and resource_type != "all" and r.get("resource_type") != resource_type:
                continue
            if not _in_date_range(r.get("created_at"), start_date, end_date):
                continue
            actor = profiles.get(str(r.get("actor_user_id") or ""), {})
            if needle:
                haystack = " ".join(
                    [
                        str(r.get("event_type") or ""),
                        str(r.get("resource_type") or ""),
                        str(r.get("resource_id") or ""),
                        str(actor.get("full_name") or ""),
                        str(actor.get("email") or ""),
                    ]
                ).lower()
                if needle not in haystack:
                    continue
            filtered.append(r)

        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        items = [_map_activity_item(r, profiles) for r in filtered[start : start + page_size]]

        return PaginatedAdminAuditLogResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            available_event_types=avail_events,
            available_resource_types=avail_resources,
        )

    # -----------------------------------------------------------------------
    # Business Owner Dashboard Overview
    # -----------------------------------------------------------------------

    def get_business_dashboard_overview(
        self, owner_user_id: str
    ) -> BusinessDashboardOverviewResponse:
        raw = self.repo.get_owner_dashboard_raw(owner_user_id)
        businesses = [
            BusinessSummary(
                **{
                    **b,
                    "publication_status": b.get("publication_status") or "draft",
                    "onboarding_completed": bool(b.get("onboarding_completed", False)),
                }
            )
            for b in raw["businesses"]
        ]
        biz_name_map = {str(b.id): b.business_name for b in businesses}

        approved_b = sum(1 for b in businesses if b.application_status == "approved")
        pending_b = sum(
            1 for b in businesses if b.application_status in ("submitted", "under_review")
        )
        correction_b = sum(1 for b in businesses if b.application_status == "correction_required")
        draft_b = sum(1 for b in businesses if b.application_status == "draft")
        suspended_b = sum(1 for b in businesses if b.application_status == "suspended")

        services = raw["services"]
        pricing_ids = raw["pricing_service_ids"]
        avail_ids = raw["availability_service_ids"]

        published_s = sum(1 for s in services if s.get("publication_status") == "published")
        draft_s = sum(1 for s in services if s.get("publication_status") == "draft")
        unpublished_s = sum(1 for s in services if s.get("publication_status") == "unpublished")
        archived_s = sum(1 for s in services if s.get("publication_status") == "archived")

        attention_items: list[BusinessServiceAttentionItem] = []
        for s in services:
            sid = str(s["id"])
            pub = str(s.get("publication_status") or "draft")
            reason: str | None = None
            if pub == "unpublished":
                reason = "Unpublished or paused — review status before republishing."
            elif pub == "draft" and sid not in pricing_ids:
                reason = "Draft missing INR pricing configuration."
            elif pub == "draft" and sid not in avail_ids:
                reason = "Draft missing operating hours or availability schedule."
            elif pub == "published" and (sid not in pricing_ids or sid not in avail_ids):
                reason = "Published service missing active pricing or availability setup."
            if reason:
                attention_items.append(
                    BusinessServiceAttentionItem(
                        id=sid,
                        business_id=str(s["business_id"]),
                        business_name=biz_name_map.get(str(s["business_id"]), "Business"),
                        title=str(s["title"]),
                        category_slug=str(s["category_slug"]),
                        publication_status=pub,
                        attention_reason=reason,
                        updated_at=s.get("updated_at"),
                    )
                )

        notifications = [OwnerNotificationRecord(**n) for n in raw["notifications"]]
        return BusinessDashboardOverviewResponse(
            registered_businesses=len(businesses),
            approved_businesses=approved_b,
            pending_applications=pending_b,
            correction_required_businesses=correction_b,
            draft_businesses=draft_b,
            suspended_businesses=suspended_b,
            total_services=len(services),
            published_services=published_s,
            draft_services=draft_s,
            unpublished_services=unpublished_s,
            archived_services=archived_s,
            unread_notifications=int(raw["unread_count"]),
            businesses=businesses,
            services_requiring_attention=attention_items[:8],
            recent_notifications=notifications,
        )

    # -----------------------------------------------------------------------
    # Tourist Dashboard, Saved Places/Services & Notifications
    # -----------------------------------------------------------------------

    def get_tourist_saved_collections(self, user_id: str) -> SavedCollectionsResponse:
        raw = self.repo.get_saved_collections(user_id)
        return SavedCollectionsResponse(
            destinations=[SavedDestinationItem(**d) for d in raw["destinations"]],
            services=[SavedServiceItem(**s) for s in raw["services"]],
        )

    def get_tourist_saved_ids(self, user_id: str) -> SavedIdsResponse:
        ids = self.repo.get_saved_ids(user_id)
        return SavedIdsResponse(**ids)

    def save_tourist_destination(self, *, user_id: str, destination_id: str) -> SavedIdsResponse:
        if not self.repo.destination_is_published(destination_id):
            raise AppException(
                message="Destination is not currently published or does not exist.",
                code="DESTINATION_UNAVAILABLE",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        self.repo.save_destination(user_id=user_id, destination_id=destination_id)
        return self.get_tourist_saved_ids(user_id)

    def remove_tourist_destination(self, *, user_id: str, destination_id: str) -> SavedIdsResponse:
        self.repo.remove_saved_destination(user_id=user_id, destination_id=destination_id)
        return self.get_tourist_saved_ids(user_id)

    def save_tourist_service(self, *, user_id: str, service_id: str) -> SavedIdsResponse:
        if not self.repo.service_is_published(service_id):
            raise AppException(
                message="Service is not currently published or available.",
                code="SERVICE_UNAVAILABLE",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        self.repo.save_service(user_id=user_id, service_id=service_id)
        return self.get_tourist_saved_ids(user_id)

    def remove_tourist_service(self, *, user_id: str, service_id: str) -> SavedIdsResponse:
        self.repo.remove_saved_service(user_id=user_id, service_id=service_id)
        return self.get_tourist_saved_ids(user_id)

    def list_tourist_notifications(self, user_id: str) -> list[OwnerNotificationRecord]:
        rows = self.repo.list_user_notifications(user_id, limit=40)
        return [OwnerNotificationRecord(**r) for r in rows]

    def mark_tourist_notification_read(self, *, user_id: str, notification_id: str) -> None:
        self.repo.mark_user_notification_read(user_id=user_id, notification_id=notification_id)

    def mark_all_tourist_notifications_read(self, *, user_id: str) -> int:
        return self.repo.mark_all_user_notifications_read(user_id=user_id)

    def get_tourist_dashboard_overview(
        self, current_user: AuthenticatedUser
    ) -> TouristDashboardOverviewResponse:
        tp = self.user_repo.get_tourist_profile(current_user.user_id) or {}
        saved = self.get_tourist_saved_collections(current_user.user_id)
        notifs = self.list_tourist_notifications(current_user.user_id)
        unread = sum(1 for n in notifs if not n.is_read)

        checks = [
            ("Full Name", bool(current_user.full_name and len(current_user.full_name.strip()) >= 2)),
            ("Phone Number", bool(current_user.phone)),
            ("Profile Photo", bool(current_user.avatar_url)),
            ("Home City", bool(tp.get("home_city"))),
            ("Travel Interests", bool(tp.get("travel_interests"))),
        ]
        completed = sum(1 for _, ok in checks if ok)
        missing = [label for label, ok in checks if not ok]
        pct = round((completed / len(checks)) * 100)

        activity: list[TouristActivityEntry] = []
        for dest in saved.destinations[:3]:
            activity.append(
                TouristActivityEntry(
                    id=f"dest-{dest.saved_id}",
                    activity_type="saved_destination",
                    title=f"Saved destination: {dest.name}",
                    detail=dest.district_name or "Karnataka",
                    href=f"/destinations/{dest.slug}" if dest.is_available else "/tourist/saved",
                    timestamp=dest.saved_at,
                )
            )
        for svc in saved.services[:3]:
            activity.append(
                TouristActivityEntry(
                    id=f"svc-{svc.saved_id}",
                    activity_type="saved_service",
                    title=f"Saved experience: {svc.title}",
                    detail=svc.business_name or svc.category_name or "Karnataka",
                    href=f"/services/{svc.slug}" if svc.is_available else "/tourist/saved",
                    timestamp=svc.saved_at,
                )
            )
        for n in notifs[:3]:
            activity.append(
                TouristActivityEntry(
                    id=f"notif-{n.id}",
                    activity_type="notification",
                    title=n.title,
                    detail=n.body,
                    href="/tourist/notifications",
                    timestamp=n.created_at,
                )
            )
        activity.sort(key=lambda a: a.timestamp, reverse=True)

        return TouristDashboardOverviewResponse(
            profile_completion=ProfileCompletionSummary(
                percentage=pct,
                completed_fields=completed,
                total_fields=len(checks),
                missing_fields=missing,
            ),
            saved_destinations_count=len(saved.destinations),
            saved_services_count=len(saved.services),
            unread_notifications=unread,
            saved_destinations=saved.destinations[:4],
            saved_services=saved.services[:4],
            recent_notifications=notifs[:5],
            recent_activity=activity[:6],
        )
