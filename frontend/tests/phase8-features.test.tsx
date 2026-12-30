import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RelatedServicesDiscovery } from "@/components/public/RelatedServicesDiscovery";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import { TripPlannerWorkspace } from "@/components/trip/TripPlannerWorkspace";
import * as phase8Service from "@/services/phase8.service";

vi.mock("next/navigation", () => ({
  usePathname: () => "/explore",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: null,
    session: null,
    profile: null,
  }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

describe("Phase 8 UI Features", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("displays 'No reviews yet' cleanly when zero verified reviews exist", async () => {
    vi.spyOn(phase8Service, "fetchServiceReviews").mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        summary: {
          average_rating: 0,
          total_reviews: 0,
          distribution: { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 },
        },
        items: [],
        total: 0,
        page: 1,
        page_size: 6,
        total_pages: 1,
      },
      meta: { timestamp: "", request_id: "r1", version: "v1" },
    });

    render(<ReviewsSection entityType="service" entityId="svc-empty" initialReviews={[]} />);

    expect(await screen.findByText("No reviews yet")).toBeInTheDocument();
  });

  it("renders verified booking reviews, distribution, and partner reply", async () => {
    vi.spyOn(phase8Service, "fetchServiceReviews").mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        summary: {
          average_rating: 4.5,
          total_reviews: 2,
          distribution: { "5": 1, "4": 1, "3": 0, "2": 0, "1": 0 },
        },
        items: [
          {
            id: "rev-1",
            booking_id: "bk-1",
            booking_ref: "ONBK-2026-000101",
            tourist_user_id: "t1",
            reviewer_name: "Ananya Rao",
            business_id: "b1",
            business_name: "Coorg Mist",
            service_id: "svc-1",
            service_title: "Estate Cottage",
            service_slug: "estate-cottage",
            rating: 5,
            title: "Peaceful coffee trail stay",
            comment: "Spotless rooms and authentic Kodagu breakfast.",
            is_published: true,
            is_sandbox_booking: true,
            moderation_status: "published",
            moderation_reason: null,
            images: [],
            business_response: "Thank you for visiting our estate!",
            business_responded_at: "2026-12-10T10:00:00Z",
            created_at: "2026-12-09T10:00:00Z",
            updated_at: "2026-12-10T10:00:00Z",
          },
        ],
        total: 1,
        page: 1,
        page_size: 6,
        total_pages: 1,
      },
      meta: { timestamp: "", request_id: "r2", version: "v1" },
    });

    render(<ReviewsSection entityType="service" entityId="svc-1" />);

    expect(await screen.findByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("Peaceful coffee trail stay")).toBeInTheDocument();
    expect(screen.getByText("Thank you for visiting our estate!")).toBeInTheDocument();
  });

  it("renders automatic 8-category related services with distance and Book Now link", () => {
    render(
      <RelatedServicesDiscovery
        entityType="destination"
        slug="badami"
        contextTitle="Badami"
        initialItems={[
          {
            service: {
              id: "svc-stay-1",
              slug: "badami-heritage-inn",
              title: "Badami Heritage Inn",
              title_kn: null,
              summary: "Rooms near cave temples",
              category_slug: "accommodation",
              category_name: "Accommodation",
              business_id: "b1",
              business_name: "Chalukya Stays",
              business_slug: "chalukya-stays",
              business_verified: true,
              district_name: "Bagalkote",
              district_slug: "bagalkot",
              locality: "Badami",
              latitude: 15.9189,
              longitude: 75.6854,
              starting_price_paise: 320000,
              pricing_unit: "per_night",
              category_details: {},
              average_rating: 4.7,
              review_count: 12,
              primary_image_url: null,
            },
            match_reason: "1.4 km from Badami",
            distance_km: 1.4,
            is_available_for_dates: true,
            remaining_capacity: 5,
            quoted_price_paise: 320000,
          },
        ]}
        initialByCategory={{
          accommodation: [
            {
              service: {
                id: "svc-stay-1",
                slug: "badami-heritage-inn",
                title: "Badami Heritage Inn",
                title_kn: null,
                summary: "Rooms near cave temples",
                category_slug: "accommodation",
                category_name: "Accommodation",
                business_id: "b1",
                business_name: "Chalukya Stays",
                business_slug: "chalukya-stays",
                business_verified: true,
                district_name: "Bagalkote",
                district_slug: "bagalkot",
                locality: "Badami",
                latitude: 15.9189,
                longitude: 75.6854,
                starting_price_paise: 320000,
                pricing_unit: "per_night",
                category_details: {},
                average_rating: 4.7,
                review_count: 12,
                primary_image_url: null,
              },
              match_reason: "1.4 km from Badami",
              distance_km: 1.4,
              is_available_for_dates: true,
              remaining_capacity: 5,
              quoted_price_paise: 320000,
            },
          ],
        }}
      />
    );

    expect(screen.getByText("Badami Heritage Inn")).toBeInTheDocument();
    expect(screen.getByText("1.4 km away")).toBeInTheDocument();
    expect(screen.getByText("Stays (1)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book Now" })).toHaveAttribute(
      "href",
      "/services/badami-heritage-inn?guests=2"
    );
  });

  it("generates database-driven day-wise itinerary and supports stop removal", async () => {
    vi.spyOn(phase8Service, "generateTripItinerary").mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        title: "2-Day Hampi Stone Trail",
        starting_city: "Bengaluru",
        destination_name: "Hampi",
        start_date: null,
        end_date: null,
        days_count: 2,
        travelers_count: 2,
        budget_inr: 15000,
        estimated_total_inr: 9500,
        transport_summary: "Road Trip / Cab",
        accommodation_summary: "Verified Stay",
        days: [
          {
            day_number: 1,
            date: null,
            title: "Virupaksha Temple & Hemakuta Hill",
            summary: "2 stops along verified coordinates",
            places: ["Virupaksha Temple", "Hemakuta Sunset Point"],
            stops: [
              {
                stop_id: "stop-1",
                entity_type: "attraction",
                slug: "virupaksha-temple",
                name: "Virupaksha Temple",
                district_name: "Vijayanagara",
                destination_name: "Hampi",
                time_window_label: "Morning (09:00)",
                visiting_hours: "6:00 AM - 8:00 PM",
                hours_verified: true,
                entry_fees: "INR 50",
                estimated_visit_minutes: 90,
                distance_from_prev_km: null,
                estimated_travel_minutes: null,
                latitude: 15.335,
                longitude: 76.46,
                summary: "Historic river temple complex",
                href: "/attractions/virupaksha-temple",
              },
              {
                stop_id: "stop-2",
                entity_type: "attraction",
                slug: "hemakuta-hill",
                name: "Hemakuta Sunset Point",
                district_name: "Vijayanagara",
                destination_name: "Hampi",
                time_window_label: "Afternoon (14:00)",
                visiting_hours: null,
                hours_verified: false,
                entry_fees: null,
                estimated_visit_minutes: 60,
                distance_from_prev_km: 1.2,
                estimated_travel_minutes: 10,
                latitude: 15.332,
                longitude: 76.458,
                summary: "Sunset hill view",
                href: "/attractions/hemakuta-hill",
              },
            ],
            suggested_stays: [],
            suggested_food: [],
            suggested_guides_or_activities: [],
            estimated_day_cost_inr: 4500,
            notes: null,
          },
        ],
        recommended_services: [],
        recommended_by_category: {},
        available_attractions_pool: [],
        packing_tips: ["Carry drinking water"],
        missing_data_notes: ["Visiting hours for Hemakuta Sunset Point are not verified in catalog."],
        disclaimer: "Saving a plan does not reserve inventory; confirm live dates via Book Now.",
      },
      meta: { timestamp: "", request_id: "r4", version: "v1" },
    });

    render(<TripPlannerWorkspace districts={[]} />);

    fireEvent.click(screen.getByRole("button", { name: /Generate Karnataka Itinerary/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue("2-Day Hampi Stone Trail")).toBeInTheDocument();
    });
    expect(screen.getByText("Virupaksha Temple")).toBeInTheDocument();
    expect(screen.getByText("Not verified in catalog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove Hemakuta Sunset Point" }));
    expect(screen.queryByText("Hemakuta Sunset Point")).not.toBeInTheDocument();
  });
});
