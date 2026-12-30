"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Calendar,
  Check,
  ChevronRight,
  Compass,
  Heart,
  Loader2,
  Luggage,
  MapPin,
  Receipt,
  Settings,
  Sparkles,
  Star,
  Store,
  User,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getUserFriendlyErrorMessage } from "@/lib/error-handler";
import { formatPaiseToInr } from "@/lib/i18n";
import { fetchMyBookings } from "@/services/booking.service";
import {
  fetchTouristDashboardOverview,
  markTouristNotificationRead,
} from "@/services/dashboard.service";
import type {
  BookingDetailOut,
  OwnerNotificationRecord,
  TouristDashboardOverviewResponse,
} from "@/types/api";

function formatTripStatus(status: string): {
  label: string;
  variant: "forest" | "gold" | "sunset" | "neutral";
} {
  if (status === "confirmed") return { label: "Confirmed", variant: "forest" };
  if (status === "in_progress") return { label: "In Progress", variant: "forest" };
  if (status === "completed") return { label: "Completed", variant: "neutral" };
  if (status === "awaiting_payment") return { label: "Payment Pending", variant: "gold" };
  if (status === "cancelled" || status === "rejected" || status === "payment_expired") {
    return { label: status === "payment_expired" ? "Expired" : "Cancelled", variant: "sunset" };
  }
  return { label: status.replace(/_/g, " "), variant: "neutral" };
}

function TouristOverviewContent({
  accessToken,
  profile,
  onUnreadChange,
}: TouristSessionContextValue & { onUnreadChange: (count: number) => void }) {
  const [overview, setOverview] = useState<TouristDashboardOverviewResponse | null>(null);
  const [recentTrips, setRecentTrips] = useState<BookingDetailOut[]>([]);
  const [totalTrips, setTotalTrips] = useState(0);
  const [notifications, setNotifications] = useState<OwnerNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ovRes, tripsRes] = await Promise.all([
        fetchTouristDashboardOverview(accessToken),
        fetchMyBookings(accessToken, { status: "all", page: 1, page_size: 3 }).catch(() => null),
      ]);
      setOverview(ovRes.data);
      setNotifications(ovRes.data.recent_notifications);
      onUnreadChange(ovRes.data.unread_notifications ?? 0);
      if (tripsRes) {
        setRecentTrips(tripsRes.data.items);
        setTotalTrips(tripsRes.data.total);
      }
    } catch (err) {
      setErrorMsg(getUserFriendlyErrorMessage(err, "data"));
    } finally {
      setLoading(false);
    }
  }, [accessToken, onUnreadChange]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleMarkRead = async (id: string) => {
    await markTouristNotificationRead(accessToken, id).catch(() => undefined);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await loadOverview();
  };

  const completion = overview?.profile_completion;
  const firstName = profile.full_name.trim().split(/\s+/)[0] || profile.full_name;
  const totalSaved =
    (overview?.saved_destinations_count ?? 0) + (overview?.saved_services_count ?? 0);

  const nextTrip =
    recentTrips.find(
      (t) =>
        t.status === "confirmed" ||
        t.status === "in_progress" ||
        t.status === "awaiting_payment"
    ) ?? recentTrips[0];

  return (
    <div className="space-y-5">
      {/* Compact Personalized Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-[#172B24] sm:text-2xl">
            Welcome, {firstName}
          </h1>
          <p className="text-xs text-[#64748B] sm:text-sm">
            Trips, saved places, and account settings
          </p>
        </div>
        <Button variant="primary" size="sm" asChild className="hidden sm:inline-flex">
          <Link href="/explore">
            <Compass className="size-3.5" />
            Explore
          </Link>
        </Button>
      </div>

      {/* Actionable Compact Profile Completion Reminder */}
      {completion && completion.percentage < 100 && (
        <Link
          href="/tourist/profile"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#126B45]/25 bg-[#EEF5F1] px-3.5 py-2.5 transition-colors hover:border-[#126B45]/50"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#064E3B]">
                Complete profile ({completion.percentage}%)
              </span>
              <span className="truncate text-[11px] text-[#126B45]">
                Add {completion.missing_fields.slice(0, 2).join(", ")}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80">
              <div
                className="h-full rounded-full bg-[#126B45] transition-all"
                style={{ width: `${completion.percentage}%` }}
              />
            </div>
          </div>
          <ChevronRight className="size-4 shrink-0 text-[#126B45]" />
        </Link>
      )}

      {errorMsg && (
        <ErrorState
          title="Could not load account summary"
          message={errorMsg}
          onRetry={() => void loadOverview()}
          retrying={loading}
        />
      )}

      {/* Compact Real-Count Quick Summary Tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link
          href="/tourist/bookings"
          className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs transition-colors hover:border-[#126B45]/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">My Trips</span>
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[#126B45]/10 text-[#126B45]">
              <Luggage className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold text-[#172B24]">
            {loading || errorMsg ? "—" : totalTrips}
          </p>
        </Link>

        <Link
          href="/tourist/saved"
          className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs transition-colors hover:border-[#126B45]/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Saved Items</span>
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[#F5B700]/20 text-amber-800">
              <Heart className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold text-[#172B24]">
            {loading || !overview ? "—" : totalSaved}
          </p>
        </Link>

        <Link
          href="/tourist/payments"
          className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs transition-colors hover:border-[#126B45]/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Payments</span>
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Receipt className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-sm font-semibold text-[#126B45]">Receipts &amp; History</p>
        </Link>

        <Link
          href="/tourist/notifications"
          className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs transition-colors hover:border-[#126B45]/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Alerts</span>
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Bell className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold text-[#172B24]">
            {loading || !overview ? "—" : overview.unread_notifications ?? 0}
          </p>
        </Link>
      </div>

      {/* Recent or Upcoming Trip Highlight */}
      <DashboardPanel
        title="Recent Trip"
        actions={
          <Link href="/tourist/bookings" className="text-xs font-semibold text-[#126B45] hover:underline">
            All trips
          </Link>
        }
      >
        {loading ? (
          <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading your trips...
          </div>
        ) : nextTrip ? (
          (() => {
            const st = formatTripStatus(nextTrip.status);
            return (
              <Link
                href={`/tourist/bookings?booking=${nextTrip.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] p-3.5 transition-colors hover:border-[#126B45]/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#126B45]/10 text-[#126B45]">
                    <Luggage className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#172B24]">
                      {nextTrip.service_title ?? "Booked Experience"}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#64748B]">
                      <Calendar className="size-3 shrink-0" />
                      <span className="truncate">
                        {nextTrip.service_start_date ?? nextTrip.booking_ref}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#126B45]">
                      {formatPaiseToInr(nextTrip.total_paise)}
                    </p>
                    <Badge variant={st.variant} className="mt-0.5 text-[10px]">
                      {st.label}
                    </Badge>
                  </div>
                  <ChevronRight className="size-4 text-[#64748B]" />
                </div>
              </Link>
            );
          })()
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 py-1">
            <p className="text-xs text-[#64748B]">
              No trips yet. Book stays, guides, or local experiences across Karnataka.
            </p>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/explore">
                Explore <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        )}
      </DashboardPanel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Saved Places & Services Preview */}
        <DashboardPanel
          title="Saved Favorites"
          className="lg:col-span-7"
          actions={
            <Link href="/tourist/saved" className="text-xs font-semibold text-[#126B45] hover:underline">
              View all
            </Link>
          }
        >
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading saved items...
            </div>
          ) : (overview?.saved_destinations.length ?? 0) === 0 &&
            (overview?.saved_services.length ?? 0) === 0 ? (
            <EmptyState
              title="No saved items yet"
              description="Tap the heart icon while browsing Karnataka places or services."
              actionLabel="Browse Places"
              onAction={() => {
                window.location.href = "/explore";
              }}
            />
          ) : (
            <div className="space-y-2.5">
              {(overview?.saved_destinations ?? []).slice(0, 3).map((dest) => (
                <Link
                  key={dest.saved_id}
                  href={dest.is_available ? `/destinations/${dest.slug}` : "/tourist/saved"}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs transition-colors hover:border-[#126B45]/35 hover:bg-slate-50/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MapPin className="size-4 shrink-0 text-[#126B45]" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#172B24]">{dest.name}</p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {dest.district_name ?? "Karnataka"} · Place
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </Link>
              ))}
              {(overview?.saved_services ?? []).slice(0, 3).map((svc) => (
                <Link
                  key={svc.saved_id}
                  href={svc.is_available ? `/services/${svc.slug}` : "/tourist/saved"}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs transition-colors hover:border-[#126B45]/35 hover:bg-slate-50/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Sparkles className="size-4 shrink-0 text-amber-700" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#172B24]">{svc.title}</p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {svc.business_name ?? svc.category_name} · Service
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </Link>
              ))}
            </div>
          )}
        </DashboardPanel>

        {/* Account Hub & Recent Alerts */}
        <div className="space-y-5 lg:col-span-5">
          <DashboardPanel title="Account & Settings" contentClassName="divide-y divide-slate-100 p-0">
            {[
              { label: "Profile & Travel Preferences", href: "/tourist/profile", icon: User },
              { label: "My Verified Reviews", href: "/tourist/reviews", icon: Star },
              { label: "My Trip Plans", href: "/tourist/itineraries", icon: Compass },
              { label: "Plan a Karnataka Trip", href: "/trip-planner", icon: MapPin },
              { label: "Payment History & Receipts", href: "/tourist/payments", icon: Receipt },
              { label: "Notifications", href: "/tourist/notifications", icon: Bell },
              { label: "Security & Password", href: "/tourist/settings", icon: Settings },
              { label: "Partner with OoruNodi", href: "/register/business", icon: Store },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <Link
                  key={row.href}
                  href={row.href}
                  className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-[#172B24] transition-colors hover:bg-[#F8FAF9]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="size-4 text-[#126B45]" />
                    <span>{row.label}</span>
                  </span>
                  <ChevronRight className="size-4 text-slate-400" />
                </Link>
              );
            })}
          </DashboardPanel>

          {notifications.length > 0 && (
            <DashboardPanel
              title="Recent Alerts"
              contentClassName="divide-y divide-slate-100 p-0"
              actions={
                <Link
                  href="/tourist/notifications"
                  className="text-xs font-semibold text-[#126B45] hover:underline"
                >
                  All
                </Link>
              }
            >
              {notifications.slice(0, 3).map((notif) => (
                <div
                  key={notif.id}
                  className={`flex items-start justify-between gap-2 px-4 py-3 text-xs ${
                    notif.is_read ? "bg-white" : "bg-[#EEF5F1]/60"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-[#172B24]">{notif.title}</p>
                    <p className="line-clamp-2 text-[11px] text-[#64748B]">{notif.body}</p>
                  </div>
                  {!notif.is_read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(notif.id)}
                      title="Mark as read"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[#126B45] hover:bg-white"
                    >
                      <Check className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </DashboardPanel>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TouristDashboardPage() {
  const [unreadCount, setUnreadCount] = useState(0);

  return (
    <TouristGuardShell
      unreadCount={unreadCount}
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account" },
      ]}
    >
      {(ctx) => <TouristOverviewContent {...ctx} onUnreadChange={setUnreadCount} />}
    </TouristGuardShell>
  );
}
