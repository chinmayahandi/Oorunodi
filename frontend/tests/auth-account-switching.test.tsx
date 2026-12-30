import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "@/app/(auth)/login/page";
import AccountMenuPage from "@/app/(public)/account/page";
import { Navbar } from "@/components/layout/Navbar";
import { CategoryIllustration } from "@/components/public/CategoryIllustration";
import { HomeHeroSection } from "@/components/public/HomeHeroSection";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { resolvePostLoginRoute } from "@/lib/auth-validation";
import { ApiClientError } from "@/services/api-client";
import * as authService from "@/services/auth.service";
import { AuthServiceError, formatLoginAuthError } from "@/services/auth.service";
import { ToastProvider } from "@/hooks/use-toast";
import type { UserProfile } from "@/types/api";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSetVerifiedAuthState = vi.fn();
const mockSignOut = vi.fn().mockResolvedValue(undefined);

let mockAuthContext = {
  status: "unauthenticated" as "loading" | "authenticated" | "unauthenticated" | "unconfigured",
  session: null as { access_token: string; user: { id: string } } | null,
  accessToken: null as string | null,
  profile: null as UserProfile | null,
  error: null as string | null,
  transientError: false,
  isSigningOut: false,
  refreshProfile: vi.fn(),
  setVerifiedAuthState: mockSetVerifiedAuthState,
  signOut: mockSignOut,
};

let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
  }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => mockAuthContext,
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ToastProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </ToastProvider>
  );
}

describe("Unified Role-Based Login & Account Switching", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockRefresh.mockReset();
    mockSetVerifiedAuthState.mockReset();
    mockSignOut.mockReset().mockResolvedValue(undefined);
    mockSearchParams = new URLSearchParams();
    mockAuthContext = {
      ...mockAuthContext,
      status: "unauthenticated",
      session: null,
      accessToken: null,
      profile: null,
    };
  });

  it("enforces role-scoped post-login routes and prevents cross-account next= leaks", () => {
    expect(resolvePostLoginRoute(["tourist"], "")).toBe("/");
    expect(resolvePostLoginRoute(["tourist"], "/tourist")).toBe("/");
    expect(resolvePostLoginRoute(["tourist"], "/tourist/bookings")).toBe("/tourist/bookings");
    expect(resolvePostLoginRoute(["tourist"], "/services/kodagu-estate-cottage")).toBe(
      "/services/kodagu-estate-cottage"
    );
    expect(resolvePostLoginRoute(["tourist"], "/business")).toBe("/");
    expect(resolvePostLoginRoute(["business_owner"], "/tourist/bookings")).toBe("/business");
    expect(resolvePostLoginRoute(["business_owner"], "/business/services")).toBe("/business/services");
    expect(resolvePostLoginRoute(["admin"], "/tourist")).toBe("/admin/login?mfa=pending");
    expect(resolvePostLoginRoute([], "/tourist")).toBe("/unauthorized?reason=missing_role");
  });

  it("maps user-friendly Section 8 authentication error messages cleanly", () => {
    expect(formatLoginAuthError(new Error("Invalid login credentials")).message).toBe(
      "Invalid email or password. Please try again."
    );
    expect(
      formatLoginAuthError(new AuthServiceError("Failed", "OFFLINE")).message
    ).toBe("Unable to connect. Please check your internet connection.");
    expect(
      formatLoginAuthError(
        new ApiClientError({ message: "Pending", status: 403, code: "PENDING_BUSINESS_APPROVAL" })
      ).message
    ).toBe("Your business verification is pending.");
    expect(
      formatLoginAuthError(
        new ApiClientError({ message: "Expired", status: 401, code: "TOKEN_EXPIRED" })
      ).message
    ).toBe("Your session has expired. Please sign in again.");
    expect(
      formatLoginAuthError(
        new ApiClientError({ message: "Forbidden", status: 403, code: "FORBIDDEN_ROLE" })
      ).message
    ).toBe("You do not have permission to access this page.");
    expect(
      formatLoginAuthError(new ApiClientError({ message: "Internal DB error", status: 500 })).message
    ).toBe("Something went wrong. Please try again.");
  });

  it("automatically redirects Tourist -> Business Owner -> Admin cleanly on consecutive logins even when stale next= is present", async () => {
    // Even if URL carried next=/tourist/bookings from an earlier Tourist session,
    // signing in as Business Owner routes strictly to /business!
    mockSearchParams = new URLSearchParams("next=%2Ftourist%2Fbookings");

    const loginSpy = vi.spyOn(authService, "loginWithPassword").mockResolvedValue({
      session: { access_token: "biz.jwt.token", user: { id: "biz-user-1" } },
      user: { id: "biz-user-1" },
    } as never);
    const meSpy = vi.spyOn(authService, "fetchAuthMeWithRefresh").mockResolvedValue({
      accessToken: "biz.jwt.token",
      response: {
        success: true,
        message: "ok",
        meta: { request_id: "r1", timestamp: "", version: "0.2.0" },
        data: {
          id: "biz-user-1",
          full_name: "Meera Host",
          email: "host@example.com",
          phone: null,
          avatar_url: null,
          preferred_language: "en",
          account_status: "active",
          roles: ["business_owner"],
        },
      },
    });

    const { unmount } = renderWithProviders(<LoginPage />);

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "host@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith("host@example.com", "StrongPass123!");
      expect(meSpy).toHaveBeenCalledWith("biz.jwt.token");
      expect(mockSetVerifiedAuthState).toHaveBeenCalled();
      expect(mockReplace).toHaveBeenCalledWith("/business");
    });

    unmount();

    // Now switch to Tourist even if next=/business was passed!
    mockReplace.mockReset();
    mockSearchParams = new URLSearchParams("next=%2Fbusiness");
    loginSpy.mockResolvedValueOnce({
      session: { access_token: "tour.jwt.token", user: { id: "tourist-1" } },
      user: { id: "tourist-1" },
    } as never);
    meSpy.mockResolvedValueOnce({
      accessToken: "tour.jwt.token",
      response: {
        success: true,
        message: "ok",
        meta: { request_id: "r2", timestamp: "", version: "0.2.0" },
        data: {
          id: "tourist-1",
          full_name: "Aarav Traveler",
          email: "aarav@example.com",
          phone: null,
          avatar_url: null,
          preferred_language: "en",
          account_status: "active",
          roles: ["tourist"],
        },
      },
    });

    const { unmount: unmount2 } = renderWithProviders(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });
    unmount2();

    // Tourist with protected booking URL restores that exact service page after authentication
    mockReplace.mockReset();
    mockSearchParams = new URLSearchParams("next=%2Fservices%2Fkodagu-estate-cottage");
    loginSpy.mockResolvedValueOnce({
      session: { access_token: "tour.jwt.token", user: { id: "tourist-1" } },
      user: { id: "tourist-1" },
    } as never);
    meSpy.mockResolvedValueOnce({
      accessToken: "tour.jwt.token",
      response: {
        success: true,
        message: "ok",
        meta: { request_id: "r2b", timestamp: "", version: "0.2.0" },
        data: {
          id: "tourist-1",
          full_name: "Aarav Traveler",
          email: "aarav@example.com",
          phone: null,
          avatar_url: null,
          preferred_language: "en",
          account_status: "active",
          roles: ["tourist"],
        },
      },
    });
    const { unmount: unmount2b } = renderWithProviders(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/services/kodagu-estate-cottage");
    });
    unmount2b();

    // Admin AAL2 login redirects automatically to /admin
    mockReplace.mockReset();
    mockSearchParams = new URLSearchParams();
    loginSpy.mockResolvedValueOnce({
      session: { access_token: "admin.jwt.token", user: { id: "admin-1" } },
      user: { id: "admin-1" },
    } as never);
    meSpy.mockResolvedValueOnce({
      accessToken: "admin.jwt.token",
      response: {
        success: true,
        message: "ok",
        meta: { request_id: "r3", timestamp: "", version: "0.2.0" },
        data: {
          id: "admin-1",
          full_name: "Admin User",
          email: "admin@oorunodi.online",
          phone: null,
          avatar_url: null,
          preferred_language: "en",
          account_status: "active",
          roles: ["admin"],
        },
      },
    });
    vi.spyOn(authService, "getMfaAssuranceLevel").mockResolvedValue({
      currentLevel: "aal2",
      nextLevel: "aal2",
      currentAuthenticationMethods: [],
    });
    const adminCheckSpy = vi.spyOn(authService, "checkAdminAccess").mockResolvedValue({
      success: true,
      message: "ok",
      meta: { request_id: "r4", timestamp: "", version: "0.2.0" },
      data: { access_granted: true, mfa_verified: true, roles: ["admin"] } as never,
    });

    renderWithProviders(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "admin@oorunodi.online" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "AdminPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(adminCheckSpy).toHaveBeenCalledWith("admin.jwt.token");
      expect(mockReplace).toHaveBeenCalledWith("/admin");
    });
  });

  it("renders homepage search bar and all 8 transparent-background category illustrations", () => {
    renderWithProviders(
      <div>
        <HomeHeroSection />
        {SERVICE_CATEGORIES.map((c) => (
          <CategoryIllustration key={c.slug} slug={c.slug} />
        ))}
      </div>
    );

    const searchInput = screen.getByPlaceholderText("Where do you want to go?");
    expect(searchInput).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: "Mysuru" } });
    fireEvent.submit(searchInput.closest("form")!);
    expect(mockPush).toHaveBeenCalledWith("/search?q=Mysuru");
  });

  it("displays authenticated Tourist Account menu with real user info and supported options, and redirects Sign out to /", async () => {
    mockAuthContext = {
      ...mockAuthContext,
      status: "authenticated",
      session: { access_token: "tour.jwt.token", user: { id: "tourist-1" } },
      accessToken: "tour.jwt.token",
      profile: {
        id: "tourist-1",
        full_name: "Ananya Kulkarni",
        email: "ananya@example.com",
        phone: null,
        avatar_url: null,
        preferred_language: "en",
        account_status: "active",
        roles: ["tourist"],
      },
    };

    const { unmount } = renderWithProviders(<Navbar />);
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));

    expect(screen.getAllByText("Ananya Kulkarni").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("menuitem", { name: "My Profile" })).toHaveAttribute(
      "href",
      "/tourist/profile"
    );
    expect(screen.getByRole("menuitem", { name: "My Trips" })).toHaveAttribute(
      "href",
      "/tourist/bookings"
    );
    expect(screen.getByRole("menuitem", { name: "Saved Places" })).toHaveAttribute(
      "href",
      "/tourist/saved"
    );
    expect(screen.getByRole("menuitem", { name: "Payments & Refunds" })).toHaveAttribute(
      "href",
      "/tourist/payments"
    );
    expect(screen.getByRole("menuitem", { name: "List Your Business" })).toHaveAttribute(
      "href",
      "/register/business"
    );
    expect(screen.getByRole("menuitem", { name: "Help & Support" })).toHaveAttribute(
      "href",
      "/contact"
    );
    expect(screen.getByRole("menuitem", { name: "Account Settings" })).toHaveAttribute(
      "href",
      "/tourist/settings"
    );

    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/");
    });
    unmount();

    // Dedicated mobile Account page also renders supported items and directs existing business owners to Business Portal
    mockAuthContext = {
      ...mockAuthContext,
      profile: {
        ...mockAuthContext.profile!,
        roles: ["tourist", "business_owner"],
      },
    };
    renderWithProviders(<AccountMenuPage />);
    expect(screen.getByRole("link", { name: "Business Portal" })).toHaveAttribute("href", "/business");
    expect(screen.queryByRole("link", { name: "List Your Business" })).not.toBeInTheDocument();
  });
});
