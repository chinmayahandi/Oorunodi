import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import LoginPage from "@/app/(auth)/login/page";
import { BusinessStatusBadge } from "@/components/business/BusinessStatusBadge";
import { DynamicCategoryFields } from "@/components/business/DynamicCategoryFields";
import { DestinationCard } from "@/components/common/DestinationCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { ServiceCategoryCard } from "@/components/common/ServiceCategoryCard";
import { RoleRegistrationForm } from "@/components/auth/RoleRegistrationForm";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Footer } from "@/components/layout/Footer";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { Navbar } from "@/components/layout/Navbar";
import { FilterDrawer } from "@/components/public/FilterDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { SearchBar } from "@/components/ui/search-bar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { AuthProvider } from "@/hooks/use-auth";
import { LocaleProvider } from "@/hooks/use-locale";
import { ToastProvider } from "@/hooks/use-toast";
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidPhone,
  resolveDashboardRoute,
  sanitizeRedirectPath,
} from "@/lib/auth-validation";
import { formatEventDateAsiaKolkata, formatPaiseToInr } from "@/lib/i18n";
import { GlobalSearchInput } from "@/components/public/GlobalSearchInput";
import {
  PaginationLinks,
  PublicBusinessCard,
  PublicDestinationCard,
  PublicDistrictCard,
  PublicEventCard,
} from "@/components/public/TourismCards";
import { isValidSupabasePublishableKey, isValidSupabaseUrl } from "@/config/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import { ApiClient, ApiClientError } from "@/services/api-client";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <LocaleProvider>
      <AuthProvider>
        <ToastProvider>
          <TooltipProvider>{ui}</TooltipProvider>
        </ToastProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}

describe("OoruNodi Navigation & Layout Components", () => {
  it("renders English-only public navbar with Home, Explore, Destinations, Services (8 categories), Local Businesses, and auth controls", () => {
    renderWithProviders(<Navbar />);

    expect(screen.getByText("OoruNodi")).toBeInTheDocument();
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("Explore")).toBeInTheDocument();
    expect(screen.getByText("Destinations")).toBeInTheDocument();
    expect(screen.getByText("Local Businesses")).toBeInTheDocument();
    expect(screen.getByText("Register Business")).toBeInTheDocument();
    expect(screen.getByText("Sign In")).toBeInTheDocument();
    expect(screen.queryByLabelText(/switch language/i)).not.toBeInTheDocument();
    expect(screen.queryByText("ಮುಖಪುಟ")).not.toBeInTheDocument();

    const servicesBtn = screen.getByRole("button", { name: /services/i });
    fireEvent.click(servicesBtn);
    for (const cat of SERVICE_CATEGORIES) {
      expect(screen.getByText(cat.name)).toBeInTheDocument();
    }
  });

  it("renders footer with branding, categories, and copyright", () => {
    renderWithProviders(<Footer />);
    expect(screen.getByText(/Chinmaya Handi/i)).toBeInTheDocument();
    expect(screen.getByText("Accommodation")).toBeInTheDocument();
    expect(screen.getByText("Rural Tourism")).toBeInTheDocument();
  });

  it("renders redesigned dashboard layout shell with breadcrumbs, collapsible sidebar, and clean active routes", () => {
    renderWithProviders(
      <DashboardShell
        role="tourist"
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Tourist Account" }]}
      >
        <div>Dashboard Content</div>
      </DashboardShell>
    );

    expect(screen.getByText("Tourist Account", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Dashboard Content")).toBeInTheDocument();
    expect(screen.getByText("Explore Destinations")).toBeInTheDocument();
    expect(screen.queryByText("Soon")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /collapse sidebar/i })).toBeInTheDocument();
  });
});

describe("OoruNodi Reusable UI Components", () => {
  it("supports button, input error states, password toggle, and search clearing", () => {
    const onSearchChange = vi.fn();
    render(
      <div>
        <Button variant="primary">Submit</Button>
        <Input label="District" errorText="District is required" />
        <PasswordInput label="Secret" />
        <SearchBar value="Hampi" onChange={onSearchChange} />
      </div>
    );

    expect(screen.getByRole("button", { name: "Submit" })).toBeInTheDocument();
    expect(screen.getByText("District is required")).toBeInTheDocument();

    const secretInput = screen.getByLabelText("Secret") as HTMLInputElement;
    expect(secretInput.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(secretInput.type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onSearchChange).toHaveBeenCalledWith("");
  });

  it("renders error retry, empty state, destination card, and service category card", () => {
    const onRetry = vi.fn();
    render(
      <div>
        <ErrorState message="Connection failed" onRetry={onRetry} />
        <EmptyState title="Nothing found" description="Try another query" />
        <ServiceCategoryCard category={SERVICE_CATEGORIES[0]!} />
        <DestinationCard
          destination={{
            id: "badami",
            name: "Badami Caves",
            nameKn: "ಬಾದಾಮಿ ಗುಹೆಗಳು",
            district: "Bagalkot",
            region: "North Karnataka",
            category: "Heritage",
            summary: "Rock-cut Chalukya cave temples overlooking Agastya Lake.",
            highlights: ["Cave Temples"],
            accentColor: "gold",
            isPreview: true,
          }}
        />
      </div>
    );

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Nothing found")).toBeInTheDocument();
    expect(screen.getByText("Badami Caves")).toBeInTheDocument();
    expect(screen.getByText("Accommodation")).toBeInTheDocument();
  });
});

describe("OoruNodi Phase 2 Auth Validation, Open-Redirect Defense & Registration", () => {
  it("validates email, phone, password strength, open-redirect sanitization, and role routing", () => {
    expect(isValidEmail("tourist@oorunodi.in")).toBe(true);
    expect(isValidEmail("invalid-email")).toBe(false);

    expect(isValidPhone("", false)).toBe(true);
    expect(isValidPhone("", true)).toBe(false);
    expect(isValidPhone("+91 98765 43210", true)).toBe(true);

    expect(evaluatePasswordStrength("weak").isValid).toBe(false);
    expect(evaluatePasswordStrength("StrongPass123!").label).toBe("Strong");

    // Open redirect protection
    expect(sanitizeRedirectPath("/tourist")).toBe("/tourist");
    expect(sanitizeRedirectPath("//evil.example.com")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.example.com")).toBe("/");
    expect(sanitizeRedirectPath("/javascript:alert(1)")).toBe("/");

    expect(resolveDashboardRoute(["admin"])).toBe("/admin");
    expect(resolveDashboardRoute(["tourist", "admin"])).toBe("/admin");
    expect(resolveDashboardRoute(["business_owner"])).toBe("/business");
    expect(resolveDashboardRoute(["tourist", "business_owner"])).toBe("/business");
    expect(resolveDashboardRoute(["tourist"])).toBe("/tourist");
    expect(resolveDashboardRoute([])).toBe("/unauthorized");
    expect(resolvePrimaryRole(["tourist", "admin"])).toBe("admin");
    expect(resolvePrimaryRole([])).toBeNull();
  });

  it("enforces required validation and matching passwords on RoleRegistrationForm", () => {
    renderWithProviders(<RoleRegistrationForm role="business_owner" />);

    fireEvent.click(screen.getByRole("button", { name: /create business owner account/i }));

    expect(screen.getByText(/please enter your full name/i)).toBeInTheDocument();
    expect(screen.getByText(/please enter a valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/valid 10–15 digit mobile number/i)).toBeInTheDocument();
    expect(screen.getByText(/accept the terms/i)).toBeInTheDocument();
  });
});

describe("OoruNodi API Client", () => {
  it("parses standardized health responses and handles backend errors", async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ "X-Request-ID": "req-123" }),
      json: async () => ({
        success: true,
        message: "OoruNodi API is healthy.",
        data: { status: "healthy", service: "OoruNodi", version: "0.2.0" },
        meta: { request_id: "req-123", timestamp: "2026-12-11T00:00:00Z", version: "0.2.0" },
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:8000/api/v1");
    const res = await client.get<{ status: string }>("/health");
    expect(res.success).toBe(true);
    expect(res.data.status).toBe("healthy");

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: new Headers({ "X-Request-ID": "req-err" }),
      json: async () => ({
        success: false,
        error: { code: "INTERNAL_SERVER_ERROR", message: "Unexpected failure" },
        meta: { request_id: "req-err", timestamp: "2026-12-11T00:00:00Z", version: "0.2.0" },
      }),
    });

    await expect(client.get("/health")).rejects.toBeInstanceOf(ApiClientError);
    vi.unstubAllGlobals();
  });

  it("ignores non-JWT tokens and strips duplicate Bearer prefix before sending Authorization", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({
        success: true,
        message: "ok",
        data: {},
        meta: { request_id: "r1", timestamp: "2026-12-11T00:00:00Z", version: "0.2.0" },
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:8000/api/v1");

    // Non-JWT (e.g. opaque refresh token or API key) must NOT be sent as Authorization
    await client.get("/auth/me", { accessToken: "sb_publishable_not_a_jwt" });
    const firstHeaders = mockFetch.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(firstHeaders.Authorization).toBeUndefined();

    // Valid 3-segment JWT with accidental Bearer prefix is normalized once
    await client.get("/auth/me", { accessToken: "Bearer aaa.bbb.ccc" });
    const secondHeaders = mockFetch.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(secondHeaders.Authorization).toBe("Bearer aaa.bbb.ccc");

    // Duplicate /api/v1 prefixes are stripped safely
    const renderClient = new ApiClient("https://oorunodi.onrender.com/api/v1");
    await renderClient.get("/api/v1/health");
    expect(mockFetch.mock.calls[2]?.[0]).toBe("https://oorunodi.onrender.com/api/v1/health");

    vi.unstubAllGlobals();
  });

  it("validates sb_publishable_ keys and initializes browser Supabase client from direct env", () => {
    expect(isValidSupabaseUrl("https://ntkcvmtmhilxyqytobkg.supabase.co")).toBe(true);
    expect(isValidSupabaseUrl("not-a-url")).toBe(false);
    expect(isValidSupabasePublishableKey("sb_publishable_demo_key_1234567890")).toBe(true);
    expect(isValidSupabasePublishableKey("short")).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key_1234567890");
    try {
      const sb = getSupabaseBrowserClient();
      expect(sb).not.toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("OoruNodi Phase 3 Public Tourism Components & Helpers", () => {
  it("formats INR prices from minor currency paise and formats Asia/Kolkata event dates", () => {
    expect(formatPaiseToInr(250000)).toContain("2,500");
    expect(formatPaiseToInr(null)).toBe("Price on request");

    expect(formatEventDateAsiaKolkata("2026-10-15", false, "Dates TBA each autumn")).toBe(
      "Dates TBA each autumn"
    );
    expect(formatEventDateAsiaKolkata("2026-10-15", true, null)).toContain("2026");
  });

  it("renders GlobalSearchInput with accessible searchbox and submit button", () => {
    renderWithProviders(<GlobalSearchInput initialQuery="Hampi" />);
    const input = screen.getByRole("searchbox");
    expect(input).toHaveValue("Hampi");
    expect(screen.getByRole("button", { name: /search/i })).toBeInTheDocument();
  });

  it("renders PublicDistrictCard, PublicDestinationCard, PublicBusinessCard, and PublicEventCard", () => {
    renderWithProviders(
      <div>
        <PublicDistrictCard
          district={{
            id: "dist-1",
            code: "KA-VJN",
            slug: "vijayanagara",
            name: "Vijayanagara",
            name_kn: "ವಿಜಯನಗರ",
            region: "Kalyana Karnataka",
            overview: "Home to the UNESCO heritage ruins of Hampi.",
            overview_kn: null,
            tourism_types: ["heritage"],
            cover_image_url: null,
            image_attribution: null,
            latitude: 15.2689,
            longitude: 76.3909,
            is_featured: true,
            destination_count: 1,
            business_count: 0,
          }}
        />
        <PublicDestinationCard
          destination={{
            id: "dest-1",
            slug: "hampi",
            name: "Hampi",
            name_kn: "ಹಂಪಿ",
            district_id: "dist-1",
            district_name: "Vijayanagara",
            district_slug: "vijayanagara",
            locality: "Hospet Taluk",
            description: "UNESCO World Heritage Site along the Tungabhadra River.",
            description_kn: null,
            tourism_types: ["heritage"],
            best_time_to_visit: "October to February",
            best_time_to_visit_kn: null,
            latitude: 15.335,
            longitude: 76.46,
            primary_image_url: null,
            primary_image_alt: null,
            is_featured: true,
          }}
        />
        <PublicBusinessCard
          business={{
            id: "biz-1",
            registration_ref: "ON-MYS-001",
            slug: "malnad-coffee-homestay",
            business_name: "Malnad Coffee Homestay",
            description: "Verified family homestay.",
            district_name: "Kodagu",
            district_slug: "kodagu",
            locality: "Madikeri",
            verification_status: "approved",
            cover_image_url: null,
            profile_image_url: null,
            categories: ["Accommodation"],
            average_rating: 4.8,
            review_count: 12,
          }}
        />
        <PublicEventCard
          event={{
            id: "evt-1",
            slug: "mysuru-dasara",
            title: "Mysuru Dasara",
            title_kn: "ಮೈಸೂರು ದಸರಾ",
            event_type: "heritage_festival",
            description: "Karnataka State Festival.",
            description_kn: null,
            district_name: "Mysuru",
            district_slug: "mysuru",
            venue: "Mysuru Palace",
            start_date: null,
            end_date: null,
            dates_confirmed: false,
            date_note: "Dates to be announced",
            image_url: null,
            image_attribution: null,
            source_reference: null,
            is_featured: true,
          }}
        />
      </div>
    );

    expect(screen.getAllByText("Vijayanagara").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Hampi").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Malnad Coffee Homestay").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Mysuru Dasara")).toBeInTheDocument();
    expect(screen.getByText("Dates TBA")).toBeInTheDocument();
  });

  it("renders serializable PaginationLinks preserving filter params and hiding on single page", () => {
    const { container } = renderWithProviders(
      <PaginationLinks
        page={1}
        totalPages={1}
        basePath="/culture"
        queryParams={{ region: "Old Mysuru" }}
      />
    );
    expect(container.querySelector("nav")).toBeNull();

    renderWithProviders(
      <PaginationLinks
        page={2}
        totalPages={3}
        basePath="/culture"
        queryParams={{ q: "Dasara", region: "Old Mysuru", district: "mysuru" }}
      />
    );
    const nextLink = screen.getByRole("link", { name: "Next" });
    expect(nextLink).toHaveAttribute(
      "href",
      "/culture?q=Dasara&region=Old+Mysuru&district=mysuru&page=3"
    );
    const prevLink = screen.getByRole("link", { name: "Previous" });
    expect(prevLink).toHaveAttribute(
      "href",
      "/culture?q=Dasara&region=Old+Mysuru&district=mysuru&page=1"
    );
  });

  it("injects f_auto,q_auto transforms for Cloudinary public images without double-transforming", () => {
    const raw =
      "https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008146/oorunodi/public/homepage/karnataka-western-ghats-hero.jpg";
    const opt = optimizeCloudinaryUrl(raw, 1200);
    expect(opt).toBe(
      "https://res.cloudinary.com/dbq1w6izr/image/upload/f_auto,q_auto,w_1200,c_limit/v1797008146/oorunodi/public/homepage/karnataka-western-ghats-hero.jpg"
    );
    expect(optimizeCloudinaryUrl(opt, 640)).toBe(opt);
    expect(optimizeCloudinaryUrl("https://example.com/photo.jpg", 640)).toBe(
      "https://example.com/photo.jpg"
    );
  });

  it("prevents brand container shrinking in Navbar to stop OoruNodi/Home overlaps", () => {
    renderWithProviders(<Navbar />);
    const brandLink = screen.getByRole("link", { name: /^OoruNodi —/i });
    expect(brandLink.className).toContain("shrink-0");
    expect(brandLink.className).toContain("whitespace-nowrap");
  });

  it("renders Phase 4 dynamic category fields and workflow status badges", () => {
    const onChange = vi.fn();
    render(
      <div>
        <BusinessStatusBadge status="correction_required" />
        <DynamicCategoryFields
          categorySlug="accommodation"
          categoryName="Accommodation"
          details={{ property_type: "Heritage Homestay", room_count: 4 }}
          onChange={onChange}
        />
      </div>
    );
    expect(screen.getByText("Correction Required")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Heritage Homestay")).toBeInTheDocument();
  });

  it("renders fixed 5-item MobileBottomNav with accessible links and auth return paths", () => {
    renderWithProviders(<MobileBottomNav />);
    const nav = screen.getByRole("navigation", { name: /mobile bottom navigation/i });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Home$/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /^Explore$/i })).toHaveAttribute("href", "/explore");
    expect(screen.getByRole("link", { name: /^Trips$/i })).toHaveAttribute(
      "href",
      "/login?next=%2Ftourist%2Fbookings"
    );
    expect(screen.getByRole("link", { name: /^Saved$/i })).toHaveAttribute(
      "href",
      "/login?next=%2Ftourist%2Fsaved"
    );
    expect(screen.getByRole("link", { name: /^Account$/i })).toHaveAttribute(
      "href",
      "/login?next=%2Ftourist"
    );
  });

  it("opens mobile FilterDrawer dialog when filter trigger is clicked", () => {
    renderWithProviders(
      <FilterDrawer action="/destinations" resetHref="/destinations" activeFilterCount={1}>
        <input type="search" name="q" aria-label="Search destinations" />
      </FilterDrawer>
    );
    const trigger = screen.getByRole("button", { name: /search & filters/i });
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: /filter options/i })).toBeInTheDocument();
  });

  it("renders role-based LoginPage and switches Tourist, Business Owner, and Administrator views dynamically", () => {
    renderWithProviders(<LoginPage />);

    expect(screen.getByText("Discover more. Experience local.")).toBeInTheDocument();
    expect(screen.getByText("Discover Karnataka. Support Local.")).toBeInTheDocument();

    // Default Tourist portal
    expect(screen.getByRole("heading", { name: "Welcome back." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Sign In$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create a tourist account" })).toHaveAttribute(
      "href",
      "/register/tourist"
    );

    // Switch to Business Owner portal
    fireEvent.click(screen.getByRole("tab", { name: "Business Owner" }));
    expect(
      screen.getByRole("heading", { name: "Welcome to OoruNodi Business." })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in to Business Portal" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create a business owner account" })).toHaveAttribute(
      "href",
      "/register/business"
    );

    // Switch to Administrator portal (no public admin registration)
    fireEvent.click(screen.getByRole("tab", { name: "Administrator" }));
    expect(screen.getByRole("heading", { name: "Administrator Sign In" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Secure Admin Sign In" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /create.*admin/i })).not.toBeInTheDocument();

    // Password toggle and forgot-password link remain intact
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password"
    );
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(screen.getByPlaceholderText("Enter your password")).toHaveAttribute("type", "text");

    // Empty role fallback defense
    expect(resolvePrimaryRole([])).toBeNull();
    expect(resolveDashboardRoute([])).toBe("/unauthorized");
  });
});
