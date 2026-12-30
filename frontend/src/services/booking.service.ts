import { env } from "@/config/env";
import { apiClient } from "@/services/api-client";
import type {
  AdminFinanceOverviewResponse,
  ApiResponse,
  BookingDetailOut,
  BookingPaymentSummaryOut,
  BookingQuoteResponse,
  CashfreeOrderCreateResponse,
  CommissionSettingOut,
  OwnerAvailabilityOverviewResponse,
  OwnerEarningsSummaryResponse,
  PaginatedBookingListResponse,
  ServiceAvailabilityCalendarResponse,
  SimulatedSettlementOut,
} from "@/types/api";

async function downloadAuthorizedBlob(url: string, accessToken: string, filename: string): Promise<void> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error("Could not download file. Please verify your session and try again.");
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

// ---------------------------------------------------------------------------
// Public Quote & Tourist Booking / Cashfree APIs
// ---------------------------------------------------------------------------

export function fetchServiceAvailabilityCalendar(
  serviceId: string,
  daysOrOptions: number | { days?: number; startDate?: string; pricingId?: string | null } = 14
): Promise<ApiResponse<ServiceAvailabilityCalendarResponse>> {
  const opts =
    typeof daysOrOptions === "number" ? { days: daysOrOptions } : (daysOrOptions ?? {});
  const sp = new URLSearchParams();
  sp.set("days", String(opts.days ?? 14));
  if (opts.startDate) sp.set("start_date", opts.startDate);
  if (opts.pricingId) sp.set("pricing_id", opts.pricingId);
  return apiClient.get<ServiceAvailabilityCalendarResponse>(
    `/bookings/availability/${encodeURIComponent(serviceId)}?${sp.toString()}`,
    { timeoutMs: 20000 }
  );
}

export function fetchBookingQuote(payload: {
  service_id: string;
  pricing_id?: string | null;
  category_payload: Record<string, unknown>;
}): Promise<ApiResponse<BookingQuoteResponse>> {
  return apiClient.post<BookingQuoteResponse>("/bookings/quote", payload, {
    timeoutMs: 20000,
  });
}

export function createBookingRequest(
  accessToken: string,
  payload: {
    service_id: string;
    pricing_id?: string | null;
    category_payload: Record<string, unknown>;
    idempotency_key?: string;
  }
): Promise<ApiResponse<BookingDetailOut>> {
  return apiClient.post<BookingDetailOut>("/bookings", payload, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchMyBookings(
  accessToken: string,
  params?: { status?: string; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedBookingListResponse>> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== "all") sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedBookingListResponse>(`/bookings/my${query}`, {
    accessToken,
    timeoutMs: 25000,
    retries: 1,
  });
}

export function cancelBooking(
  accessToken: string,
  bookingId: string,
  reason: string
): Promise<ApiResponse<BookingDetailOut>> {
  return apiClient.post<BookingDetailOut>(
    `/bookings/${encodeURIComponent(bookingId)}/cancel`,
    { reason },
    { accessToken, timeoutMs: 25000 }
  );
}

export function createCashfreeOrder(
  accessToken: string,
  bookingId: string
): Promise<ApiResponse<CashfreeOrderCreateResponse>> {
  return apiClient.post<CashfreeOrderCreateResponse>(
    `/payments/cashfree/orders/${encodeURIComponent(bookingId)}`,
    {},
    { accessToken, timeoutMs: 25000 }
  );
}

export function verifyCashfreeOrder(
  accessToken: string,
  orderId: string
): Promise<ApiResponse<BookingDetailOut>> {
  return apiClient.post<BookingDetailOut>(
    "/payments/cashfree/verify",
    { order_id: orderId },
    { accessToken, timeoutMs: 25000 }
  );
}

export function fetchMyPaymentHistory(
  accessToken: string
): Promise<ApiResponse<BookingPaymentSummaryOut[]>> {
  return apiClient.get<BookingPaymentSummaryOut[]>("/payments/my-history", {
    accessToken,
    timeoutMs: 25000,
    retries: 1,
  });
}

export function downloadVoucherPdf(
  accessToken: string,
  bookingId: string,
  bookingRef: string
): Promise<void> {
  return downloadAuthorizedBlob(
    `${env.apiUrl}/bookings/${encodeURIComponent(bookingId)}/voucher.pdf`,
    accessToken,
    `oorunodi-voucher-${bookingRef}.pdf`
  );
}

export function downloadReceiptPdf(
  accessToken: string,
  bookingId: string,
  bookingRef: string
): Promise<void> {
  return downloadAuthorizedBlob(
    `${env.apiUrl}/bookings/${encodeURIComponent(bookingId)}/receipt.pdf`,
    accessToken,
    `oorunodi-receipt-${bookingRef}.pdf`
  );
}

// ---------------------------------------------------------------------------
// Business Owner Booking, QR Verification & Earnings APIs
// ---------------------------------------------------------------------------

export function fetchOwnerBookings(
  accessToken: string,
  params?: { business_id?: string; status?: string; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedBookingListResponse>> {
  const sp = new URLSearchParams();
  if (params?.business_id && params.business_id !== "all") sp.set("business_id", params.business_id);
  if (params?.status && params.status !== "all") sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedBookingListResponse>(`/businesses/bookings${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchOwnerBookingAvailability(
  accessToken: string,
  businessId?: string
): Promise<ApiResponse<OwnerAvailabilityOverviewResponse>> {
  const query =
    businessId && businessId !== "all" ? `?business_id=${encodeURIComponent(businessId)}` : "";
  return apiClient.get<OwnerAvailabilityOverviewResponse>(
    `/businesses/bookings/availability${query}`,
    { accessToken, timeoutMs: 25000 }
  );
}

export function verifyBookingQrOrRef(
  accessToken: string,
  payload: { verification_token?: string; booking_ref?: string }
): Promise<ApiResponse<BookingDetailOut>> {
  return apiClient.post<BookingDetailOut>("/businesses/qr/verify", payload, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function completeOwnerBooking(
  accessToken: string,
  bookingId: string
): Promise<ApiResponse<BookingDetailOut>> {
  return apiClient.post<BookingDetailOut>(
    `/businesses/bookings/${encodeURIComponent(bookingId)}/complete`,
    {},
    { accessToken, timeoutMs: 25000 }
  );
}

export function fetchOwnerEarnings(
  accessToken: string,
  businessId?: string
): Promise<ApiResponse<OwnerEarningsSummaryResponse>> {
  const query = businessId && businessId !== "all" ? `?business_id=${encodeURIComponent(businessId)}` : "";
  return apiClient.get<OwnerEarningsSummaryResponse>(`/businesses/earnings${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function downloadOwnerEarningsCsv(accessToken: string, businessId?: string): Promise<void> {
  const query = businessId && businessId !== "all" ? `?business_id=${encodeURIComponent(businessId)}` : "";
  return downloadAuthorizedBlob(
    `${env.apiUrl}/businesses/earnings/export.csv${query}`,
    accessToken,
    "oorunodi-partner-earnings.csv"
  );
}

// ---------------------------------------------------------------------------
// Administrator Finance, Commission, Settlements & Refund APIs
// ---------------------------------------------------------------------------

export function fetchAdminFinanceOverview(
  accessToken: string,
  params?: { start_date?: string; end_date?: string }
): Promise<ApiResponse<AdminFinanceOverviewResponse>> {
  const sp = new URLSearchParams();
  if (params?.start_date) sp.set("start_date", params.start_date);
  if (params?.end_date) sp.set("end_date", params.end_date);
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<AdminFinanceOverviewResponse>(`/admin/finance/overview${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchAdminAllBookings(
  accessToken: string,
  params?: { status?: string; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedBookingListResponse>> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== "all") sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedBookingListResponse>(`/admin/finance/bookings${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function upsertAdminCommission(
  accessToken: string,
  payload: {
    scope_type: "global" | "category" | "business";
    category_id?: string | null;
    business_id?: string | null;
    commission_percent: number;
    notes?: string | null;
  }
): Promise<ApiResponse<CommissionSettingOut>> {
  return apiClient.post<CommissionSettingOut>("/admin/finance/commissions", payload, {
    accessToken,
    timeoutMs: 20000,
  });
}

export function completeAdminSettlement(
  accessToken: string,
  settlementId: string,
  notes?: string
): Promise<ApiResponse<SimulatedSettlementOut>> {
  return apiClient.post<SimulatedSettlementOut>(
    `/admin/finance/settlements/${encodeURIComponent(settlementId)}/complete`,
    { notes: notes || null },
    { accessToken, timeoutMs: 20000 }
  );
}

export function issueAdminRefund(
  accessToken: string,
  bookingId: string,
  payload: { amount_paise?: number | null; reason: string }
): Promise<ApiResponse<BookingDetailOut>> {
  return apiClient.post<BookingDetailOut>(
    `/admin/finance/bookings/${encodeURIComponent(bookingId)}/refund`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}

export function reconcileAdminPayments(
  accessToken: string
): Promise<ApiResponse<{ checked: number; reconciled_paid: number; expired_bookings: number }>> {
  return apiClient.post<{ checked: number; reconciled_paid: number; expired_bookings: number }>(
    "/admin/finance/reconcile",
    {},
    { accessToken, timeoutMs: 30000 }
  );
}

export function downloadAdminFinanceCsv(
  accessToken: string,
  params?: { start_date?: string; end_date?: string }
): Promise<void> {
  const sp = new URLSearchParams();
  if (params?.start_date) sp.set("start_date", params.start_date);
  if (params?.end_date) sp.set("end_date", params.end_date);
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return downloadAuthorizedBlob(
    `${env.apiUrl}/admin/finance/export.csv${query}`,
    accessToken,
    "oorunodi-finance-report.csv"
  );
}

export function downloadAdminFinancePdf(
  accessToken: string,
  params?: { start_date?: string; end_date?: string }
): Promise<void> {
  const sp = new URLSearchParams();
  if (params?.start_date) sp.set("start_date", params.start_date);
  if (params?.end_date) sp.set("end_date", params.end_date);
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return downloadAuthorizedBlob(
    `${env.apiUrl}/admin/finance/export.pdf${query}`,
    accessToken,
    "oorunodi-finance-report.pdf"
  );
}
