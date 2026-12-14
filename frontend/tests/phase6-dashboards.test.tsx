import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { DASHBOARD_NAVIGATION } from "@/config/site";
import * as dashboardService from "@/services/dashboard.service";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockToast = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

let mockAuthState: {
  accessToken: string | null;
  profile: { roles: string[] } | null;
} = {
  accessToken: "tourist-jwt",
  profile: { roles: ["tourist"] },
};

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => mockAuthState,
}));

describe("Phase 6 Role-Based Dashboards Navigation & Favorites UI", () => {
  it("provides complete role-based navigation without Phase 7+ booking/payment placeholders", () => {
    const adminIds = DASHBOARD_NAVIGATION.admin.items.map((i) => i.href);
    expect(adminIds).toEqual(
      expect.arrayContaining([
        "/admin",
        "/admin/tourists",
        "/admin/verifications",
        "/admin/services",
        "/admin/catalog",
        "/admin/reports",
        "/admin/audit",
      ])
    );

    const bizIds = DASHBOARD_NAVIGATION.business.items.map((i) => i.href);
    expect(bizIds).toEqual(
      expect.arrayContaining([
        "/business",
        "/business/businesses",
        "/business/services",
        "/business/pricing",
        "/business/availability",
        "/business/verification",
        "/business/notifications",
        "/business/profile",
      ])
    );

    const touristIds = DASHBOARD_NAVIGATION.tourist.items.map((i) => i.href);
    expect(touristIds).toEqual(
      expect.arrayContaining([
        "/tourist",
        "/tourist/saved",
        "/tourist/explore",
        "/tourist/services",
        "/tourist/profile",
        "/tourist/notifications",
        "/tourist/settings",
      ])
    );

    // Ensure Phase 8+ AI placeholders do not appear prematurely
    const allLabels = [
      ...DASHBOARD_NAVIGATION.admin.items,
      ...DASHBOARD_NAVIGATION.business.items,
      ...DASHBOARD_NAVIGATION.tourist.items,
    ].map((i) => i.label.toLowerCase());
    expect(allLabels.some((l) => l.includes("ai itinerary") || l.includes("easy split"))).toBe(
      false
    );
  });

  it("hides tourist SaveToggleButton for non-tourist authenticated roles", () => {
    mockAuthState = { accessToken: "admin-jwt", profile: { roles: ["admin"] } };
    const { container } = render(
      <SaveToggleButton itemType="destination" itemId="dest-1" itemTitle="Hampi" />
    );
    expect(container.firstChild).toBeNull();
  });

  it("toggles destination favorite state cleanly for signed-in tourists", async () => {
    mockAuthState = { accessToken: "tourist-token-123", profile: { roles: ["tourist"] } };

    const mockMeta = { request_id: "req-1", timestamp: "2026-12-14T10:00:00Z", version: "1.0.0" };
    vi.spyOn(dashboardService, "fetchTouristSavedIds").mockResolvedValue({
      success: true,
      message: "ok",
      meta: mockMeta,
      data: { destination_ids: [], service_ids: [] },
    });
    const saveSpy = vi.spyOn(dashboardService, "saveTouristDestination").mockResolvedValue({
      success: true,
      message: "saved",
      meta: mockMeta,
      data: { destination_ids: ["dest-1"], service_ids: [] },
    });

    render(
      <SaveToggleButton
        itemType="destination"
        itemId="dest-1"
        itemTitle="Mysuru Palace"
        variant="button"
      />
    );

    const btn = await screen.findByRole("button", { name: /save/i });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith("tourist-token-123", "dest-1");
    });
    expect(await screen.findByRole("button", { name: /saved/i })).toBeInTheDocument();
  });
});
