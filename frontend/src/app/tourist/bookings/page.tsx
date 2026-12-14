"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BedDouble,
  Calendar,
  Car,
  Compass,
  CreditCard,
  Download,
  Loader2,
  Luggage,
  Mountain,
  Palette,
  QrCode,
  Receipt,
  RefreshCw,
  Theater,
  Trees,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { openCashfreeSandboxCheckout } from "@/lib/cashfree";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  cancelBooking,
  createCashfreeOrder,
  downloadReceiptPdf,
  downloadVoucherPdf,
  fetchMyBookings,
  verifyCashfreeOrder,
} from "@/services/booking.service";
import type { BookingDetailOut } from "@/types/api";

type TripTab = "all" | "upcoming" | "awaiting_payment" | "completed" | "cancelled";

const TRIP_TABS: ReadonlyArray<{ value: TripTab; label: string }> = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "awaiting_payment", label: "Payment Pending" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  accommodation: BedDouble,
  "tourist-guides": Compass,
  "cultural-activities": Theater,
  "local-food": UtensilsCrossed,
  "adventure-tourism": Mountain,
  transportation: Car,
  handicrafts: Palette,
  "rural-tourism": Trees,
};

function tripStatusBadge(st: string): {
  label: string;
  variant: "forest" | "gold" | "sunset" | "neutral";
} {
  if (st === "confirmed") return { label: "Confirmed", variant: "forest" };
  if (st === "in_progress") return { label: "In Progress", variant: "forest" };
  if (st === "completed") return { label: "Completed", variant: "neutral" };
  if (st === "awaiting_payment") return { label: "Payment Pending", variant: "gold" };
  if (st === "awaiting_business_approval") return { label: "Legacy Request", variant: "neutral" };
  if (st === "payment_expired") return { label: "Hold Expired", variant: "sunset" };
  if (st === "cancelled" || st === "rejected") return { label: "Cancelled", variant: "sunset" };
  return { label: st.replace(/_/g, " "), variant: "neutral" };
}

function isQrValidForCheckin(bk: BookingDetailOut): boolean {
  const validTripState = bk.status === "confirmed" || bk.status === "in_progress";
  return Boolean(validTripState && bk.ticket?.qr_svg && bk.ticket.status === "issued");
}

function TouristBookingsContent({ accessToken }: TouristSessionContextValue) {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const orderIdFromUrl = searchParams.get("order_id");
  const bookingIdFromUrl = searchParams.get("booking");

  const [items, setItems] = useState<BookingDetailOut[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [activeTab, setActiveTab] = useState<TripTab>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<BookingDetailOut | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const apiStatus = activeTab === "upcoming" ? "all" : activeTab;
      const res = await fetchMyBookings(accessToken, {
        status: apiStatus,
        page: activeTab === "upcoming" ? 1 : page,
        page_size: activeTab === "upcoming" ? 50 : 12,
      });
      const rawItems = res.data.items;
      const filteredItems =
        activeTab === "upcoming"
          ? rawItems.filter((bk) => bk.status === "confirmed" || bk.status === "in_progress")
          : rawItems;

      setItems(filteredItems);
      setStatusCounts(res.data.status_counts ?? {});
      setTotalPages(activeTab === "upcoming" ? 1 : Math.max(1, res.data.total_pages));

      setSelectedTrip((prev) => {
        if (prev) {
          return rawItems.find((row) => row.id === prev.id) ?? prev;
        }
        if (bookingIdFromUrl) {
          return rawItems.find((row) => row.id === bookingIdFromUrl) ?? null;
        }
        return null;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your trips.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeTab, page, bookingIdFromUrl]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  // Verify Cashfree redirect return safely server-side
  useEffect(() => {
    if (!orderIdFromUrl) return;
    setBusyId(orderIdFromUrl);
    verifyCashfreeOrder(accessToken, orderIdFromUrl)
      .then((res) => {
        setSelectedTrip(res.data);
        toast({
          title:
            res.data.payment_status_snapshot === "captured"
              ? `Trip Confirmed (${res.data.booking_ref})`
              : "Payment Status Checked",
          description:
            res.data.payment_status_snapshot === "captured"
              ? "Cashfree Sandbox payment verified. Your QR voucher is ready."
              : `Current booking state: ${res.data.status.replace(/_/g, " ")}.`,
          variant: res.data.payment_status_snapshot === "captured" ? "success" : "default",
        });
        void loadBookings();
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : "Payment verification failed.");
      })
      .finally(() => setBusyId(null));
  }, [accessToken, orderIdFromUrl, loadBookings, toast]);

  const handlePayNow = async (bk: BookingDetailOut) => {
    setBusyId(bk.id);
    setErrorMsg(null);
    try {
      const orderRes = await createCashfreeOrder(accessToken, bk.id);
      const { order_id, payment_session_id } = orderRes.data;
      const checkout = await openCashfreeSandboxCheckout(payment_session_id);
      if (checkout.error) {
        toast({ title: "Checkout incomplete", description: checkout.error });
      }
      const verified = await verifyCashfreeOrder(accessToken, order_id);
      setItems((prev) => prev.map((row) => (row.id === bk.id ? verified.data : row)));
      setSelectedTrip(verified.data);
      if (verified.data.payment_status_snapshot === "captured") {
        toast({
          title: `Payment Verified (${bk.booking_ref})`,
          description: "Your trip is confirmed and QR voucher is ready.",
          variant: "success",
        });
      } else {
        toast({
          title: "Payment not completed yet",
          description: "Retry Cashfree Sandbox checkout before the hold expires.",
        });
      }
      await loadBookings();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not start Cashfree checkout.");
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyLatestOrder = async (bk: BookingDetailOut) => {
    const latestOrder = bk.payments.find((p) => p.provider_order_id)?.provider_order_id;
    if (!latestOrder) return;
    setBusyId(bk.id);
    try {
      const verified = await verifyCashfreeOrder(accessToken, latestOrder);
      setSelectedTrip(verified.data);
      await loadBookings();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSubmit = async (bk: BookingDetailOut) => {
    if (cancelReason.trim().length < 3) {
      setErrorMsg("Please enter a cancellation reason (at least 3 characters).");
      return;
    }
    setBusyId(bk.id);
    try {
      const updated = await cancelBooking(accessToken, bk.id, cancelReason.trim());
      setSelectedTrip(updated.data);
      setCancelOpen(false);
      setCancelReason("");
      toast({
        title: `Trip Cancelled (${bk.booking_ref})`,
        description: "Availability and applicable sandbox refund updates recorded.",
      });
      await loadBookings();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setBusyId(null);
    }
  };

  const tabCount = (tab: TripTab): number | undefined => {
    if (tab === "all") return undefined;
    if (tab === "upcoming") {
      return (statusCounts.confirmed ?? 0) + (statusCounts.in_progress ?? 0);
    }
    return statusCounts[tab] ?? 0;
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#172B24] sm:text-2xl">My Trips</h1>
          <p className="hidden text-xs text-[#64748B] sm:block">
            Bookings, Cashfree Sandbox payments, and QR check-in vouchers
          </p>
        </div>
        <Badge variant="gold" className="text-[10px]">
          TEST MODE
        </Badge>
      </div>

      {errorMsg && <ErrorState title="Trip Action Error" message={errorMsg} />}

      {/* Horizontal Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
        {TRIP_TABS.map((tab) => {
          const count = tabCount(tab.value);
          const active = activeTab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
                setPage(1);
              }}
              className={`min-h-[38px] shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? "border-[#126B45] bg-[#126B45] text-white"
                  : "border-[#E2E8F0] bg-white text-[#172B24] hover:bg-slate-50"
              }`}
            >
              {tab.label}
              {count !== undefined && count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading your trips...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No trips found"
          description="Explore Karnataka stays, guides, food, and cultural activities to book instantly."
          actionLabel="Explore Karnataka"
          onAction={() => {
            window.location.href = "/explore";
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {items.map((bk) => {
            const st = tripStatusBadge(bk.status);
            const Icon = CATEGORY_ICON_MAP[bk.category_slug ?? ""] ?? Luggage;
            const qrActive = isQrValidForCheckin(bk);

            return (
              <div
                key={bk.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xs transition-colors hover:border-[#126B45]/40"
              >
                <div className="flex items-start gap-3">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F1] text-[#126B45]">
                    <Icon className="size-6" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-1 text-sm font-bold text-[#172B24]">
                        {bk.service_title ?? "Booked Service"}
                      </h2>
                      <Badge variant={st.variant} className="shrink-0 text-[10px]">
                        {st.label}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-[#64748B]">
                      {bk.business_name ?? "Verified Partner"}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[#172B24]">
                      <Calendar className="size-3.5 shrink-0 text-[#126B45]" />
                      <span>
                        {bk.service_start_date ?? "Flexible date"}
                        {bk.service_end_date && bk.service_end_date !== bk.service_start_date
                          ? ` → ${bk.service_end_date}`
                          : ""}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div>
                    <p className="text-[11px] text-[#64748B]">Total Paid / Due</p>
                    <p className="text-sm font-bold text-[#126B45]">
                      {formatPaiseToInr(bk.total_paise)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {bk.status === "awaiting_payment" && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === bk.id}
                        onClick={() => void handlePayNow(bk)}
                      >
                        {busyId === bk.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <CreditCard className="size-3.5" />
                        )}
                        Pay Now
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant={qrActive ? "secondary" : "outline"}
                      onClick={() => {
                        setSelectedTrip(bk);
                        setCancelOpen(false);
                        setCancelReason("");
                      }}
                    >
                      {qrActive && <QrCode className="size-3.5 text-[#126B45]" />}
                      View Booking
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Trip Detail Bottom Sheet / Modal */}
      {selectedTrip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Trip details for ${selectedTrip.booking_ref}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={() => {
              setSelectedTrip(null);
              setCancelOpen(false);
            }}
          />

          <div className="relative z-10 max-h-[88vh] w-full overflow-y-auto rounded-t-3xl border border-[#E2E8F0] bg-white p-5 pb-8 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold text-[#126B45]">
                  {selectedTrip.booking_ref}
                </p>
                <h2 className="truncate text-base font-bold text-[#172B24]">
                  {selectedTrip.service_title ?? "Trip Details"}
                </h2>
                <p className="text-xs text-[#64748B]">{selectedTrip.business_name}</p>
              </div>
              <button
                type="button"
                aria-label="Close trip details"
                onClick={() => {
                  setSelectedTrip(null);
                  setCancelOpen(false);
                }}
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              {/* Status & Summary Grid */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-[#F8FAF9] p-3">
                <div>
                  <p className="text-[11px] text-[#64748B]">Trip Status</p>
                  <Badge variant={tripStatusBadge(selectedTrip.status).variant} className="mt-1">
                    {tripStatusBadge(selectedTrip.status).label}
                  </Badge>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Total Amount (Test Mode)</p>
                  <p className="mt-1 text-sm font-bold text-[#126B45]">
                    {formatPaiseToInr(selectedTrip.total_paise)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Travel Date</p>
                  <p className="font-semibold text-[#172B24]">
                    {selectedTrip.service_start_date ?? "Scheduled"}
                    {selectedTrip.service_end_date &&
                    selectedTrip.service_end_date !== selectedTrip.service_start_date
                      ? ` to ${selectedTrip.service_end_date}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Units / Guests</p>
                  <p className="font-semibold text-[#172B24]">
                    {selectedTrip.quantity} unit(s) · {selectedTrip.guest_count} guest(s)
                  </p>
                </div>
              </div>

              {/* QR Check-In Section (Strictly only valid for active confirmed/in_progress issued tickets) */}
              {selectedTrip.ticket && (
                <div className="rounded-xl border border-[#126B45]/20 bg-[#F8FAF9] p-3.5 text-center">
                  {isQrValidForCheckin(selectedTrip) && selectedTrip.ticket.qr_svg ? (
                    <>
                      <div
                        className="mx-auto size-36 rounded-xl bg-white p-2 shadow-xs [&>svg]:size-full"
                        dangerouslySetInnerHTML={{ __html: selectedTrip.ticket.qr_svg }}
                      />
                      <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#064E3B]">
                        <QrCode className="size-3.5" />
                        {selectedTrip.ticket.ticket_code}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        Present this QR voucher at check-in (Test Mode)
                      </p>
                    </>
                  ) : (
                    <div className="space-y-1 py-2">
                      <p className="font-semibold text-[#172B24]">
                        {selectedTrip.ticket.status === "used" ||
                        selectedTrip.status === "completed"
                          ? "QR Voucher Redeemed"
                          : "QR Voucher Inactive"}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {selectedTrip.ticket.status === "used" ||
                        selectedTrip.status === "completed"
                          ? "This pass has already been verified at check-in."
                          : "Cancelled or expired bookings cannot be used for check-in."}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Payment Metadata */}
              {selectedTrip.payments.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] p-3">
                  <p className="font-semibold text-[#172B24]">Payment Details (Cashfree Sandbox)</p>
                  {selectedTrip.payments.map((p) => (
                    <div key={p.id} className="space-y-0.5 text-[11px] text-[#64748B]">
                      <p className="break-all">
                        Order: <span className="font-mono text-[#172B24]">{p.provider_order_id}</span>
                      </p>
                      {p.provider_payment_id && (
                        <p className="break-all">
                          Payment Ref:{" "}
                          <span className="font-mono text-[#172B24]">{p.provider_payment_id}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Contextual Actions */}
              <div className="flex flex-wrap gap-2">
                {selectedTrip.status === "awaiting_payment" && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === selectedTrip.id}
                      onClick={() => void handlePayNow(selectedTrip)}
                    >
                      <CreditCard className="size-3.5" />
                      Pay with Cashfree
                    </Button>
                    {selectedTrip.payments.length > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === selectedTrip.id}
                        onClick={() => void handleVerifyLatestOrder(selectedTrip)}
                      >
                        <RefreshCw className="size-3.5" />
                        Verify Status
                      </Button>
                    )}
                  </>
                )}

                {selectedTrip.payments.some((p) => p.status === "captured") && (
                  <>
                    {isQrValidForCheckin(selectedTrip) && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void downloadVoucherPdf(
                            accessToken,
                            selectedTrip.id,
                            selectedTrip.booking_ref
                          )
                        }
                      >
                        <Download className="size-3.5" />
                        QR Voucher PDF
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void downloadReceiptPdf(
                          accessToken,
                          selectedTrip.id,
                          selectedTrip.booking_ref
                        )
                      }
                    >
                      <Receipt className="size-3.5" />
                      Test Receipt PDF
                    </Button>
                  </>
                )}

                {(selectedTrip.status === "awaiting_payment" ||
                  selectedTrip.status === "confirmed" ||
                  selectedTrip.status === "awaiting_business_approval") && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-red-600 hover:text-red-700"
                    onClick={() => setCancelOpen((prev) => !prev)}
                  >
                    <XCircle className="size-3.5" />
                    Cancel Trip
                  </Button>
                )}
              </div>

              {cancelOpen && (
                <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/70 p-3">
                  <p className="font-semibold text-red-900">
                    Confirm Cancellation ({selectedTrip.booking_ref})
                  </p>
                  <Textarea
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Reason for cancellation..."
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busyId === selectedTrip.id}
                      onClick={() => void handleCancelSubmit(selectedTrip)}
                    >
                      Confirm Cancel
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setCancelOpen(false)}>
                      Keep Trip
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TouristBookingsPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "My Trips" },
      ]}
    >
      {(ctx) => (
        <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading trips...</div>}>
          <TouristBookingsContent {...ctx} />
        </Suspense>
      )}
    </TouristGuardShell>
  );
}
