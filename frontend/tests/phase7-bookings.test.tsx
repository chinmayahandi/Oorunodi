import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ServiceBookingForm } from "@/components/booking/ServiceBookingForm";
import { DASHBOARD_NAVIGATION } from "@/config/site";
import * as cashfreeLib from "@/lib/cashfree";
import * as bookingService from "@/services/booking.service";
import type { PublicServiceDetail } from "@/types/public";

const mockPush = vi.fn();
const mockToast = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    accessToken: "tourist-jwt",
    profile: {
      id: "tourist-1",
      full_name: "Aarav Rao",
      email: "aarav@example.com",
      phone: "9888777666",
      roles: ["tourist"],
    },
  }),
}));

const MOCK_SERVICE: PublicServiceDetail = {
  id: "svc-1",
  slug: "kodagu-estate-cottage",
  title: "Kodagu Estate Cottage",
  title_kn: null,
  category_slug: "accommodation",
  category_name: "Accommodation",
  business_id: "biz-1",
  business_name: "Kodagu Mist Homestay",
  business_slug: "kodagu-mist-homestay",
  business_verified: true,
  summary: "Peaceful coffee estate cottage stay",
  description: "Surrounded by Arabica plantations.",
  district_name: "Kodagu",
  district_slug: "kodagu",
  locality: "Madikeri",
  primary_image_url: null,
  starting_price_paise: 300000,
  pricing_unit: "per_night",
  included_items: ["Breakfast"],
  excluded_items: [],
  images: [],
  amenities: [],
  reviews: [],
  pricing: [
    {
      id: "price-1",
      pricing_label: "Per Night Cottage",
      unit_type: "per_night",
      base_amount_paise: 300000,
      discounted_amount_paise: null,
      discount_percent: 0,
      currency: "INR",
      tax_rate_bps: 0,
      min_participants: 1,
      max_participants: 4,
    },
  ],
  seasonal_pricing: [],
  availability: {
    availability_mode: "room_inventory",
    timezone: "Asia/Kolkata",
    available_weekdays: [1, 2, 3, 4, 5, 6, 7],
    time_slots: [],
    default_capacity: 3,
    is_temporarily_unavailable: false,
    blocked_dates: [],
    date_overrides: [],
  },
  category_details: {},
  nearby_destinations: [],
  related_services: [],
};

describe("Phase 7 Booking, Cashfree, QR & Finance Navigation", () => {
  it("exposes Phase 7 Booking, Payments, QR, and Finance links across dashboards", () => {
    expect(DASHBOARD_NAVIGATION.tourist.items.map((i) => i.href)).toEqual(
      expect.arrayContaining(["/tourist/bookings", "/tourist/payments"])
    );
    expect(DASHBOARD_NAVIGATION.business.items.map((i) => i.href)).toEqual(
      expect.arrayContaining(["/business/bookings", "/business/earnings"])
    );
    expect(DASHBOARD_NAVIGATION.admin.items.map((i) => i.href)).toContain("/admin/finance");
  });

  it("quotes live INR pricing and executes instant booking + Cashfree verify in ServiceBookingForm", async () => {
    const meta = { request_id: "req-1", timestamp: "2026-12-14T10:00:00Z", version: "1.0.0" };
    const todayIso = new Date().toISOString().slice(0, 10);
    const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    vi.spyOn(bookingService, "fetchServiceAvailabilityCalendar").mockResolvedValue({
      success: true,
      message: "ok",
      meta,
      data: {
        service_id: "svc-1",
        category_slug: "accommodation",
        is_temporarily_unavailable: false,
        max_bookable_quantity: 3,
        days: [
          {
            date: todayIso,
            weekday: "Mon",
            is_available: true,
            is_blocked: false,
            remaining_capacity: 3,
            total_capacity: 3,
            reserved_capacity: 0,
            slots: [],
            confirmed_bookings_count: 0,
          },
          {
            date: tomorrowIso,
            weekday: "Tue",
            is_available: true,
            is_blocked: false,
            remaining_capacity: 3,
            total_capacity: 3,
            reserved_capacity: 0,
            slots: [],
            confirmed_bookings_count: 0,
          },
        ],
      },
    });

    const quoteSpy = vi.spyOn(bookingService, "fetchBookingQuote").mockResolvedValue({
      success: true,
      message: "ok",
      meta,
      data: {
        service_id: "svc-1",
        business_id: "biz-1",
        category_slug: "accommodation",
        pricing_id: "price-1",
        pricing_label: "Per Night Cottage",
        unit_type: "per_night",
        is_available: true,
        availability_message: "Available for instant booking.",
        remaining_capacity: 3,
        nights_or_units: 1,
        quantity: 1,
        guest_count: 2,
        unit_amount_paise: 300000,
        subtotal_paise: 300000,
        discount_paise: 0,
        tax_paise: 0,
        total_paise: 300000,
        platform_commission_bps: 1000,
        platform_commission_paise: 30000,
        business_earnings_paise: 270000,
        commission_source: "global",
        cancellation_policy: {},
        is_test_mode: true,
      },
    });

    const createSpy = vi.spyOn(bookingService, "createBookingRequest").mockResolvedValue({
      success: true,
      message: "ok",
      meta,
      data: {
        id: "bk-1",
        booking_ref: "ON-BK-2026-000001",
      } as never,
    });

    const orderSpy = vi.spyOn(bookingService, "createCashfreeOrder").mockResolvedValue({
      success: true,
      message: "ok",
      meta,
      data: {
        booking_id: "bk-1",
        booking_ref: "ON-BK-2026-000001",
        payment_id: "pay-1",
        provider: "cashfree",
        order_id: "cf-ord-1",
        payment_session_id: "session_cf-ord-1",
        amount_paise: 300000,
        currency: "INR",
        payment_mode: "test",
        is_test_mode: true,
      },
    });

    const checkoutSpy = vi
      .spyOn(cashfreeLib, "openCashfreeSandboxCheckout")
      .mockResolvedValue({ redirected: false });

    const verifySpy = vi.spyOn(bookingService, "verifyCashfreeOrder").mockResolvedValue({
      success: true,
      message: "ok",
      meta,
      data: {
        id: "bk-1",
        booking_ref: "ON-BK-2026-000001",
        status: "confirmed",
      } as never,
    });

    render(<ServiceBookingForm service={MOCK_SERVICE} />);

    // Automatic quote runs cleanly without requiring a manual "Check Price" click
    await waitFor(() => expect(quoteSpy).toHaveBeenCalledTimes(1));
    const badges = await screen.findAllByText(/3 left/i);
    expect(badges.length).toBeGreaterThanOrEqual(1);

    // Plus/Minus room selector works within capacity bounds
    fireEvent.click(screen.getByRole("button", { name: "Increase Rooms" }));
    await waitFor(() => expect(quoteSpy.mock.calls.length).toBeGreaterThanOrEqual(2));

    fireEvent.click(screen.getByRole("button", { name: /Confirm Booking & Pay Now/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(orderSpy).toHaveBeenCalledWith("tourist-jwt", "bk-1"));
    await waitFor(() => expect(checkoutSpy).toHaveBeenCalledWith("session_cf-ord-1"));
    await waitFor(() => expect(verifySpy).toHaveBeenCalledWith("tourist-jwt", "cf-ord-1"));
    expect(mockPush).toHaveBeenCalledWith("/tourist/bookings?booking=bk-1");
  });
});
