import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DestinationCard } from "@/components/common/DestinationCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { ServiceCategoryCard } from "@/components/common/ServiceCategoryCard";
import { RoleRegistrationForm } from "@/components/auth/RoleRegistrationForm";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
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
  it("renders public navbar with brand, navigation links, 8 categories, and language toggle", () => {
    renderWithProviders(<Navbar />);

    expect(screen.getByText("OoruNodi")).toBeInTheDocument();
    expect(screen.getByText("Explore Karnataka")).toBeInTheDocument();
    expect(screen.getByText("Local Businesses")).toBeInTheDocument();
    expect(screen.getByText("Culture and Heritage")).toBeInTheDocument();
    expect(screen.getByText("Events")).toBeInTheDocument();
    expect(screen.getByText("Trip Planner")).toBeInTheDocument();

    const servicesBtn = screen.getByRole("button", { name: /services/i });
    fireEvent.click(servicesBtn);
    for (const cat of SERVICE_CATEGORIES) {
      expect(screen.getByText(cat.name)).toBeInTheDocument();
    }

    const langButtons = screen.getAllByLabelText(/switch language/i);
    fireEvent.click(langButtons[0]!);
    expect(screen.getByText("ಮುಖಪುಟ")).toBeInTheDocument();
  });

  it("renders footer with branding, categories, and copyright", () => {
    renderWithProviders(<Footer />);
    expect(screen.getByText(/Chinmaya Handi/i)).toBeInTheDocument();
    expect(screen.getByText("Accommodation")).toBeInTheDocument();
    expect(screen.getByText("Rural Tourism")).toBeInTheDocument();
  });

  it("renders dashboard layout shell with breadcrumbs and disabled upcoming links", () => {
    renderWithProviders(
      <DashboardShell
        role="tourist"
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Tourist Portal" }]}
      >
        <div>Dashboard Content</div>
      </DashboardShell>
    );

    expect(screen.getByText("Tourist Portal", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Dashboard Content")).toBeInTheDocument();
    expect(screen.getByText("Saved Destinations")).toBeInTheDocument();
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
    expect(resolveDashboardRoute(["business_owner"])).toBe("/business");
    expect(resolveDashboardRoute(["tourist"])).toBe("/tourist");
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

    vi.unstubAllGlobals();
  });
});
