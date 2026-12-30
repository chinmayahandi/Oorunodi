"""Business logic for verified booking-based reviews, rating distributions, responses, and moderation."""

from __future__ import annotations

import math
from typing import Any

from fastapi import status

from app.core.exceptions import AppException
from app.repositories.public_repository import invalidate_public_cache
from app.repositories.review_repository import ReviewRepository
from app.schemas.review import (
    AdminReviewModerateRequest,
    BusinessReviewResponseRequest,
    EligibleReviewBookingOut,
    PaginatedReviewsResponse,
    RatingSummaryOut,
    ReviewCreateRequest,
    ReviewModerationHistoryOut,
    ReviewOut,
    ReviewUpdateRequest,
)


def _compute_rating_summary(all_published_rows: list[dict[str, Any]]) -> RatingSummaryOut:
    dist = {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}
    total = 0
    rating_sum = 0
    for row in all_published_rows:
        r_val = int(row.get("rating") or 0)
        if 1 <= r_val <= 5:
            dist[str(r_val)] += 1
            rating_sum += r_val
            total += 1
    avg = round(rating_sum / total, 2) if total > 0 else 0.0
    return RatingSummaryOut(average_rating=avg, total_reviews=total, distribution=dist)


class ReviewService:
    """Enforces completed-booking eligibility, duplicate prevention, owner replies, and admin moderation."""

    def __init__(self, review_repo: ReviewRepository | None = None) -> None:
        self.repo = review_repo or ReviewRepository()

    def list_eligible_bookings(self, tourist_user_id: str) -> list[EligibleReviewBookingOut]:
        bookings = self.repo.get_completed_bookings_for_tourist(tourist_user_id)
        hydrated = self.repo.hydrate_bookings_meta(bookings)
        return [EligibleReviewBookingOut(**row) for row in hydrated]

    def create_review(self, *, tourist_user_id: str, payload: ReviewCreateRequest) -> ReviewOut:
        booking = self.repo.get_booking_for_review(payload.booking_id)
        if not booking or str(booking["tourist_user_id"]) != tourist_user_id:
            raise AppException(
                message="Booking not found for your account.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(booking["status"]) != "completed" or str(booking.get("payment_status_snapshot")) != "captured":
            raise AppException(
                message="Reviews can only be submitted after completing a paid booking.",
                code="REVIEW_NOT_ELIGIBLE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if self.repo.get_review_by_booking(payload.booking_id):
            raise AppException(
                message="A review has already been submitted for this booking.",
                code="REVIEW_ALREADY_EXISTS",
                status_code=status.HTTP_409_CONFLICT,
            )

        row = self.repo.insert_review(
            {
                "booking_id": payload.booking_id,
                "tourist_user_id": tourist_user_id,
                "business_id": str(booking["business_id"]),
                "service_id": str(booking["service_id"]),
                "rating": payload.rating,
                "title": payload.title.strip(),
                "comment": payload.comment.strip(),
                "is_published": True,
                "moderation_status": "published",
                "is_sandbox_booking": bool(booking.get("is_test_mode", True)),
            },
            [img.model_dump() for img in payload.images],
        )
        self.repo.recalculate_aggregates(
            service_id=str(booking["service_id"]),
            business_id=str(booking["business_id"]),
        )
        invalidate_public_cache()
        hydrated = self.repo.hydrate_reviews([row])
        return ReviewOut(**hydrated[0])

    def update_my_review(
        self, *, tourist_user_id: str, review_id: str, payload: ReviewUpdateRequest
    ) -> ReviewOut:
        existing = self.repo.get_review_raw(review_id)
        if not existing or str(existing["tourist_user_id"]) != tourist_user_id:
            raise AppException(
                message="Review not found.",
                code="REVIEW_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(existing.get("moderation_status")) == "removed":
            raise AppException(
                message="Removed reviews cannot be edited.",
                code="REVIEW_REMOVED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        updates: dict[str, Any] = {}
        if payload.rating is not None:
            updates["rating"] = payload.rating
        if payload.title is not None:
            updates["title"] = payload.title.strip()
        if payload.comment is not None:
            updates["comment"] = payload.comment.strip()
        if updates:
            updated = self.repo.update_review(review_id, updates)
            self.repo.recalculate_aggregates(
                service_id=str(existing["service_id"]),
                business_id=str(existing["business_id"]),
            )
            invalidate_public_cache()
        else:
            updated = existing
        return ReviewOut(**self.repo.hydrate_reviews([updated])[0])

    def delete_my_review(self, *, tourist_user_id: str, review_id: str) -> None:
        existing = self.repo.get_review_raw(review_id)
        if not existing or str(existing["tourist_user_id"]) != tourist_user_id:
            raise AppException(
                message="Review not found.",
                code="REVIEW_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        self.repo.soft_delete_review(review_id)
        self.repo.recalculate_aggregates(
            service_id=str(existing["service_id"]),
            business_id=str(existing["business_id"]),
        )
        invalidate_public_cache()

    def list_my_reviews(self, tourist_user_id: str) -> list[ReviewOut]:
        rows = self.repo.list_reviews_raw(tourist_user_id=tourist_user_id, published_only=False)
        return [ReviewOut(**r) for r in self.repo.hydrate_reviews(rows)]

    def list_public_reviews(
        self,
        *,
        service_id: str | None = None,
        business_id: str | None = None,
        rating: int | None = None,
        page: int = 1,
        page_size: int = 10,
    ) -> PaginatedReviewsResponse:
        all_rows = self.repo.list_reviews_raw(
            service_id=service_id,
            business_id=business_id,
            published_only=True,
        )
        summary = _compute_rating_summary(all_rows)
        filtered = [r for r in all_rows if rating is None or int(r.get("rating") or 0) == rating]
        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        sliced = filtered[start : start + page_size]
        hydrated = self.repo.hydrate_reviews(sliced)
        return PaginatedReviewsResponse(
            summary=summary,
            items=[ReviewOut(**r) for r in hydrated],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def list_owner_reviews(
        self,
        *,
        owner_user_id: str,
        service_id: str | None = None,
        rating: int | None = None,
        page: int = 1,
        page_size: int = 15,
    ) -> PaginatedReviewsResponse:
        biz_ids = self.repo.list_owned_business_ids(owner_user_id)
        all_rows = self.repo.list_reviews_raw(
            business_ids=biz_ids,
            service_id=service_id,
            published_only=True,
        )
        summary = _compute_rating_summary(all_rows)
        filtered = [r for r in all_rows if rating is None or int(r.get("rating") or 0) == rating]
        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        sliced = filtered[start : start + page_size]
        return PaginatedReviewsResponse(
            summary=summary,
            items=[ReviewOut(**r) for r in self.repo.hydrate_reviews(sliced)],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def respond_to_owner_review(
        self,
        *,
        owner_user_id: str,
        review_id: str,
        payload: BusinessReviewResponseRequest,
    ) -> ReviewOut:
        existing = self.repo.get_review_raw(review_id)
        if not existing:
            raise AppException(
                message="Review not found.",
                code="REVIEW_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        owned_ids = set(self.repo.list_owned_business_ids(owner_user_id))
        if str(existing["business_id"]) not in owned_ids:
            raise AppException(
                message="You can only respond to reviews for your own businesses.",
                code="FORBIDDEN_BUSINESS",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        self.repo.upsert_business_response(
            review_id=review_id,
            business_id=str(existing["business_id"]),
            owner_user_id=owner_user_id,
            response_text=payload.response_text,
        )
        invalidate_public_cache()
        return ReviewOut(**self.repo.hydrate_reviews([existing])[0])

    def list_admin_reviews(
        self,
        *,
        moderation_status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedReviewsResponse:
        rows = self.repo.list_reviews_raw(
            published_only=False,
            moderation_status=moderation_status,
        )
        summary = _compute_rating_summary(
            [r for r in rows if r.get("is_published") and r.get("moderation_status") == "published"]
        )
        total = len(rows)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        sliced = rows[start : start + page_size]
        return PaginatedReviewsResponse(
            summary=summary,
            items=[ReviewOut(**r) for r in self.repo.hydrate_reviews(sliced)],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def moderate_review(
        self,
        *,
        admin_user_id: str,
        review_id: str,
        payload: AdminReviewModerateRequest,
    ) -> ReviewOut:
        existing = self.repo.get_review_raw(review_id)
        if not existing:
            raise AppException(
                message="Review not found.",
                code="REVIEW_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        prev_status = str(existing.get("moderation_status") or "published")
        is_pub = payload.moderation_status == "published"
        action_map = {"published": "publish" if prev_status != "hidden" else "restore", "hidden": "hide", "removed": "remove"}
        updated = self.repo.update_review(
            review_id,
            {
                "moderation_status": payload.moderation_status,
                "is_published": is_pub,
                "moderation_reason": payload.reason.strip(),
                "moderated_by": admin_user_id,
            },
        )
        self.repo.insert_moderation_log(
            {
                "review_id": review_id,
                "actor_user_id": admin_user_id,
                "action": action_map[payload.moderation_status],
                "previous_status": prev_status,
                "new_status": payload.moderation_status,
                "reason": payload.reason.strip(),
            }
        )
        self.repo.recalculate_aggregates(
            service_id=str(existing["service_id"]),
            business_id=str(existing["business_id"]),
        )
        invalidate_public_cache()
        return ReviewOut(**self.repo.hydrate_reviews([updated])[0])

    def list_moderation_history(self, review_id: str | None = None) -> list[ReviewModerationHistoryOut]:
        return [ReviewModerationHistoryOut(**r) for r in self.repo.list_moderation_logs(review_id)]
