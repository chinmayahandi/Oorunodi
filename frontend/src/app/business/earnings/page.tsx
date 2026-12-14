"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, IndianRupee, Loader2, ShieldCheck, Wallet } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import {
  DashboardPageHeader,
  DashboardPanel,
  DashboardStatCard,
} from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPaiseToInr } from "@/lib/i18n";
import { downloadOwnerEarningsCsv, fetchOwnerEarnings } from "@/services/booking.service";
import { fetchMyBusinesses } from "@/services/business.service";
import type { BusinessSummary, OwnerEarningsSummaryResponse } from "@/types/api";

function BusinessEarningsContent({ accessToken }: BusinessSessionContextValue) {
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [businessId, setBusinessId] = useState("all");
  const [data, setData] = useState<OwnerEarningsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadEarnings = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [bizRes, earnRes] = await Promise.all([
        fetchMyBusinesses(accessToken),
        fetchOwnerEarnings(accessToken, businessId),
      ]);
      setBusinesses(bizRes.data);
      setData(earnRes.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load earnings ledger.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, businessId]);

  useEffect(() => {
    void loadEarnings();
  }, [loadEarnings]);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Earnings & Simulated Settlements"
        description="Real database financial breakdown of verified bookings, platform commission, and simulated payouts."
        meta={<Badge variant="gold">TEST MODE · SIMULATED SETTLEMENT</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {businesses.length > 1 && (
              <select
                value={businessId}
                onChange={(e) => setBusinessId(e.target.value)}
                aria-label="Filter earnings by business"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
              >
                <option value="all">All Owned Businesses</option>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.business_name}
                  </option>
                ))}
              </select>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void downloadOwnerEarningsCsv(accessToken, businessId)}
            >
              <Download className="size-3.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <ShieldCheck className="size-4 shrink-0 text-amber-700" />
        <span>
          <strong>TEST MODE / SIMULATED SETTLEMENT:</strong> Amounts shown reflect Cashfree Sandbox
          transactions and ledger calculations. No real bank transfers occur in Phase 7.
        </span>
      </div>

      {errorMsg && <ErrorState title="Earnings Error" message={errorMsg} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardStatCard
          label="Verified Booking Value"
          value={loading ? "—" : formatPaiseToInr(data?.total_verified_booking_paise ?? 0)}
          hint={`Commission deducted: ${formatPaiseToInr(data?.platform_commission_paise ?? 0)}`}
          icon={<IndianRupee className="size-4" />}
          tone="default"
        />
        <DashboardStatCard
          label="Net Partner Earnings"
          value={loading ? "—" : formatPaiseToInr(data?.net_earnings_paise ?? 0)}
          hint={`Refund adj: ${formatPaiseToInr(data?.refund_adjustments_paise ?? 0)}`}
          icon={<Wallet className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="On Hold / Eligible"
          value={
            loading
              ? "—"
              : `${formatPaiseToInr((data?.on_hold_settlement_paise ?? 0) + (data?.eligible_settlement_paise ?? 0))}`
          }
          hint={`Eligible now: ${formatPaiseToInr(data?.eligible_settlement_paise ?? 0)}`}
          icon={<Wallet className="size-4" />}
          tone="gold"
        />
        <DashboardStatCard
          label="Simulated Settled"
          value={loading ? "—" : formatPaiseToInr(data?.simulated_settled_paise ?? 0)}
          hint="Test ledger settled total"
          icon={<ShieldCheck className="size-4" />}
          tone="forest"
        />
      </div>

      <DashboardPanel
        title="Booking-Wise Settlement Breakdown"
        description="Simulated settlements become Eligible once the service is marked Completed"
        contentClassName="p-0"
      >
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading settlement ledger...
          </div>
        ) : (data?.settlements ?? []).length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No verified booking earnings yet"
              description="Once a tourist completes Cashfree Sandbox payment, settlement records appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Settlement Ref</th>
                  <th className="px-4 py-2.5">Booking</th>
                  <th className="px-4 py-2.5">Gross</th>
                  <th className="px-4 py-2.5">Commission</th>
                  <th className="px-4 py-2.5">Refund Adj</th>
                  <th className="px-4 py-2.5">Net Earnings</th>
                  <th className="px-4 py-2.5">Status (Simulated)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.settlements ?? []).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-[11px] font-medium text-[#064E3B]">
                      {s.settlement_ref}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.booking_ref ?? s.booking_id}</p>
                      <p className="text-[11px] text-slate-500">{s.business_name}</p>
                    </td>
                    <td className="px-4 py-3">{formatPaiseToInr(s.gross_booking_paise)}</td>
                    <td className="px-4 py-3 text-slate-600">{formatPaiseToInr(s.commission_paise)}</td>
                    <td className="px-4 py-3 text-red-600">
                      {s.refund_adjustment_paise > 0
                        ? `-${formatPaiseToInr(s.refund_adjustment_paise)}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#126B45]">
                      {formatPaiseToInr(s.net_settlement_paise)}
                    </td>
                    <td className="px-4 py-3">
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function BusinessEarningsPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Earnings & Settlements" },
      ]}
    >
      {(ctx) => <BusinessEarningsContent {...ctx} />}
    </BusinessGuardShell>
  );
}
