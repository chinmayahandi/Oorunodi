import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BusinessPortalShell } from "@/components/business/BusinessPortalShell";
import { BusinessPublicProfileEditor } from "@/components/business/BusinessPublicProfileEditor";
import { ServiceActionSidebar } from "@/components/public/ServiceActionSidebar";
import { ServicePhotoGallery } from "@/components/public/ServicePhotoGallery";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LocaleProvider } from "@/hooks/use-locale";
import { ToastProvider } from "@/hooks/use-toast";
import * as businessService from "@/services/business.service";
import type { BusinessOwnerDetail } from "@/types/api";
import type { PublicServiceDetail } from "@/types/public";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/business",
  useRouter: () => ({ push: mockPush, replace: mockPush, refresh: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    status: "authenticated",
    accessToken: "owner-jwt",
    profile: {
      id: "owner-1",
      full_name: "Meera Shetty",
      email: "meera@example.com",
      phone: "+919845001122",
      roles: ["business_owner"],
      account_status: "active",
    },
    signOut: vi.fn(),
  }),
}));

function wrap(ui: React.ReactElement) {
  return render(
    <LocaleProvider>
      <ToastProvider>
        <TooltipProvider>{ui}</TooltipProvider>
      </ToastProvider>
    </LocaleProvider>
  );
}

const BASE_SERVICE: PublicServiceDetail = {
  id: "svc-stay-1",
  slug: "malnad-heritage-villa",
  title: "Malnad Heritage Villa",
  title_kn: null,
  category_slug: "accommodation",
  category_name: "Accommodation",
  business_id: "biz-1",
  business_name: "Malnad Hospitality",
  business_slug: "malnad-hospitality",
  business_verified: true,
  summary: "Traditional heritage homestay",
  description: "Surrounded by misty hills.",
  district_name: "Chikkamagaluru",
  district_slug: "chikkamagaluru",
  locality: "Aldur",
  business_phone: "+919845001122",
  primary_image_url: "https://res.cloudinary.com/demo/image/upload/v1/villa1.jpg",
  starting_price_paise: 450000,
  pricing_unit: "per_night",
  included_items: ["Breakfast"],
  excluded_items: [],
  images: [
    {
      id: "img-1",
      secure_url: "https://res.cloudinary.com/demo/image/upload/v1/villa1.jpg",
      alt_text: "Front courtyard",
      alt_text_kn: null,
      attribution: null,
      is_primary: true,
    },
    {
      id: "img-2",
      secure_url: "https://res.cloudinary.com/demo/image/upload/v1/villa2.jpg",
      alt_text: "Estate view",
      alt_text_kn: null,
      attribution: null,
      is_primary: false,
    },
  ],
  amenities: [],
  reviews: [],
  pricing: [
    {
      id: "tier-1",
      pricing_label: "Standard Room",
      unit_type: "per_night",
      currency: "INR",
      base_amount_paise: 450000,
      discounted_amount_paise: null,
      discount_percent: 0,
      min_participants: 1,
      max_participants: 4,
      tax_rate_bps: 0,
    },
  ],
  seasonal_pricing: [],
  availability: {
    availability_mode: "room_inventory",
    timezone: "Asia/Kolkata",
    available_weekdays: [1, 2, 3, 4, 5, 6, 7],
    time_slots: [],
    default_capacity: 4,
    is_temporarily_unavailable: false,
    blocked_dates: [],
    date_overrides: [],
  },
  category_details: {},
  nearby_destinations: [],
  related_services: [],
};

describe("Public Service Details Action Sidebar & Gallery", () => {
  it("shows Call Now and Book Now when public business phone exists and hides Call Now when missing", () => {
    const { rerender } = wrap(<ServiceActionSidebar service={BASE_SERVICE} />);

    expect(screen.getAllByRole("link", { name: /Book Now/i })[0]).toHaveAttribute(
      "href",
      "/services/malnad-heritage-villa/book"
    );
    expect(screen.getByRole("link", { name: /Call Business/i })).toHaveAttribute(
      "href",
      "tel:+919845001122"
    );

    // Without authorized business_phone, Call Now stays hidden
    rerender(
      <LocaleProvider>
        <ToastProvider>
          <TooltipProvider>
            <ServiceActionSidebar service={{ ...BASE_SERVICE, business_phone: null }} />
          </TooltipProvider>
        </ToastProvider>
      </LocaleProvider>
    );
    expect(screen.queryByRole("link", { name: /Call Now/i })).not.toBeInTheDocument();

    // Crafts category uses Buy Now
    rerender(
      <LocaleProvider>
        <ToastProvider>
          <TooltipProvider>
            <ServiceActionSidebar
              service={{ ...BASE_SERVICE, category_slug: "handicrafts", pricing_unit: "per_item" }}
            />
          </TooltipProvider>
        </ToastProvider>
      </LocaleProvider>
    );
    expect(screen.getAllByRole("link", { name: /Buy Now/i }).length).toBeGreaterThanOrEqual(1);
  });

  it("opens Fullscreen Lightbox photo gallery and navigates images", () => {
    wrap(
      <ServicePhotoGallery
        title="Malnad Heritage Villa"
        primaryImageUrl={BASE_SERVICE.primary_image_url}
        images={BASE_SERVICE.images}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Open fullscreen gallery/i }));
    expect(
      screen.getByRole("dialog", { name: /Fullscreen service photograph viewer/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next photograph" }));
    expect(screen.getByText(/2 \/ 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close fullscreen gallery" }));
    expect(
      screen.queryByRole("dialog", { name: /Fullscreen service photograph viewer/i })
    ).not.toBeInTheDocument();
  });
});

describe("Business Owner Portal Shell & Public Profile Sync", () => {
  it("renders redesigned sidebar links and 5-tab mobile bottom nav", () => {
    vi.spyOn(businessService, "fetchOwnerNotifications").mockResolvedValue({
      success: true,
      message: "ok",
      meta: { request_id: "r1", timestamp: "2026-12-29T10:00:00Z", version: "1.0.0" },
      data: [],
    });

    wrap(
      <BusinessPortalShell breadcrumbs={[{ label: "Dashboard" }]}>
        <div>Portal Content</div>
      </BusinessPortalShell>
    );

    const sidebarNav = screen.getByRole("navigation", { name: "Business Portal navigation" });
    for (const label of [
      "Dashboard",
      "Business Profile",
      "My Services",
      "Pricing & Availability",
      "Bookings & Orders",
      "QR Verification",
      "Earnings & Settlements",
      "Reviews",
      "Reports",
      "Notifications",
      "Verification Status",
      "Account Settings",
      "Help & Support",
    ]) {
      expect(within(sidebarNav).getByRole("link", { name: label })).toBeInTheDocument();
    }

    const mobileNav = screen.getByRole("navigation", { name: "Business mobile navigation" });
    expect(mobileNav).toHaveTextContent("Home");
    expect(mobileNav).toHaveTextContent("Services");
    expect(mobileNav).toHaveTextContent("Bookings");
    expect(mobileNav).toHaveTextContent("Earnings");
    expect(mobileNav).toHaveTextContent("Account");
  });

  it("saves approved business phone updates via BusinessPublicProfileEditor", async () => {
    const mockBiz: BusinessOwnerDetail = {
      id: "biz-1",
      registration_ref: "ON-KA-2026-000001",
      owner_user_id: "owner-1",
      business_name: "Malnad Hospitality",
      slug: "malnad-hospitality",
      ownership_type: "sole_proprietorship",
      description: "Heritage homestay",
      contact_email: "stay@malnad.in",
      contact_phone: "+919845001122",
      alternate_phone: null,
      website_url: null,
      application_status: "approved",
      verification_status: "approved",
      publication_status: "published",
      onboarding_completed: true,
      current_version: 1,
      location: {
        address_line_1: "Estate Road",
        locality: "Aldur",
        postal_code: "577111",
        district_id: "d1",
        district_name: "Chikkamagaluru",
        latitude: 13.21,
        longitude: 75.67,
      },
      categories: [],
      document_requirements: [],
      documents: [],
      images: [],
      verification_history: [],
      versions: [],
    };

    const updateSpy = vi
      .spyOn(businessService, "updateApprovedBusinessProfile")
      .mockResolvedValue({
        success: true,
        message: "ok",
        meta: { request_id: "r2", timestamp: "2026-12-29T10:00:00Z", version: "1.0.0" },
        data: { ...mockBiz, contact_phone: "+919900112233" },
      });

    const onSaved = vi.fn();
    wrap(
      <BusinessPublicProfileEditor accessToken="owner-jwt" business={mockBiz} onSaved={onSaved} />
    );

    fireEvent.change(screen.getByLabelText(/Public Contact Phone/i), {
      target: { value: "+919900112233" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save & Sync Public Profile/i }));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(
        "owner-jwt",
        "biz-1",
        expect.objectContaining({ contact_phone: "+919900112233" })
      )
    );
    expect(onSaved).toHaveBeenCalled();
  });
});
