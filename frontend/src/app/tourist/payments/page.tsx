"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Download, Eye, Loader2, Receipt, ShieldCheck, X } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  downloadReceiptPdf,
  fetchMyBookings,
  fetchMyPaymentHistory,
} from "@/services/booking.service";
import type { BookingDetailOut, BookingPaymentSummaryOut } from "@/types/api";

interface EnrichedTransaction {
  payment: BookingPaymentSummaryOut;
  bookingId: string | null;
  bookingRef: string;
  serviceName: string;
  refundStatus: string;
}

function resolveFriendlyPaymentStatus(
  rawStatus: string,
  refundStatus: string
): {
  label: string;
  variant: "forest" | "gold" | "sunset" | "neutral";
} {
  if (rawStatus === "refunded" || (rawStatus === "captured" && refundStatus === "refunded")) {
    return { label: "Refunded", variant: "neutral" };
  }
  if (rawStatus === "captured") {
    return { label: "Paid", variant: "forest" };
  }
  if (rawStatus === "failed" || rawStatus === "expired") {
    return { label: "Payment Failed", variant: "sunset" };
  }
  return { label: "Payment Pending", variant: "gold" };
}

function deriveBookingRefFallback(orderId: string | null | undefined, id: string): string {
  if (!orderId) return id.slice(0, 12);
  // Pattern e.g. CF-ON-BK-2026-000001-1 -> ON-BK-2026-000001
  const match = orderId.match(/ON-BK-\d{4}-\d+/);
  return match ? match[0] : orderId;
}

function TouristPaymentsContent({ accessToken }: TouristSessionContextValue) {
  const [payments, setPayments] = useState<BookingPaymentSummaryOut[]>([]);
  const [bookings, setBookings] = useState<BookingDetailOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState<EnrichedTransaction | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [payRes, bkRes] = await Promise.all([
        fetchMyPaymentHistory(accessToken),
        fetchMyBookings(accessToken, { status: "all", page: 1, page_size: 50 }).catch(() => null),
      ]);
      setPayments(payRes.data);
      if (bkRes) {
        setBookings(bkRes.data.items);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load payment history.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const transactions: EnrichedTransaction[] = useMemo(() => {
    const byPaymentId = new Map<string, BookingDetailOut>();
    const byOrderId = new Map<string, BookingDetailOut>();
    for (const bk of bookings) {
      for (const p of bk.payments) {
        byPaymentId.set(p.id, bk);
        if (p.provider_order_id) {
          byOrderId.set(p.provider_order_id, bk);
        }
      }
    }

    return payments.map((p) => {
      const matched =
        byPaymentId.get(p.id) ??
        (p.provider_order_id ? byOrderId.get(p.provider_order_id) : undefined);

      return {
        payment: p,
        bookingId: matched?.id ?? null,
        bookingRef: matched?.booking_ref ?? deriveBookingRefFallback(p.provider_order_id, p.id),
        serviceName: matched?.service_title ?? "Karnataka Tourism Booking",
        refundStatus: matched?.refund_status_snapshot ?? "none",
      };
    });
  }, [payments, bookings]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header + Visible Test Mode Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#172B24] sm:text-2xl">
            Payment History
          </h1>
          <p className="text-xs text-[#64748B]">
            Verified transactions and downloadable receipts
          </p>
        </div>
        <Badge variant="gold" className="text-[10px]">
          TEST MODE · CASHFREE SANDBOX
        </Badge>
      </div>

      {errorMsg && <ErrorState title="Payment History Error" message={errorMsg} />}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading transactions...
        </div>
      ) : transactions.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          description="Receipts appear here after paying for a trip via Cashfree Sandbox."
          icon={<Receipt className="size-6" />}
          actionLabel="Explore Experiences"
          onAction={() => {
            window.location.href = "/explore";
          }}
        />
      ) : (
        <>
          {/* Mobile-First Responsive Transaction Cards (Phones < md) */}
          <div className="space-y-3 md:hidden">
            {transactions.map((tx) => {
              const st = resolveFriendlyPaymentStatus(tx.payment.status, tx.refundStatus);
              const dateLabel = new Date(
                tx.payment.paid_at ?? tx.payment.created_at
              ).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
                day: "numeric",
                month: "short",
                year: "numeric",
              });

              return (
                <div
                  key={tx.payment.id}
                  className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="line-clamp-1 text-sm font-bold text-[#172B24]">
                        {tx.serviceName}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-[#126B45]">{tx.bookingRef}</p>
                    </div>
                    <Badge variant={st.variant} className="shrink-0 text-[10px]">
                      {st.label}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                      <Calendar className="size-3.5 shrink-0" />
                      {dateLabel}
                    </span>
                    <span className="text-base font-bold text-[#172B24]">
                      {formatPaiseToInr(tx.payment.amount_paise)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                    {tx.payment.status === "captured" && tx.bookingId && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() =>
                          void downloadReceiptPdf(
                            accessToken,
                            tx.bookingId!,
                            tx.bookingRef
                          ).catch(() => undefined)
                        }
                      >
                        <Download className="size-3.5" />
                        Receipt
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => setSelectedTx(tx)}
                    >
                      <Eye className="size-3.5" />
                      View Details
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop / Tablet Clean Summary Table (md+) */}
          <DashboardPanel contentClassName="hidden p-0 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Service &amp; Booking Ref</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => {
                    const st = resolveFriendlyPaymentStatus(tx.payment.status, tx.refundStatus);
                    return (
                      <tr key={tx.payment.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#172B24]">{tx.serviceName}</p>
                          <p className="font-mono text-[11px] text-[#126B45]">{tx.bookingRef}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {new Date(tx.payment.paid_at ?? tx.payment.created_at).toLocaleDateString(
                            "en-IN",
                            { timeZone: "Asia/Kolkata", dateStyle: "medium" }
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#126B45]">
                          {formatPaiseToInr(tx.payment.amount_paise)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={st.variant}>{st.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {tx.payment.status === "captured" && tx.bookingId && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  void downloadReceiptPdf(
                                    accessToken,
                                    tx.bookingId!,
                                    tx.bookingRef
                                  ).catch(() => undefined)
                                }
                              >
                                <Download className="size-3.5" />
                                Receipt
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedTx(tx)}
                            >
                              View Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </DashboardPanel>
        </>
      )}

      {/* Transaction Details Drawer / Modal (Shows full Cashfree Gateway IDs cleanly) */}
      {selectedTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Transaction details"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={() => setSelectedTx(null)}
          />
          <div className="relative z-10 w-full rounded-t-3xl border border-[#E2E8F0] bg-white p-5 pb-8 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#126B45]">Transaction Details</p>
                <h2 className="truncate text-base font-bold text-[#172B24]">
                  {selectedTx.serviceName}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close transaction details"
                onClick={() => setSelectedTx(null)}
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-[#F8FAF9] p-3">
                <div>
                  <p className="text-[11px] text-[#64748B]">Amount (Test Mode)</p>
                  <p className="text-lg font-bold text-[#126B45]">
                    {formatPaiseToInr(selectedTx.payment.amount_paise)}
                  </p>
                </div>
                <Badge
                  variant={
                    resolveFriendlyPaymentStatus(selectedTx.payment.status, selectedTx.refundStatus)
                      .variant
                  }
                >
                  {
                    resolveFriendlyPaymentStatus(selectedTx.payment.status, selectedTx.refundStatus)
                      .label
                  }
                </Badge>
              </div>

              <dl className="space-y-2 rounded-xl border border-[#E2E8F0] p-3">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Booking Ref</dt>
                  <dd className="font-mono font-semibold text-[#172B24]">
                    {selectedTx.bookingRef}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Date</dt>
                  <dd className="font-medium text-[#172B24]">
                    {new Date(
                      selectedTx.payment.paid_at ?? selectedTx.payment.created_at
                    ).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </dd>
                </div>
                {selectedTx.payment.payment_method && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">Method</dt>
                    <dd className="font-medium text-[#172B24] uppercase">
                      {selectedTx.payment.payment_method}
                    </dd>
                  </div>
                )}
                <div className="space-y-0.5 border-t border-slate-100 pt-2">
                  <dt className="text-[11px] text-[#64748B]">Cashfree Order ID</dt>
                  <dd className="font-mono text-[11px] break-all text-[#172B24]">
                    {selectedTx.payment.provider_order_id ?? selectedTx.payment.id}
                  </dd>
                </div>
                {selectedTx.payment.provider_payment_id && (
                  <div className="space-y-0.5">
                    <dt className="text-[11px] text-[#64748B]">Gateway Reference</dt>
                    <dd className="font-mono text-[11px] break-all text-[#172B24]">
                      {selectedTx.payment.provider_payment_id}
                    </dd>
                  </div>
                )}
                {selectedTx.payment.failure_reason && (
                  <div className="rounded-lg bg-red-50 p-2 text-[11px] text-red-700">
                    {selectedTx.payment.failure_reason}
                  </div>
                )}
              </dl>

              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                <ShieldCheck className="size-4 shrink-0 text-amber-700" />
                <span>Simulated Cashfree Sandbox transaction — no real money was charged.</span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {selectedTx.payment.status === "captured" && selectedTx.bookingId && (
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1"
                    onClick={() =>
                      void downloadReceiptPdf(
                        accessToken,
                        selectedTx.bookingId!,
                        selectedTx.bookingRef
                      ).catch(() => undefined)
                    }
                  >
                    <Download className="size-3.5" />
                    Download Receipt
                  </Button>
                )}
                {selectedTx.bookingId && (
                  <Button size="sm" variant="secondary" className="flex-1" asChild>
                    <Link href={`/tourist/bookings?booking=${selectedTx.bookingId}`}>
                      Open Trip
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TouristPaymentsPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Payment History" },
      ]}
    >
      {(ctx) => <TouristPaymentsContent {...ctx} />}
    </TouristGuardShell>
  );
}
