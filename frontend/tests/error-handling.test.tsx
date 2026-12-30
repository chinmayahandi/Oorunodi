import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorState } from "@/components/common/ErrorState";
import { GlobalErrorBoundary } from "@/components/common/GlobalErrorBoundary";
import { OfflineBanner } from "@/components/common/OfflineBanner";
import { PaymentStatusMessage } from "@/components/common/PaymentStatusMessage";
import { classifyAppError, STANDARD_ERROR_MESSAGES } from "@/lib/error-handler";
import { ApiClientError } from "@/services/api-client";
import {
  clearTouristNotificationsCache,
  fetchTouristNotifications,
} from "@/services/dashboard.service";
import * as healthService from "@/services/health.service";

function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("Simulated render crash");
  }
  return <div>Recovered safely</div>;
}

describe("Centralized Frontend Error Handling & Resilience", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearTouristNotificationsCache();
    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: true,
    });
  });

  it("classifies offline, timeout, 503 server error, auth, payment, upload, and booking availability cleanly", () => {
    // 1. Offline vs Server 503 distinction
    const server503 = new ApiClientError({
      message: "OoruNodi is temporarily unavailable. Please try again shortly.",
      status: 503,
      code: "DATABASE_UNAVAILABLE",
    });
    const classified503 = classifyAppError(server503);
    expect(classified503.category).toBe("database_unavailable");
    expect(classified503.message).toBe(STANDARD_ERROR_MESSAGES.serverUnavailable);
    expect(classified503.isConnectionError).toBe(false);

    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });
    const offlineErr = new ApiClientError({
      message: "Failed to fetch",
      code: "NETWORK_ERROR",
      isNetworkError: true,
    });
    const classifiedOffline = classifyAppError(offlineErr);
    expect(classifiedOffline.category).toBe("offline");
    expect(classifiedOffline.message).toBe(STANDARD_ERROR_MESSAGES.offline);

    // Reset online
    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });

    // 2. Timeout
    expect(
      classifyAppError(new ApiClientError({ message: "timeout", isTimeout: true })).message
    ).toBe(STANDARD_ERROR_MESSAGES.timeout);

    // 3. Invalid credentials & Unconfirmed email & Expired session & Forbidden
    expect(classifyAppError(new Error("Invalid login credentials"), "auth").message).toBe(
      STANDARD_ERROR_MESSAGES.invalidCredentials
    );
    const unverified = classifyAppError(new Error("Email not confirmed"), "auth");
    expect(unverified.needsVerification).toBe(true);
    expect(unverified.message).toBe(STANDARD_ERROR_MESSAGES.emailNotVerified);
    expect(
      classifyAppError(new ApiClientError({ message: "Expired", status: 401, code: "TOKEN_EXPIRED" })).message
    ).toBe(STANDARD_ERROR_MESSAGES.sessionExpired);
    expect(
      classifyAppError(new ApiClientError({ message: "Forbidden", status: 403, code: "FORBIDDEN" })).message
    ).toBe(STANDARD_ERROR_MESSAGES.permissionDenied);

    // 4. Payment pending vs Payment failed
    expect(
      classifyAppError(
        new ApiClientError({
          message: "Order already completed",
          status: 409,
          code: "PAYMENT_PENDING_VERIFICATION",
        }),
        "payment"
      ).message
    ).toBe(STANDARD_ERROR_MESSAGES.paymentPending);
    expect(
      classifyAppError(new ApiClientError({ message: "HTTP 500", status: 500 }), "payment").message
    ).toBe(STANDARD_ERROR_MESSAGES.paymentFailed);

    // 5. Upload & Booking availability
    expect(
      classifyAppError(new ApiClientError({ message: "HTTP 500", status: 500 }), "upload").message
    ).toBe(STANDARD_ERROR_MESSAGES.uploadFailed);
    expect(
      classifyAppError(
        new ApiClientError({ message: "Blocked", status: 409, code: "DATE_BLOCKED" }),
        "booking"
      ).message
    ).toBe("Blocked");
  });

  it("displays OfflineBanner when disconnected and clears after connectivity recovers", async () => {
    const healthSpy = vi.spyOn(healthService, "fetchBackendHealth").mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        status: "healthy",
        service: "OoruNodi",
        version: "0.2.0",
        environment: "development",
        uptime_seconds: 10,
        checked_at: "",
        integrations_configured: { supabase: true, cloudinary: true, razorpay: false },
      },
      meta: { timestamp: "", request_id: "h1", version: "0.2.0" },
    });

    render(<OfflineBanner />);
    expect(screen.queryByText(STANDARD_ERROR_MESSAGES.offline)).not.toBeInTheDocument();

    act(() => {
      Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });
      window.dispatchEvent(new Event("offline"));
    });

    expect(screen.getByText(STANDARD_ERROR_MESSAGES.offline)).toBeInTheDocument();

    act(() => {
      Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => {
      expect(healthSpy).toHaveBeenCalled();
      expect(screen.queryByText(STANDARD_ERROR_MESSAGES.offline)).not.toBeInTheDocument();
    });
  });

  it("renders PaymentStatusMessage cleanly for pending verification and failed states", () => {
    const onCheck = vi.fn();
    const { rerender } = render(
      <PaymentStatusMessage state="pending_verification" onCheckStatus={onCheck} />
    );
    expect(screen.getByText(STANDARD_ERROR_MESSAGES.paymentPending)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Check Payment Status/i }));
    expect(onCheck).toHaveBeenCalledTimes(1);

    const onRetry = vi.fn();
    rerender(<PaymentStatusMessage state="failed" onRetryPayment={onRetry} />);
    expect(screen.getByText(STANDARD_ERROR_MESSAGES.paymentFailed)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders GlobalErrorBoundary fallback and ErrorState retry action", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { unmount } = render(
      <GlobalErrorBoundary>
        <Bomb shouldThrow />
      </GlobalErrorBoundary>
    );
    expect(screen.getByText(STANDARD_ERROR_MESSAGES.unexpected)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Return Home/i })).toBeInTheDocument();
    unmount();
    consoleSpy.mockRestore();

    const onRetry = vi.fn();
    render(
      <ErrorState
        error={new ApiClientError({ message: "timeout", isTimeout: true })}
        onRetry={onRetry}
      />
    );
    expect(screen.getByText(STANDARD_ERROR_MESSAGES.timeout)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent tourist notification requests for the same token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: [],
          meta: { timestamp: "", request_id: "n1", version: "0.2.0" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const jwt = "aaa.bbb.ccc";
    const [a, b] = await Promise.all([
      fetchTouristNotifications(jwt),
      fetchTouristNotifications(jwt),
    ]);
    expect(a.data).toEqual([]);
    expect(b.data).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
