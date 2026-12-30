"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  IndianRupee,
  Loader2,
  Package,
  Plus,
  QrCode,
  Star,
  Store,
  Ticket,
  TrendingUp,
  Wallet,
  XCircle,
} from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { BusinessStatusBadge } from "@/components/business/BusinessStatusBadge";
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
import { fetchOwnerBookings, fetchOwnerEarnings } from "@/services/booking.service";
import { markOwnerNotificationRead } from "@/services/business.service";
import { fetchBusinessDashboardOverview } from "@/services/dashboard.service";
import { fetchOwnerReviews } from "@/services/phase8.service";
import type {
  BookingDetailOut,
  BusinessDashboardOverviewResponse,
  OwnerEarningsSummaryResponse,
  OwnerNotificationRecord,
} from "@/types/api";
import type { PaginatedReviewsResponse } from "@/types/phase8";

function BusinessOverviewContent({
  accessToken,
  profile,
  onUnreadChange,
}: BusinessSessionContextValue & { onUnreadChange: (count: number) => void }) {
  const [overview, setOverview] = useState<BusinessDashboardOverviewResponse | null>(null);
  const [bookings, setBookings] = useState<BookingDetailOut[]>([]);
  const [bookingTotal, setBookingTotal] = useState(0);
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
  const [earnings, setEarnings] = useState<OwnerEarningsSummaryResponse | null>(null);
  const [reviews, setReviews] = useState<PaginatedReviewsResponse | null>(null);
  const [notifications, setNotifications] = useState<OwnerNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, bkRes, earnRes, revRes] = await Promise.all([
        fetchBusinessDashboardOverview(accessToken),
        fetchOwnerBookings(accessToken, { business_id: "all", status: "all", page: 1, page_size: 25 }),
        fetchOwnerEarnings(accessToken, "all"),
        fetchOwnerReviews(accessToken, { page: 1, page_size: 5 }),
      ]);
      setOverview(ovRes.data);
      setNotifications(ovRes.data.recent_notifications);
      onUnreadChange(ovRes.data.unread_notifications ?? 0);
      setBookings(bkRes.data.items);
      setBookingTotal(bkRes.data.total);
      setBookingCounts(bkRes.data.status_counts ?? {});
      setEarnings(earnRes.data);
      setReviews(revRes.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load partner dashboard.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, onUnreadChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkRead = async (id: string) => {
    await markOwnerNotificationRead(accessToken, id).catch(() => undefined);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await loadData();
  };

  const upcomingCount = (bookingCounts.confirmed ?? 0) + (bookingCounts.in_progress ?? 0);
  const completedCount = bookingCounts.completed ?? 0;
  const cancelledCount = (bookingCounts.cancelled ?? 0) + (bookingCounts.refunded ?? 0);

  // Lightweight chart across the 4 real booking lifecycle buckets
  const chartBars = useMemo(() => {
    const raw = [
      { label: "Upcoming", count: upcomingCount, color: "bg-[#126B45]" },
      { label: "Completed", count: completedCount, color: "bg-[#064E3B]" },
      { label: "Cancelled", count: cancelledCount, color: "bg-rose-500" },
      { label: "Hold", count: bookingCounts.awaiting_payment ?? 0, color: "bg-[#F5B700]" },
    ];
    const max = Math.max(1, ...raw.map((r) => r.count));
    return raw.map((r) => ({ ...r, pct: Math.max(6, Math.round((r.count / max) * 100)) }));
  }, [upcomingCount, completedCount, cancelledCount, bookingCounts.awaiting_payment]);

  const businesses = overview?.businesses ?? [];
  const attention = overview?.services_requiring_attention ?? [];
  const avgRating = reviews?.summary.total_reviews
    ? `${reviews.summary.average_rating.toFixed(1)} ★`
    : "No reviews yet";

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Partner Dashboard"
        description={`Welcome back, ${profile.full_name} · Instant booking & Cashfree Sandbox sync`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/qr">
                <QrCode className="size-3.5" />
                Verify QR
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/pricing">
                <IndianRupee className="size-3.5" />
                Update Pricing
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/availability">
                <CalendarClock className="size-3.5" />
                Manage Availability
              </Link>
            </Button>
            <Button variant="primary" size="sm" asChild>
              <Link href="/business/services/new">
                <Plus className="size-3.5" />
                Add Service
              </Link>
            </Button>
          </div>
        }
      />

      {errorMsg && (
        <ErrorState
          title="Could not load dashboard"
          message={errorMsg}
          onRetry={() => void loadData()}
          retrying={loading}
        />
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardStatCard
          label="Total Bookings"
          value={loading ? "—" : bookingTotal}
          hint={`${upcomingCount} upcoming · ${completedCount} completed`}
          icon={<Ticket className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Verified Revenue"
          value={loading ? "—" : formatPaiseToInr(earnings?.total_verified_booking_paise ?? 0)}
          hint={`Commission: ${formatPaiseToInr(earnings?.platform_commission_paise ?? 0)}`}
          icon={<TrendingUp className="size-4" />}
          tone="default"
        />
        <DashboardStatCard
          label="Net Earnings"
          value={loading ? "—" : formatPaiseToInr(earnings?.net_earnings_paise ?? 0)}
          hint={`Eligible: ${formatPaiseToInr(earnings?.eligible_settlement_paise ?? 0)}`}
          icon={<Wallet className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Active Services"
          value={loading ? "—" : overview?.published_services ?? 0}
          hint={`${reviews?.summary.total_reviews ?? 0} reviews · ${avgRating}`}
          icon={<Star className="size-4" />}
          tone="gold"
        />
      </div>

      {/* Secondary Operational Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E4DEC9] bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#5C7065]">Upcoming Trips</p>
          <p className="mt-1 text-lg font-bold text-[#064E3B]">{loading ? "—" : upcomingCount}</p>
        </div>
        <div className="rounded-2xl border border-[#E4DEC9] bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#5C7065]">Completed Services</p>
          <p className="mt-1 text-lg font-bold text-[#172B24]">{loading ? "—" : completedCount}</p>
        </div>
        <div className="rounded-2xl border border-[#E4DEC9] bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#5C7065]">Cancelled / Refunded</p>
          <p className="mt-1 text-lg font-bold text-rose-700">{loading ? "—" : cancelledCount}</p>
        </div>
        <div className="rounded-2xl border border-[#E4DEC9] bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#5C7065]">Customer Rating</p>
          <p className="mt-1 text-lg font-bold text-[#172B24]">{loading ? "—" : avgRating}</p>
        </div>
      </div>

      {/* Recent Bookings & Lightweight Activity Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <DashboardPanel
          title="Recent Bookings & Orders"
          description="Automatically confirmed after verified Cashfree payment"
          actions={
            <Link href="/business/bookings" className="text-xs font-semibold text-[#126B45] hover:underline">
              View All Bookings
            </Link>
          }
          className="lg:col-span-8"
          contentClassName="p-0"
        >
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-[#5C7065]">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading recent bookings...
            </div>
          ) : bookings.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No bookings yet"
                description="Confirmed tourist bookings will appear here automatically."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#EDE8D8]">
              {bookings.slice(0, 5).map((bk) => (
                <div key={bk.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#064E3B]">{bk.booking_ref}</span>
                      <Badge variant={bk.status === "confirmed" || bk.status === "completed" ? "forest" : "neutral"}>
                        {bk.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate font-semibold text-[#172B24]">
                      {bk.service_title || "Service"} · {bk.tourist_name || "Guest"}
                    </p>
                    <p className="text-[11px] text-[#5C7065]">
                      {bk.service_start_date} · {bk.guest_count} guest(s)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#172B24]">{formatPaiseToInr(bk.total_paise)}</p>
                    <p className="text-[11px] text-[#126B45]">
                      Net {formatPaiseToInr(bk.business_earnings_paise)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel
          title="Booking Distribution"
          description="Live status mix from your bookings"
          className="lg:col-span-4"
        >
          <div className="space-y-3 pt-1">
            {chartBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#35473E]">{bar.label}</span>
                  <span className="font-semibold text-[#172B24]">{bar.count}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FAF7F0]">
                  <div
                    className={`h-full rounded-full ${bar.color} transition-all`}
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </DashboardPanel>
      </div>

      {/* Businesses, Service Attention & Notifications */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <DashboardPanel
          title={`My Businesses (${businesses.length})`}
          actions={
            <Link href="/business/businesses" className="text-xs font-semibold text-[#126B45] hover:underline">
              Manage Profile
            </Link>
          }
          className="lg:col-span-7"
          contentClassName="p-0"
        >
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-[#5C7065]">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading businesses...
            </div>
          ) : businesses.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No businesses registered yet"
                description="Create your business application to unlock service publishing."
                actionLabel="Register Business"
                onAction={() => {
                  window.location.href = "/business/register";
                }}
              />
            </div>
          ) : (
            <div className="divide-y divide-[#EDE8D8]">
              {businesses.map((biz) => (
                <div key={biz.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#064E3B]">
                        {biz.registration_ref}
                      </span>
                      <BusinessStatusBadge status={biz.application_status} />
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-[#172B24]">
                      {biz.business_name}
                    </p>
                    <p className="text-[11px] text-[#5C7065]">
                      {[biz.locality, biz.district_name].filter(Boolean).join(", ") || "Karnataka"} ·{" "}
                      {biz.contact_phone || "No public phone set"}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/business/businesses/${biz.id}`}>
                      Open
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DashboardPanel>

        <div className="space-y-5 lg:col-span-5">
          {attention.length > 0 && (
            <DashboardPanel title={`Services Requiring Setup (${attention.length})`} contentClassName="p-0">
              <div className="divide-y divide-[#EDE8D8]">
                {attention.map((svc) => (
                  <div key={svc.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#172B24]">{svc.title}</p>
                      <p className="truncate text-[11px] text-amber-800">{svc.attention_reason}</p>
                    </div>
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={`/business/services/${svc.id}`}>Edit</Link>
                    </Button>
                  </div>
                ))}
              </div>
            </DashboardPanel>
          )}

          <DashboardPanel
            title="Recent Notifications"
            actions={
              <Link href="/business/notifications" className="text-xs font-semibold text-[#126B45] hover:underline">
                View All
              </Link>
            }
            contentClassName="p-0"
          >
            {notifications.length === 0 ? (
              <div className="p-4 text-xs text-[#5C7065]">
                <span className="inline-flex items-center gap-1.5">
                  <Bell className="size-3.5 text-[#126B45]" />
                  No recent alerts.
                </span>
              </div>
            ) : (
              <div className="divide-y divide-[#EDE8D8]">
                {notifications.slice(0, 4).map((note) => (
                  <div key={note.id} className="flex items-start justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#172B24]">{note.title}</p>
                      <p className="line-clamp-2 text-[11px] text-[#5C7065]">{note.body}</p>
                    </div>
                    {!note.is_read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(note.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E4DEC9] px-2 py-1 text-[10px] font-semibold text-[#064E3B] hover:bg-[#FAF7F0]"
                      >
                        <Check className="size-3" />
                        Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>
        </div>
      </div>

      {/* Verification Quick Icons Reference */}
      <div className="hidden" aria-hidden="true">
        <Store />
        <Package />
        <BadgeCheck />
        <CheckCircle2 />
        <XCircle />
        <AlertTriangle />
      </div>
    </div>
  );
}

export default function BusinessDashboardPage() {
  const [unreadCount, setUnreadCount] = useState<number | undefined>(undefined);
  return (
    <BusinessGuardShell breadcrumbs={[{ label: "Dashboard" }]} unreadCount={unreadCount}>
      {(ctx) => <BusinessOverviewContent {...ctx} onUnreadChange={setUnreadCount} />}
    </BusinessGuardShell>
  );
}
