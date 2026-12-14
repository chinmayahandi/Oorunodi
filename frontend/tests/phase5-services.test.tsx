import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CategoryServiceFields } from "@/components/services/CategoryServiceFields";
import { ServiceAvailabilityEditor } from "@/components/services/ServiceAvailabilityEditor";
import { ServicePricingEditor } from "@/components/services/ServicePricingEditor";
import {
  CATEGORY_ALLOWED_PRICING_UNITS,
  computeDiscountPercent,
} from "@/services/service-management.service";

describe("Phase 5 Category-Specific Service Management UI & Helpers", () => {
  it("computes integer discount percentages without floating-point errors", () => {
    expect(computeDiscountPercent(500000, 400000)).toBe(20);
    expect(computeDiscountPercent(250000, null)).toBe(0);
    expect(computeDiscountPercent(250000, 300000)).toBe(0);
  });

  it("restricts pricing units per category and renders category-specific fields", () => {
    expect(CATEGORY_ALLOWED_PRICING_UNITS.accommodation).toEqual(["per_night"]);
    expect(CATEGORY_ALLOWED_PRICING_UNITS.handicrafts).toEqual(["per_item"]);
    expect(CATEGORY_ALLOWED_PRICING_UNITS.transportation).toContain("per_km");

    const onChange = vi.fn();
    const { rerender } = render(
      <CategoryServiceFields
        categorySlug="accommodation"
        details={{ stay_type: "Estate Cottage", bed_type: "King Bed", available_rooms: 3, max_guests: 4 }}
        onChange={onChange}
      />
    );
    expect(screen.getByDisplayValue("Estate Cottage")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Channapatna Wooden Chess Set/i)).not.toBeInTheDocument();

    rerender(
      <CategoryServiceFields
        categorySlug="handicrafts"
        details={{ product_name: "Channapatna Wooden Chess Set", craft_tradition: "Lacquerware" }}
        onChange={onChange}
      />
    );
    expect(screen.getByDisplayValue("Channapatna Wooden Chess Set")).toBeInTheDocument();
  });

  it("displays automatic discount % and warns when offer exceeds base price in ServicePricingEditor", () => {
    const onChangePricing = vi.fn();
    const onChangeSeasonal = vi.fn();

    render(
      <ServicePricingEditor
        categorySlug="tourist-guides"
        pricing={[
          {
            pricing_label: "Full Day Hampi Tour",
            unit_type: "per_day",
            base_amount_paise: 500000,
            discounted_amount_paise: 400000,
            min_participants: 1,
            max_participants: 10,
          },
          {
            pricing_label: "Bad Rate",
            unit_type: "per_hour",
            base_amount_paise: 100000,
            discounted_amount_paise: 150000,
            min_participants: 1,
            max_participants: null,
          },
        ]}
        seasonalPricing={[]}
        onChangePricing={onChangePricing}
        onChangeSeasonal={onChangeSeasonal}
      />
    );

    expect(screen.getByText("20% OFF")).toBeInTheDocument();
    expect(screen.getByText(/Offer cannot exceed base price/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add Rate Tier/i }));
    expect(onChangePricing).toHaveBeenCalledTimes(1);
  });

  it("allows toggling weekdays and adding IST time slots in ServiceAvailabilityEditor", () => {
    const onChange = vi.fn();
    render(
      <ServiceAvailabilityEditor
        categorySlug="cultural-activities"
        availability={{
          availability_mode: "scheduled_sessions",
          timezone: "Asia/Kolkata",
          available_weekdays: [1, 2, 3, 4, 5],
          operating_start_time: "09:00",
          operating_end_time: "20:00",
          time_slots: [],
          default_capacity: 25,
          is_temporarily_unavailable: false,
          unavailability_reason: "",
          date_overrides: [],
        }}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Sat" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ available_weekdays: [1, 2, 3, 4, 5, 6] })
    );

    fireEvent.click(screen.getByRole("button", { name: /Add Time Slot/i }));
    expect(onChange).toHaveBeenCalled();
  });
});
