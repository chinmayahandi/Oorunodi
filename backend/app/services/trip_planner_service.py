"""Database-driven Trip Planner & Saved Itineraries service (zero AI usage)."""

from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Any

from fastapi import status
from fpdf import FPDF

from app.core.exceptions import AppException
from app.repositories.itinerary_repository import ItineraryRepository
from app.repositories.public_repository import PublicRepository, haversine_km
from app.schemas.public import PublicAttractionSummary, PublicDestinationSummary
from app.schemas.trip_planner import (
    GeneratedItineraryPayload,
    ItineraryDayPlan,
    ItineraryStopItem,
    PlannedServiceRecommendation,
    SaveItineraryRequest,
    SavedItineraryOut,
    TripPlannerRequest,
    UpdateItineraryRequest,
)

# Anchor coordinates for major Karnataka travel starting hubs
STARTING_HUB_COORDS: dict[str, tuple[float, float]] = {
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "mysuru": (12.2958, 76.6394),
    "mysore": (12.2958, 76.6394),
    "mangaluru": (12.9141, 74.8560),
    "mangalore": (12.9141, 74.8560),
    "hubballi": (15.3647, 75.1240),
    "hubli": (15.3647, 75.1240),
    "belagavi": (15.8497, 74.4977),
    "shivamogga": (13.9299, 75.5681),
    "udupi": (13.3409, 74.7421),
    "hosapete": (15.2689, 76.3909),
    "hospet": (15.2689, 76.3909),
    "vijayapura": (16.8302, 75.7100),
    "kalaburagi": (17.3297, 76.8343),
}

DAY_TIME_WINDOWS = [
    "09:00 AM – 10:45 AM",
    "11:15 AM – 01:00 PM",
    "02:30 PM – 04:15 PM",
    "04:45 PM – 06:15 PM",
]


def _latin1_safe(text: str) -> str:
    cleaned = (
        text.replace("₹", "Rs. ")
        .replace("—", "-")
        .replace("–", "-")
        .replace("’", "'")
        .replace("‘", "'")
        .replace("“", '"')
        .replace("”", '"')
    )
    return cleaned.encode("latin-1", "replace").decode("latin-1")


class TripPlannerService:
    """Deterministic itinerary builder grounded 100% in published Supabase catalog records."""

    def __init__(
        self,
        *,
        itinerary_repo: ItineraryRepository | None = None,
        public_repo: PublicRepository | None = None,
    ) -> None:
        self.repo = itinerary_repo or ItineraryRepository()
        self.public_repo = public_repo or PublicRepository()

    def _resolve_starting_coords(self, starting_city: str, target_districts: list[str]) -> tuple[float, float] | None:
        key = starting_city.strip().lower()
        for hub_key, coords in STARTING_HUB_COORDS.items():
            if hub_key in key:
                return coords
        dists = self.public_repo.list_districts(page=1, page_size=40).items
        for d in dists:
            if d.name.lower() in key or d.slug in key:
                if d.latitude is not None and d.longitude is not None:
                    return (d.latitude, d.longitude)
        if target_districts:
            for d in dists:
                if d.slug == target_districts[0] and d.latitude is not None and d.longitude is not None:
                    return (d.latitude, d.longitude)
        return (12.9716, 77.5946)

    def _build_candidate_stops(
        self,
        *,
        district_slugs: list[str],
        destination_slug: str | None,
        destination_name: str,
        interests: list[str],
    ) -> tuple[list[ItineraryStopItem], list[PublicDestinationSummary], list[str]]:
        missing_notes: list[str] = []
        dest_matches: list[PublicDestinationSummary] = []

        if destination_slug:
            try:
                detail = self.public_repo.get_destination_by_slug(destination_slug)
                dest_matches.append(detail)
            except Exception:
                pass

        for ds in district_slugs:
            page = self.public_repo.list_destinations(district_slug=ds, page=1, page_size=25)
            for d in page.items:
                if all(existing.id != d.id for existing in dest_matches):
                    dest_matches.append(d)

        if not dest_matches and destination_name and destination_name.lower() != "karnataka":
            # Check if destination_name matches a district or destination search
            q_dests = self.public_repo.list_destinations(q=destination_name, page=1, page_size=20).items
            dest_matches.extend(q_dests)
            if not dest_matches:
                all_dists = self.public_repo.list_districts(q=destination_name, page=1, page_size=5).items
                for dist in all_dists:
                    page = self.public_repo.list_destinations(district_slug=dist.slug, page=1, page_size=25)
                    dest_matches.extend(page.items)

        if not dest_matches:
            dest_matches = self.public_repo.list_destinations(featured=True, page=1, page_size=20).items

        # Collect published tourist attractions belonging to those destinations/districts
        attraction_rows: list[PublicAttractionSummary] = []
        seen_attr_ids: set[str] = set()
        for d in dest_matches[:12]:
            attrs = self.public_repo.list_attractions(destination_id=d.id, page=1, page_size=25).items
            for a in attrs:
                if a.id not in seen_attr_ids:
                    seen_attr_ids.add(a.id)
                    attraction_rows.append(a)

        for ds in district_slugs:
            attrs = self.public_repo.list_attractions(district_slug=ds, page=1, page_size=30).items
            for a in attrs:
                if a.id not in seen_attr_ids:
                    seen_attr_ids.add(a.id)
                    attraction_rows.append(a)

        # Score preference match when interests selected
        lower_interests = [i.lower() for i in interests]

        def _stop_priority(name: str, summary: str | None, types: list[str]) -> int:
            if not lower_interests:
                return 0
            hay = f"{name} {summary or ''} {' '.join(types)}".lower()
            return sum(1 for tok in lower_interests if any(word in hay for word in tok.split()))

        pool: list[ItineraryStopItem] = []
        dest_by_id = {d.id: d for d in dest_matches}

        for attr in attraction_rows:
            parent = dest_by_id.get(attr.destination_id)
            lat = attr.latitude if attr.latitude is not None else (parent.latitude if parent else None)
            lng = attr.longitude if attr.longitude is not None else (parent.longitude if parent else None)
            pool.append(
                ItineraryStopItem(
                    stop_id=attr.id,
                    entity_type="attraction",
                    slug=attr.slug,
                    name=attr.name,
                    district_name=attr.district_name or (parent.district_name if parent else None),
                    destination_name=attr.destination_name or (parent.name if parent else None),
                    time_window_label="",
                    visiting_hours=attr.visiting_hours or "Opening hours not verified in catalog",
                    hours_verified=bool(attr.visiting_hours),
                    entry_fees=attr.entry_fees,
                    estimated_visit_minutes=attr.estimated_visit_minutes or 90,
                    latitude=lat,
                    longitude=lng,
                    summary=attr.summary,
                    href=f"/attractions/{attr.slug}",
                )
            )

        # Also ensure published destinations themselves appear in the pool if attractions are sparse
        if len(pool) < 6:
            existing_names = {p.name.lower() for p in pool}
            for d in dest_matches:
                if d.name.lower() in existing_names:
                    continue
                pool.append(
                    ItineraryStopItem(
                        stop_id=d.id,
                        entity_type="destination",
                        slug=d.slug,
                        name=d.name,
                        district_name=d.district_name,
                        destination_name=d.name,
                        time_window_label="",
                        visiting_hours="Opening hours vary by monument/zone",
                        hours_verified=False,
                        entry_fees=None,
                        estimated_visit_minutes=120,
                        latitude=d.latitude,
                        longitude=d.longitude,
                        summary=d.description[:140] if d.description else None,
                        href=f"/destinations/{d.slug}",
                    )
                )

        if not pool:
            missing_notes.append(
                "No published tourist attractions were found for the exact filter. Broaden district or destination filters."
            )
        elif any(not p.hours_verified for p in pool):
            missing_notes.append(
                "Some attractions do not have verified opening hours in the catalog yet; verify gate timings locally."
            )

        # Sort candidates cleanly before spatial nearest-neighbor clustering
        pool.sort(
            key=lambda s: _stop_priority(
                s.name, s.summary, [s.destination_name or "", s.district_name or ""]
            ),
            reverse=True,
        )
        return pool, dest_matches, missing_notes

    def generate_itinerary(self, payload: TripPlannerRequest) -> GeneratedItineraryPayload:
        days_count = payload.days_count
        end_date = payload.end_date
        if payload.start_date and payload.end_date and payload.end_date >= payload.start_date:
            days_count = min(14, max(1, (payload.end_date - payload.start_date).days + 1))
        elif payload.start_date:
            end_date = payload.start_date + timedelta(days=days_count - 1)

        district_slugs = list(payload.district_slugs)
        pool, dest_matches, missing_notes = self._build_candidate_stops(
            district_slugs=district_slugs,
            destination_slug=payload.destination_slug,
            destination_name=payload.destination_name,
            interests=payload.interests,
        )

        # Determine anchor coordinates & target district
        anchor_lat: float | None = None
        anchor_lng: float | None = None
        anchor_dist_id: str | None = None
        anchor_dist_slug: str | None = district_slugs[0] if district_slugs else None

        for d in dest_matches:
            if d.latitude is not None and d.longitude is not None:
                anchor_lat = d.latitude
                anchor_lng = d.longitude
                anchor_dist_id = d.district_id
                anchor_dist_slug = anchor_dist_slug or d.district_slug
                break

        start_coords = self._resolve_starting_coords(payload.starting_city, district_slugs)
        cur_lat, cur_lng = (anchor_lat, anchor_lng) if anchor_lat is not None and anchor_lng is not None else (start_coords or (12.9716, 77.5946))

        # Greedy nearest-neighbor spatial ordering for realistic day clustering
        remaining = list(pool)
        ordered_stops: list[ItineraryStopItem] = []
        while remaining and len(ordered_stops) < days_count * 4:
            best_idx = 0
            best_dist = float("inf")
            for idx, item in enumerate(remaining):
                if item.latitude is not None and item.longitude is not None:
                    d_km = haversine_km(cur_lat, cur_lng, item.latitude, item.longitude)
                else:
                    d_km = 999.0
                if d_km < best_dist:
                    best_dist = d_km
                    best_idx = idx
            picked = remaining.pop(best_idx)
            if best_dist < 500:
                picked = picked.model_copy(
                    update={
                        "distance_from_prev_km": round(best_dist, 1),
                        "estimated_travel_minutes": max(10, int(round((best_dist / 40.0) * 60))),
                    }
                )
            if picked.latitude is not None and picked.longitude is not None:
                cur_lat, cur_lng = picked.latitude, picked.longitude
            ordered_stops.append(picked)

        # Discover verified available services matching district/destination/coordinates & dates/travelers
        nearby_items, by_category = self.public_repo.discover_related_services(
            district_id=anchor_dist_id,
            district_slug=anchor_dist_slug,
            destination_name=payload.destination_name,
            latitude=anchor_lat,
            longitude=anchor_lng,
            start_date=payload.start_date,
            end_date=end_date,
            travelers=payload.travelers_count,
            budget_paise=(payload.budget_inr * 100) if payload.budget_inr else None,
        )

        rec_list: list[PlannedServiceRecommendation] = []
        rec_by_cat: dict[str, list[PlannedServiceRecommendation]] = {}

        def _map_rec(item: Any) -> PlannedServiceRecommendation:
            svc = item.service
            return PlannedServiceRecommendation(
                id=svc.id,
                slug=svc.slug,
                title=svc.title,
                subtitle=svc.business_name,
                district_name=svc.district_name,
                category_slug=svc.category_slug,
                category_name=svc.category_name,
                starting_price_paise=item.quoted_price_paise or svc.discounted_price_paise or svc.starting_price_paise,
                average_rating=svc.average_rating,
                review_count=svc.review_count,
                image_url=svc.primary_image_url,
                href=f"/services/{svc.slug}",
                match_reason=item.match_reason,
                distance_km=item.distance_km,
                is_available_for_dates=item.is_available_for_dates,
                remaining_capacity=item.remaining_capacity,
            )

        for item in nearby_items:
            mapped = _map_rec(item)
            rec_list.append(mapped)
            rec_by_cat.setdefault(mapped.category_slug, []).append(mapped)

        if not rec_by_cat.get("accommodation"):
            missing_notes.append(
                "No verified stays matched availability for your exact dates/travelers in this destination."
            )
        if not rec_by_cat.get("tourist-guides"):
            missing_notes.append(
                "No verified local guides matched these destinations or group capacity yet."
            )

        # Group stops into day-by-day plans (up to 3–4 stops per day)
        per_day = max(1, min(4, math.ceil(len(ordered_stops) / days_count))) if ordered_stops else 0
        stays_rec = rec_by_cat.get("accommodation", [])
        food_rec = rec_by_cat.get("local-food", [])
        guide_act_rec = (
            rec_by_cat.get("tourist-guides", [])
            + rec_by_cat.get("cultural-activities", [])
            + rec_by_cat.get("adventure-tourism", [])
            + rec_by_cat.get("rural-tourism", [])
        )
        transport_rec = rec_by_cat.get("transportation", [])

        stay_nightly_inr = (
            int((stays_rec[0].starting_price_paise or 0) // 100) if stays_rec else 0
        )
        guide_day_inr = (
            int((guide_act_rec[0].starting_price_paise or 0) // 100) if guide_act_rec else 0
        )

        days: list[ItineraryDayPlan] = []
        estimated_total_inr = 0

        for day_num in range(1, days_count + 1):
            day_date = (
                (payload.start_date + timedelta(days=day_num - 1)).isoformat()
                if payload.start_date
                else None
            )
            slice_start = (day_num - 1) * per_day
            day_raw = ordered_stops[slice_start : slice_start + per_day]
            day_stops = [
                stop.model_copy(
                    update={
                        "time_window_label": DAY_TIME_WINDOWS[idx % len(DAY_TIME_WINDOWS)]
                    }
                )
                for idx, stop in enumerate(day_raw)
            ]

            focus_area = (
                day_stops[0].destination_name or day_stops[0].district_name or payload.destination_name
                if day_stops
                else payload.destination_name
            )
            day_cost = stay_nightly_inr + (guide_day_inr if day_num == 1 else 0)
            estimated_total_inr += day_cost

            days.append(
                ItineraryDayPlan(
                    day_number=day_num,
                    date=day_date,
                    title=f"Day {day_num}: Exploring {focus_area}",
                    summary=(
                        f"{len(day_stops)} database-verified stop(s) sequenced by geographical proximity."
                        if day_stops
                        else f"Flexible leisure & local craft exploration in {payload.destination_name}."
                    ),
                    places=[s.name for s in day_stops],
                    stops=day_stops,
                    suggested_stays=[s.title for s in stays_rec[:2]],
                    suggested_food=[s.title for s in food_rec[:2]],
                    suggested_guides_or_activities=[s.title for s in guide_act_rec[:2]],
                    estimated_day_cost_inr=day_cost,
                    notes=(
                        "Estimated travel times assume ~40 km/h regional Karnataka driving speeds."
                        if day_stops
                        else None
                    ),
                )
            )

        resolved_dest_label = (
            dest_matches[0].district_name or dest_matches[0].name
            if dest_matches and payload.destination_name.lower() == "karnataka"
            else payload.destination_name
        )

        return GeneratedItineraryPayload(
            title=f"{days_count}-Day {resolved_dest_label} Trip Plan",
            starting_city=payload.starting_city,
            destination_name=resolved_dest_label,
            start_date=payload.start_date.isoformat() if payload.start_date else None,
            end_date=end_date.isoformat() if end_date else None,
            days_count=days_count,
            travelers_count=payload.travelers_count,
            budget_inr=payload.budget_inr or 0,
            estimated_total_inr=estimated_total_inr,
            transport_summary=(
                f"{payload.transport_preference} · {len(transport_rec)} verified transport option(s) found."
            ),
            accommodation_summary=(
                f"{payload.accommodation_preference} · {len(stays_rec)} verified stay option(s) matching capacity."
            ),
            days=days,
            recommended_services=rec_list[:16],
            recommended_by_category=rec_by_cat,
            available_attractions_pool=pool,
            packing_tips=[
                "Carry valid photo ID and downloaded booking QR passes.",
                "Verify heritage site dress codes and local temple timings before departure.",
            ],
            missing_data_notes=missing_notes,
        )

    # -----------------------------------------------------------------------
    # Tourist Saved Trip Plans CRUD & PDF (No bookings/reservations created)
    # -----------------------------------------------------------------------

    def list_my_itineraries(self, user_id: str) -> list[SavedItineraryOut]:
        return [
            SavedItineraryOut(**{**r, "is_ai_generated": False, "is_booking": False})
            for r in self.repo.list_saved_itineraries(user_id)
        ]

    def get_my_itinerary(self, itinerary_id: str, user_id: str) -> SavedItineraryOut:
        row = self.repo.get_saved_itinerary(itinerary_id, user_id)
        if not row:
            raise AppException(
                message="Saved trip plan not found.",
                code="ITINERARY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return SavedItineraryOut(**{**row, "is_ai_generated": False, "is_booking": False})

    def save_itinerary(self, *, user_id: str, payload: SaveItineraryRequest) -> SavedItineraryOut:
        created = self.repo.insert_saved_itinerary(
            {
                "user_id": user_id,
                "title": payload.title.strip(),
                "starting_city": payload.starting_city.strip(),
                "destination_slug": payload.destination_slug,
                "destination_name": payload.destination_name.strip(),
                "start_date": payload.start_date.isoformat() if payload.start_date else None,
                "days_count": payload.days_count,
                "travelers_count": payload.travelers_count,
                "budget_inr": payload.budget_inr,
                "interests": payload.interests,
                "transport_preference": payload.transport_preference,
                "accommodation_preference": payload.accommodation_preference,
                "itinerary_json": payload.itinerary_json,
                "estimated_total_inr": payload.estimated_total_inr,
                "is_ai_generated": False,
                "ai_model": None,
            }
        )
        return SavedItineraryOut(**{**created, "is_ai_generated": False, "is_booking": False})

    def update_itinerary(
        self, *, itinerary_id: str, user_id: str, payload: UpdateItineraryRequest
    ) -> SavedItineraryOut:
        patch: dict[str, Any] = {}
        if payload.title is not None:
            patch["title"] = payload.title.strip()
        if payload.start_date is not None:
            patch["start_date"] = payload.start_date.isoformat()
        if payload.days_count is not None:
            patch["days_count"] = payload.days_count
        if payload.travelers_count is not None:
            patch["travelers_count"] = payload.travelers_count
        if payload.budget_inr is not None:
            patch["budget_inr"] = payload.budget_inr
        if payload.itinerary_json is not None:
            patch["itinerary_json"] = payload.itinerary_json
        if payload.estimated_total_inr is not None:
            patch["estimated_total_inr"] = payload.estimated_total_inr

        updated = self.repo.update_saved_itinerary(itinerary_id, user_id, patch)
        if not updated:
            raise AppException(
                message="Saved trip plan not found.",
                code="ITINERARY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return SavedItineraryOut(**{**updated, "is_ai_generated": False, "is_booking": False})

    def delete_itinerary(self, *, itinerary_id: str, user_id: str) -> None:
        if not self.repo.soft_delete_itinerary(itinerary_id, user_id):
            raise AppException(
                message="Saved trip plan not found.",
                code="ITINERARY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

    def render_itinerary_pdf(self, *, itinerary_id: str, user_id: str) -> tuple[str, bytes]:
        item = self.get_my_itinerary(itinerary_id, user_id)
        pdf = FPDF()
        pdf.set_auto_page_break(auto=True, margin=14)
        pdf.add_page()
        pdf.set_font("Helvetica", "B", 16)
        pdf.cell(0, 10, _latin1_safe("OoruNodi Karnataka Trip Plan"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 11)
        pdf.cell(0, 7, _latin1_safe(item.title), new_x="LMARGIN", new_y="NEXT")
        pdf.cell(
            0,
            6,
            _latin1_safe(
                f"From {item.starting_city} to {item.destination_name} | "
                f"{item.days_count} day(s) | {item.travelers_count} traveler(s) | "
                f"Estimated INR {item.estimated_total_inr:,}"
            ),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.ln(3)
        days = item.itinerary_json.get("days") if isinstance(item.itinerary_json, dict) else []
        for day in days or []:
            if not isinstance(day, dict):
                continue
            pdf.set_font("Helvetica", "B", 12)
            pdf.cell(
                0,
                7,
                _latin1_safe(f"Day {day.get('day_number', '')}: {day.get('title', '')}"),
                new_x="LMARGIN",
                new_y="NEXT",
            )
            pdf.set_font("Helvetica", "", 10)
            if day.get("summary"):
                pdf.set_x(pdf.l_margin)
                pdf.multi_cell(pdf.epw, 5, _latin1_safe(str(day.get("summary"))))
            stops = day.get("stops") or []
            for st in stops:
                if isinstance(st, dict):
                    line = f" - [{st.get('time_window_label', '')}] {st.get('name', '')}"
                    if st.get("visiting_hours"):
                        line += f" (Hours: {st['visiting_hours']})"
                    pdf.set_x(pdf.l_margin)
                    pdf.multi_cell(pdf.epw, 5, _latin1_safe(line))
            pdf.ln(2)
        pdf.set_font("Helvetica", "I", 9)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(
            pdf.epw,
            5,
            _latin1_safe(
                "Note: Saved trip plans do not reserve inventory or create bookings. "
                "Use OoruNodi Book Now on service pages to confirm availability and pricing."
            ),
        )
        return f"oorunodi-trip-plan-{itinerary_id[:8]}.pdf", bytes(pdf.output())
