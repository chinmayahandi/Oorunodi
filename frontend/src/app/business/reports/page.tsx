"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileBarChart2, IndianRupee, Loader2, Ticket, Wallet } from "lucide-react";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  downloadOwnerEarningsCsv,
  fetchOwnerBookings,
  fetchOwnerEarnings,
} from "@/services/booking.service";
import { fetchMyBusinesses } from "@/services/business.service";
import type { BookingDetailOut, BusinessSummary, OwnerEarningsSummaryResponse } from "@/types/api";

function BusinessReportsContent({ accessToken }: BusinessSessionContextValue) {
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [businessId, setBusinessId] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [bookings, setBookings] = useState<BookingDetailOut[]>([]);
  const [earnings, setEarnings] = useState<OwnerEarningsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [bizRes, bkRes, earnRes] = await Promise.all([
        fetchMyBusinesses(accessToken),
        fetchOwnerBookings(accessToken, { business_id: businessId, status: "all", page: 1, page_size: 50 }),
        fetchOwnerEarnings(accessToken, businessId),
      ]);
      setBusinesses(bizRes.data);
      setBookings(bkRes.data.items);
      setEarnings(earnRes.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, businessId]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const d = b.service_start_date ?? b.created_at.slice(0, 10);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }, [bookings, fromDate, toDate]);

  const confirmedInRange = useMemo(
    () =>
      filteredBookings.filter((b) =>
        ["confirmed", "in_progress", "completed"].includes(b.status)
      ),
    [filteredBookings]
  );

  const rangeGross = useMemo(
    () => confirmedInRange.reduce((sum, b) => sum + b.total_paise, 0),
    [confirmedInRange]
  );
  const rangeCommission = useMemo(
    () => confirmedInRange.reduce((sum, b) => sum + b.platform_commission_paise, 0),
    [confirmedInRange]
  );
  const rangeNet = useMemo(
    () => confirmedInRange.reduce((sum, b) => sum + b.business_earnings_paise, 0),
    [confirmedInRange]
  );

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Reports & Analytics"
        description="Date-filtered booking and verified earnings ledger using real database records."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void downloadOwnerEarningsCsv(accessToken, businessId)}
          >
            <Download className="size-3.5" />
            Export Earnings CSV
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Report Error" message={errorMsg} />}

      <DashboardPanel contentClassName="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="rep-biz" className="text-xs font-semibold">
              Business
            </Label>
            <select
              id="rep-biz"
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-xs text-[#172B24]"
            >
              <option value="all">All Owned Businesses</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.business_name}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="From Date"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
          <Input
            label="To Date"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
      </DashboardPanel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardStatCard
          label="Bookings in Period"
          value={loading ? "—" : filteredBookings.length}
          hint={`${confirmedInRange.length} verified paid`}
          icon={<Ticket className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Verified Revenue"
          value={loading ? "—" : formatPaiseToInr(rangeGross)}
          hint={`All-time: ${formatPaiseToInr(earnings?.total_verified_booking_paise ?? 0)}`}
          icon={<IndianRupee className="size-4" />}
        />
        <DashboardStatCard
          label="Platform Commission"
          value={loading ? "—" : formatPaiseToInr(rangeCommission)}
          hint="Deducted on confirmed bookings"
          icon={<FileBarChart2 className="size-4" />}
          tone="gold"
        />
        <DashboardStatCard
          label="Net Partner Earnings"
          value={loading ? "—" : formatPaiseToInr(rangeNet)}
          hint={`All-time net: ${formatPaiseToInr(earnings?.net_earnings_paise ?? 0)}`}
          icon={<Wallet className="size-4" />}
          tone="forest"
        />
      </div>

      <DashboardPanel title="Booking Ledger" contentClassName="p-0">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-[#5C7065]">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Building report...
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No bookings match this date filter"
              description="Adjust the date filter above to inspect other booking periods."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EDE8D8] bg-[#FAF7F0] text-[11px] font-semibold text-[#5C7065] uppercase">
                <tr>
                  <th className="px-4 py-2.5">Ref</th>
                  <th className="px-4 py-2.5">Service</th>
                  <th className="px-4 py-2.5">Service Date</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Total</th>
                  <th className="px-4 py-2.5">Commission</th>
                  <th className="px-4 py-2.5">Net Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8D8]">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAF7F0]/60">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#064E3B]">{b.booking_ref}</td>
                    <td className="px-4 py-2.5 font-medium text-[#172B24]">{b.service_title}</td>
                    <td className="px-4 py-2.5 text-[#5C7065]">{b.service_start_date}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={b.status === "confirmed" || b.status === "completed" ? "forest" : "neutral"}>
                        {b.status.replace(/_/g, " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">{formatPaiseToInr(b.total_paise)}</td>
                    <td className="px-4 py-2.5 text-[#5C7065]">{formatPaiseToInr(b.platform_commission_paise)}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#064E3B]">
                      {formatPaiseToInr(b.business_earnings_paise)}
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

export default function BusinessReportsPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Dashboard", href: "/business" },
        { label: "Reports" },
      ]}
    >
      {(ctx) => <BusinessReportsContent {...ctx} />}
    </BusinessGuardShell>
  );
}
