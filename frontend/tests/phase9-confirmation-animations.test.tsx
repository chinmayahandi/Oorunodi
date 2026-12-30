import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BookingConfirmationExperience } from "@/components/booking/BookingConfirmationExperience";
import type { BookingDetailOut } from "@/types/api";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; unoptimized?: boolean }) => {
    const rest = { ...props };
    delete rest.fill;
    delete rest.unoptimized;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...rest} alt={rest.alt ?? ""} />;
  },
}));

const MOCK_BOOKING: BookingDetailOut = {
  id: "bk-9001",
  booking_ref: "ON-BK-2026-009001",
  tourist_user_id: "tourist-1",
  tourist_name: "Aarav Rao",
  tourist_email: "aarav@example.com",
  tourist_phone: "9888777666",
  business_id: "biz-1",
  business_name: "Kodagu Mist Homestay",
  service_id: "svc-1",
  service_title: "Kodagu Estate Cottage",
  service_slug: "kodagu-estate-cottage",
  service_image_url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
  destination_label: "Madikeri, Kodagu",
  category_slug: "accommodation",
  confirmation_email_sent: true,
  status: "confirmed",
  currency: "INR",
  quantity: 1,
  guest_count: 2,
  service_start_date: "2026-12-20",
  service_end_date: "2026-12-22",
  service_time_slot: "12:00 PM Check-In",
  category_payload: {},
  subtotal_paise: 600000,
  discount_paise: 0,
  tax_paise: 30000,
  gateway_fee_paise: 0,
  total_paise: 630000,
  platform_commission_bps: 1000,
  platform_commission_paise: 63000,
  business_earnings_paise: 567000,
  commission_source: "default_platform",
  payment_status_snapshot: "captured",
  refund_status_snapshot: "none",
  settlement_status_snapshot: "pending",
  cancellation_policy_snapshot: {},
  is_test_mode: true,
  created_at: "2026-12-15T10:00:00Z",
  updated_at: "2026-12-15T10:05:00Z",
  payments: [
    {
      id: "pay-1",
      provider: "cashfree",
      provider_order_id: "cf_ord_9001",
      provider_payment_id: "cf_pay_9001",
      amount_paise: 630000,
      currency: "INR",
      status: "captured",
      payment_method: "upi",
      is_test_mode: true,
      created_at: "2026-12-15T10:01:00Z",
    },
  ],
  refunds: [],
  ticket: {
    id: "tkt-1",
    ticket_code: "ONTKT-9001",
    qr_svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10" /></svg>',
    status: "issued",
    issued_at: "2026-12-15T10:05:00Z",
    is_test_mode: true,
  },
  history: [],
};

describe("BookingConfirmationExperience & Phase 9 states", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it("renders the verifying payment loader without confirming prematurely", () => {
    render(<BookingConfirmationExperience state="verifying" />);

    expect(
      screen.getByText("Verifying your payment. Please do not close this page or pay again.")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("booking-confirmation-experience")).not.toBeInTheDocument();
  });

  it("renders pending state with Check Payment Status action", () => {
    const onCheckStatus = vi.fn();
    render(
      <BookingConfirmationExperience
        state="pending"
        booking={{ ...MOCK_BOOKING, status: "awaiting_payment", payment_status_snapshot: "pending" }}
        onCheckStatus={onCheckStatus}
      />
    );

    expect(
      screen.getByText("We're verifying your payment. Please do not pay again.")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /check payment status/i }));
    expect(onCheckStatus).toHaveBeenCalledTimes(1);
  });

  it("renders failed state and shows Retry Payment only when safe to retry", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <BookingConfirmationExperience
        state="failed"
        booking={{ ...MOCK_BOOKING, status: "awaiting_payment", payment_status_snapshot: "failed" }}
        canRetryPayment={false}
        onRetryPayment={onRetry}
      />
    );

    expect(screen.getByText("Your payment could not be completed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry payment/i })).not.toBeInTheDocument();

    rerender(
      <BookingConfirmationExperience
        state="failed"
        booking={{ ...MOCK_BOOKING, status: "awaiting_payment", payment_status_snapshot: "failed" }}
        canRetryPayment
        onRetryPayment={onRetry}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /retry payment/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("displays verified confirmation ticket, QR pass, functional buttons, and celebrates once per booking", () => {
    const onViewTrip = vi.fn();
    const onDownloadVoucher = vi.fn();
    const onDownloadReceipt = vi.fn();
    const onContinueExploring = vi.fn();

    const { unmount } = render(
      <BookingConfirmationExperience
        state="confirmed"
        booking={MOCK_BOOKING}
        celebrateOnce
        onViewTrip={onViewTrip}
        onDownloadVoucher={onDownloadVoucher}
        onDownloadReceipt={onDownloadReceipt}
        onContinueExploring={onContinueExploring}
      />
    );

    expect(screen.getByText("Payment Successful")).toBeInTheDocument();
    expect(screen.getByText("Booking Confirmed")).toBeInTheDocument();
    expect(screen.getByText("You're going places!")).toBeInTheDocument();
    expect(screen.getByText("ON-BK-2026-009001")).toBeInTheDocument();
    expect(screen.getByText("Kodagu Estate Cottage")).toBeInTheDocument();
    expect(screen.getByText("Kodagu Mist Homestay")).toBeInTheDocument();
    expect(screen.getByText("Madikeri, Kodagu")).toBeInTheDocument();
    expect(screen.getByText("ONTKT-9001")).toBeInTheDocument();
    expect(screen.getByTestId("confirmation-email-notice")).toHaveTextContent(
      "aarav@example.com"
    );
    expect(screen.getByTestId("confirmation-confetti")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /view my trip/i }));
    fireEvent.click(screen.getByRole("button", { name: /download booking voucher/i }));
    fireEvent.click(screen.getByRole("button", { name: /download payment receipt/i }));
    fireEvent.click(screen.getByRole("button", { name: /continue exploring/i }));

    expect(onViewTrip).toHaveBeenCalledTimes(1);
    expect(onDownloadVoucher).toHaveBeenCalledTimes(1);
    expect(onDownloadReceipt).toHaveBeenCalledTimes(1);
    expect(onContinueExploring).toHaveBeenCalledTimes(1);

    // Remount simulating page refresh -> confetti must NOT replay
    unmount();
    render(
      <BookingConfirmationExperience
        state="confirmed"
        booking={MOCK_BOOKING}
        celebrateOnce
      />
    );
    expect(screen.queryByTestId("confirmation-confetti")).not.toBeInTheDocument();
  });

  it("hides confirmation email text when confirmation_email_sent is false and disables confetti for reduced motion", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    render(
      <BookingConfirmationExperience
        state="confirmed"
        booking={{ ...MOCK_BOOKING, id: "bk-9002", confirmation_email_sent: false }}
        celebrateOnce
      />
    );

    expect(screen.queryByTestId("confirmation-email-notice")).not.toBeInTheDocument();
    expect(screen.queryByTestId("confirmation-confetti")).not.toBeInTheDocument();
  });
});
