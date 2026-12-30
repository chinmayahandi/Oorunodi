"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  IndianRupee,
  Landmark,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import {
  DashboardPageHeader,
  DashboardPanel,
  DashboardStatCard,
} from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import { fetchAdminBusinesses } from "@/services/admin.service";
import {
  completeAdminSettlement,
  downloadAdminFinanceCsv,
  downloadAdminFinancePdf,
  fetchAdminAllBookings,
  fetchAdminFinanceOverview,
  issueAdminRefund,
  reconcileAdminPayments,
  upsertAdminCommission,
} from "@/services/booking.service";
import { fetchCategoryFormSchemas } from "@/services/business.service";
import type {
  AdminBusinessApplicationListItem,
  AdminFinanceOverviewResponse,
  BookingDetailOut,
  CategoryFormConfig,
} from "@/types/api";

function AdminFinanceContent({ accessToken }: AdminSessionContextValue) {
  const { toast } = useToast();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [overview, setOverview] = useState<AdminFinanceOverviewResponse | null>(null);
  const [bookings, setBookings] = useState<BookingDetailOut[]>([]);
  const [categories, setCategories] = useState<CategoryFormConfig[]>([]);
  const [businesses, setBusinesses] = useState<AdminBusinessApplicationListItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Commission form
  const [commScope, setCommScope] = useState<"global" | "category" | "business">("global");
  const [commCategoryId, setCommCategoryId] = useState("");
  const [commBusinessId, setCommBusinessId] = useState("");
  const [commPercent, setCommPercent] = useState("10");
  const [commNotes, setCommNotes] = useState("");

  // Refund modal inline state
  const [refundBookingId, setRefundBookingId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [finRes, bkRes, catRes, bizRes] = await Promise.all([
        fetchAdminFinanceOverview(accessToken, {
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        }),
        fetchAdminAllBookings(accessToken, { page: 1, page_size: 20 }),
        fetchCategoryFormSchemas(),
        fetchAdminBusinesses(accessToken, { status: "approved", page: 1, page_size: 50 }),
      ]);
      setOverview(finRes.data);
      setBookings(bkRes.data.items);
      setCategories(catRes.data);
      setBusinesses(bizRes.data.items);
      if (!commCategoryId && catRes.data[0]) setCommCategoryId(catRes.data[0].id);
      if (!commBusinessId && bizRes.data.items[0]) setCommBusinessId(bizRes.data.items[0].id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load financial metrics.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, startDate, endDate, commCategoryId, commBusinessId]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Number.parseFloat(commPercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      setErrorMsg("Commission percentage must be between 0 and 100.");
      return;
    }
    setBusyAction("commission");
    setErrorMsg(null);
    try {
      await upsertAdminCommission(accessToken, {
        scope_type: commScope,
        category_id: commScope === "category" ? commCategoryId : null,
        business_id: commScope === "business" ? commBusinessId : null,
        commission_percent: pct,
        notes: commNotes.trim() || null,
      });
      setCommNotes("");
      toast({
        title: "Commission rule saved",
        description: `Applied ${pct.toFixed(2)}% to future ${commScope} bookings.`,
        variant: "success",
      });
      await loadFinance();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update commission rule.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconcile = async () => {
    setBusyAction("reconcile");
    setErrorMsg(null);
    try {
      const res = await reconcileAdminPayments(accessToken);
      toast({
        title: "Reconciliation complete",
        description: `Checked ${res.data.checked} pending orders, confirmed ${res.data.reconciled_paid}, expired ${res.data.expired_bookings} overdue holds.`,
        variant: "success",
      });
      await loadFinance();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reconciliation failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSettle = async (settlementId: string) => {
    setBusyAction(settlementId);
    setErrorMsg(null);
    try {
      await completeAdminSettlement(accessToken, settlementId);
      toast({
        title: "Simulated settlement completed",
        description: "Recorded in Test Mode ledger (no real bank payout performed).",
        variant: "success",
      });
      await loadFinance();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete settlement.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefund = async (bookingId: string) => {
    if (refundReason.trim().length < 3) {
      setErrorMsg("Refund reason must be at least 3 characters.");
      return;
    }
    setBusyAction(bookingId);
    setErrorMsg(null);
    try {
      await issueAdminRefund(accessToken, bookingId, { reason: refundReason.trim() });
      setRefundBookingId(null);
      setRefundReason("");
      toast({
        title: "Cashfree Sandbox refund processed",
        description: "Commission & simulated settlement ledger adjusted cleanly.",
        variant: "success",
      });
      await loadFinance();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Refund failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const applyPreset = (preset: "today" | "month" | "year" | "clear") => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    if (preset === "today") {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === "month") {
      setStartDate(`${today.slice(0, 8)}01`);
      setEndDate(today);
    } else if (preset === "year") {
      setStartDate(`${today.slice(0, 5)}01-01`);
      setEndDate(today);
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Finance, Commissions & Simulated Settlements"
        description="Cashfree Sandbox oversight, hierarchical commission rules, reconciliation, refunds, and financial exports."
        meta={<Badge variant="gold">TEST MODE · SANDBOX & SIMULATED LEDGER</Badge>}
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busyAction === "reconcile"}
              onClick={handleReconcile}
            >
              <RefreshCw className={`size-3.5 ${busyAction === "reconcile" ? "animate-spin" : ""}`} />
              Reconcile Orders
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                void downloadAdminFinanceCsv(accessToken, {
                  start_date: startDate || undefined,
                  end_date: endDate || undefined,
                })
              }
            >
              <Download className="size-3.5" />
              CSV
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() =>
                void downloadAdminFinancePdf(accessToken, {
                  start_date: startDate || undefined,
                  end_date: endDate || undefined,
                })
              }
            >
              <FileText className="size-3.5" />
              PDF Report
            </Button>
          </>
        }
      />

      {errorMsg && <ErrorState title="Finance Console Error" message={errorMsg} />}

      {/* Date Filter Bar */}
      <DashboardPanel contentClassName="p-3.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => applyPreset("today")}>
              Daily
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPreset("month")}>
              Monthly
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPreset("year")}>
              Yearly
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPreset("clear")}>
              All Time
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Input
              type="date"
              className="h-9 w-36 text-xs"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <span className="text-slate-400">to</span>
            <Input
              type="date"
              className="h-9 w-36 text-xs"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </DashboardPanel>

      {/* Finance KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <DashboardStatCard
          label="Verified Payment Volume"
          value={
            loading ? "—" : formatPaiseToInr(overview?.total_verified_payment_volume_paise ?? 0)
          }
          hint={`${overview?.confirmed_or_completed_bookings ?? 0} confirmed/completed · ${overview?.failed_payments_count ?? 0} failed`}
          icon={<IndianRupee className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Platform Commission"
          value={loading ? "—" : formatPaiseToInr(overview?.platform_commission_paise ?? 0)}
          hint={`Business earnings: ${formatPaiseToInr(overview?.business_earnings_paise ?? 0)}`}
          icon={<Landmark className="size-4" />}
          tone="default"
        />
        <DashboardStatCard
          label="Simulated Settlements & Refunds"
          value={loading ? "—" : formatPaiseToInr(overview?.simulated_settled_paise ?? 0)}
          hint={`Eligible: ${formatPaiseToInr(overview?.eligible_settlement_paise ?? 0)} · Refunds: ${formatPaiseToInr(overview?.refund_amount_paise ?? 0)}`}
          icon={<ShieldCheck className="size-4" />}
          tone="gold"
        />
      </div>

      {/* Commission Configuration */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <DashboardPanel
          title="Commission Configuration"
          description="Priority: Business-specific > Category-specific > Global (applies to new quotes only)"
          className="lg:col-span-5"
        >
          <form onSubmit={handleSaveCommission} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="comm-scope">Scope</Label>
              <select
                id="comm-scope"
                value={commScope}
                onChange={(e) =>
                  setCommScope(e.target.value as "global" | "category" | "business")
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
              >
                <option value="global">Global Default</option>
                <option value="category">Category Specific</option>
                <option value="business">Business Specific</option>
              </select>
            </div>
            {commScope === "category" && (
              <div className="space-y-1">
                <Label htmlFor="comm-cat">Tourism Category</Label>
                <select
                  id="comm-cat"
                  value={commCategoryId}
                  onChange={(e) => setCommCategoryId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {commScope === "business" && (
              <div className="space-y-1">
                <Label htmlFor="comm-biz">Approved Business</Label>
                <select
                  id="comm-biz"
                  value={commBusinessId}
                  onChange={(e) => setCommBusinessId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.business_name} ({b.registration_ref})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="comm-pct">Commission Rate (%)</Label>
              <Input
                id="comm-pct"
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={commPercent}
                onChange={(e) => setCommPercent(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="comm-notes">Notes (Optional)</Label>
              <Input
                id="comm-notes"
                value={commNotes}
                onChange={(e) => setCommNotes(e.target.value)}
                placeholder="Reason for commission rate..."
              />
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={busyAction === "commission"}>
              Save Commission Rule
            </Button>
          </form>

          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs">
            {(overview?.commission_settings ?? []).map((cs) => (
              <div key={cs.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-semibold text-slate-900 capitalize">
                    {cs.scope_type}
                    {cs.business_name
                      ? `: ${cs.business_name}`
                      : cs.category_name
                        ? `: ${cs.category_name}`
                        : ""}
                  </p>
                  {cs.notes && <p className="text-[11px] text-slate-500">{cs.notes}</p>}
                </div>
                <Badge variant="forest">{cs.commission_percent}%</Badge>
              </div>
            ))}
          </div>
        </DashboardPanel>

        {/* Simulated Settlements Queue */}
        <DashboardPanel
          title="Simulated Settlements Ledger"
          description="Approve eligible completed-service payouts in test mode (no real bank transfer)"
          className="lg:col-span-7"
          contentClassName="p-0"
        >
          {(overview?.settlements ?? []).length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No settlements recorded yet"
                description="Verified bookings appear here as On Hold until completed by the partner."
              />
            </div>
          ) : (
            <div className="max-h-[440px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Ref / Booking</th>
                    <th className="px-4 py-2.5">Business</th>
                    <th className="px-4 py-2.5">Net Payable</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.settlements ?? []).map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <p className="font-mono text-[11px] font-medium text-[#064E3B]">
                          {s.settlement_ref}
                        </p>
                        <p className="text-[11px] text-slate-500">{s.booking_ref}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{s.business_name}</td>
                      <td className="px-4 py-2.5 font-bold text-[#126B45]">
                        {formatPaiseToInr(s.net_settlement_paise)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            s.status === "simulated_completed" || s.status === "eligible"
                              ? "forest"
                              : s.status === "reversed"
                                ? "sunset"
                                : "gold"
                          }
                          className="capitalize"
                        >
                          {s.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {s.status === "eligible" ? (
                          <Button
                            size="sm"
                            variant="primary"
                            className="h-7 px-2 text-[11px]"
                            disabled={busyAction === s.id}
                            onClick={() => void handleSettle(s.id)}
                          >
                            {busyAction === s.id ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="size-3" />
                            )}
                            Settle (Simulated)
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {s.settled_at ? "Settled" : "Held"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashboardPanel>
      </div>

      {/* Platform Bookings & Authorized Refund Operations */}
      <DashboardPanel
        title="Platform Bookings & Refund Operations"
        description="Inspect bookings, payment capture states, and process Cashfree Sandbox refunds"
        contentClassName="p-0"
      >
        {bookings.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No bookings recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Booking</th>
                  <th className="px-4 py-2.5">Traveler & Partner</th>
                  <th className="px-4 py-2.5">Total / Commission</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((bk) => (
                  <React.Fragment key={bk.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <p className="font-mono font-semibold text-[#064E3B]">{bk.booking_ref}</p>
                        <p className="text-[11px] text-slate-500">{bk.service_title}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{bk.tourist_name}</p>
                        <p className="text-[11px] text-slate-500">{bk.business_name}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">
                          {formatPaiseToInr(bk.total_paise)}
                        </p>
                        <p className="text-[11px] text-[#126B45]">
                          Comm: {formatPaiseToInr(bk.platform_commission_paise)} (
                          {bk.commission_source})
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="neutral" className="capitalize">
                          {bk.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {bk.payment_status_snapshot === "captured" &&
                          bk.refund_status_snapshot !== "refunded" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2 text-[11px] text-red-600"
                            onClick={() =>
                              setRefundBookingId(refundBookingId === bk.id ? null : bk.id)
                            }
                          >
                            <RotateCcw className="size-3" />
                            Refund
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {bk.refund_status_snapshot !== "none"
                              ? bk.refund_status_snapshot
                              : bk.payment_status_snapshot}
                          </span>
                        )}
                      </td>
                    </tr>
                    {refundBookingId === bk.id && (
                      <tr className="bg-red-50/60">
                        <td colSpan={5} className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              className="h-8 max-w-md text-xs"
                              value={refundReason}
                              onChange={(e) => setRefundReason(e.target.value)}
                              placeholder="Enter authorized Cashfree Sandbox refund reason..."
                            />
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyAction === bk.id}
                              onClick={() => void handleRefund(bk.id)}
                            >
                              Issue Full Sandbox Refund ({formatPaiseToInr(bk.total_paise)})
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setRefundBookingId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function AdminFinancePage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Finance & Settlements" },
      ]}
    >
      {(ctx) => <AdminFinanceContent {...ctx} />}
    </AdminGuardShell>
  );
}
