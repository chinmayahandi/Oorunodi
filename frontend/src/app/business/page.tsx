"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  Check,
  Clock,
  IndianRupee,
  Loader2,
  Package,
  Plus,
  ShieldCheck,
  Store,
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
import { markOwnerNotificationRead } from "@/services/business.service";
import { fetchBusinessDashboardOverview } from "@/services/dashboard.service";
import type {
  BusinessDashboardOverviewResponse,
  OwnerNotificationRecord,
} from "@/types/api";

function BusinessOverviewContent({
  accessToken,
  profile,
  onUnreadChange,
}: BusinessSessionContextValue & { onUnreadChange: (count: number) => void }) {
  const [overview, setOverview] = useState<BusinessDashboardOverviewResponse | null>(null);
  const [notifications, setNotifications] = useState<OwnerNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchBusinessDashboardOverview(accessToken);
      setOverview(res.data);
      setNotifications(res.data.recent_notifications);
      onUnreadChange(res.data.unread_notifications ?? 0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load business overview.");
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

  const businesses = overview?.businesses ?? [];
  const attention = overview?.services_requiring_attention ?? [];

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Partner Overview"
        description={`Welcome, ${profile.full_name} (${profile.email})`}
        actions={
          <>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/availability">
                <CalendarClock className="size-3.5" />
                Manage Availability
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/services/new">
                <Package className="size-3.5" />
                Add Service
              </Link>
            </Button>
            <Button variant="primary" size="sm" asChild>
              <Link href="/business/register">
                <Plus className="size-3.5" />
                Register Business
              </Link>
            </Button>
          </>
        }
      />

      {errorMsg && <ErrorState title="Could not load dashboard" message={errorMsg} />}

      {/* Business & Service KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardStatCard
          label="Registered Businesses"
          value={loading ? "—" : overview?.registered_businesses ?? 0}
          hint={`${overview?.draft_businesses ?? 0} draft(s) · ${overview?.correction_required_businesses ?? 0} correction(s)`}
          icon={<Store className="size-4" />}
          tone="default"
        />
        <DashboardStatCard
          label="Approved Businesses"
          value={loading ? "—" : overview?.approved_businesses ?? 0}
          hint="Verified & live on OoruNodi"
          icon={<BadgeCheck className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Pending Applications"
          value={loading ? "—" : overview?.pending_applications ?? 0}
          hint={`${overview?.suspended_businesses ?? 0} suspended`}
          icon={<Clock className="size-4" />}
          tone="gold"
        />
        <DashboardStatCard
          label="My Services"
          value={loading ? "—" : overview?.total_services ?? 0}
          hint={`${overview?.published_services ?? 0} published · ${overview?.draft_services ?? 0} draft · ${overview?.unpublished_services ?? 0} unpublished`}
          icon={<Package className="size-4" />}
          tone="forest"
        />
      </div>

      {/* Quick Actions Bar */}
      <DashboardPanel
        title="Quick Partner Actions"
        description="Jump directly to business verification, service pricing, or schedule updates"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Button variant="secondary" size="sm" className="justify-between" asChild>
            <Link href="/business/register">
              <span>Register Business</span>
              <Plus className="size-3.5" />
            </Link>
          </Button>
          <Button variant="secondary" size="sm" className="justify-between" asChild>
            <Link href="/business/services/new">
              <span>Add Service</span>
              <Package className="size-3.5" />
            </Link>
          </Button>
          <Button variant="secondary" size="sm" className="justify-between" asChild>
            <Link href="/business/pricing">
              <span>Manage Pricing (INR)</span>
              <IndianRupee className="size-3.5" />
            </Link>
          </Button>
          <Button variant="secondary" size="sm" className="justify-between" asChild>
            <Link href="/business/verification">
              <span>Verification Status</span>
              <ShieldCheck className="size-3.5" />
            </Link>
          </Button>
        </div>
      </DashboardPanel>

      {/* Attention Required Banner */}
      {(overview?.correction_required_businesses ?? 0) > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F5B700]/45 bg-[#FFF9EF] px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#7A5600]">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>{overview?.correction_required_businesses}</strong> business application(s) require
              corrections before administrator approval.
            </span>
          </div>
          <Button variant="secondary" size="sm" asChild>
            <Link href="/business/verification">Inspect Corrections</Link>
          </Button>
        </div>
      )}

      {/* Services Requiring Attention */}
      {attention.length > 0 && (
        <DashboardPanel
          title={`Services Requiring Attention (${attention.length})`}
          description="Drafts missing pricing/availability or listings paused during moderation"
          contentClassName="p-0"
          actions={
            <Link href="/business/services" className="text-xs font-medium text-[#126B45] hover:underline">
              Manage all services
            </Link>
          }
        >
          <div className="divide-y divide-slate-100">
            {attention.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">{item.title}</p>
                    <Badge
                      variant={item.publication_status === "unpublished" ? "sunset" : "gold"}
                      className="text-[10px] capitalize"
                    >
                      {item.publication_status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {item.business_name} · {item.attention_reason}
                  </p>
                </div>
                <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" asChild>
                  <Link href={`/business/services/${item.id}`}>Fix Service</Link>
                </Button>
              </div>
            ))}
          </div>
        </DashboardPanel>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Owned Businesses Table */}
        <DashboardPanel
          title="My Businesses"
          description="Application references and live verification progress"
          className="lg:col-span-7"
          contentClassName="p-0"
          actions={
            <Link
              href="/business/businesses"
              className="text-xs font-medium text-[#126B45] hover:underline"
            >
              View all
            </Link>
          }
        >
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading registered businesses...
            </div>
          ) : businesses.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No businesses registered yet"
                description="Create your first Karnataka tourism business application to get verified."
                actionLabel="Register Business"
                onAction={() => {
                  window.location.href = "/business/register";
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Business</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businesses.slice(0, 6).map((biz) => {
                    const actionHref =
                      biz.application_status === "draft" ||
                      biz.application_status === "correction_required"
                        ? `/business/businesses/${biz.id}/edit`
                        : `/business/businesses/${biz.id}`;
                    const actionLabel =
                      biz.application_status === "draft"
                        ? "Resume"
                        : biz.application_status === "correction_required"
                          ? "Fix"
                          : "Open";
                    return (
                      <tr key={biz.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{biz.business_name}</p>
                          {biz.locality && (
                            <p className="text-[11px] text-slate-500">{biz.locality}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                          {biz.registration_ref}
                        </td>
                        <td className="px-4 py-3">
                          <BusinessStatusBadge status={biz.application_status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" asChild>
                            <Link href={actionHref}>
                              {actionLabel}
                              <ArrowRight className="size-3" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DashboardPanel>

        {/* Recent Notifications */}
        <DashboardPanel
          title="Recent Notifications"
          description="Application verification & service moderation updates"
          className="lg:col-span-5"
          contentClassName="p-0"
          actions={
            <Link
              href="/business/notifications"
              className="text-xs font-medium text-[#126B45] hover:underline"
            >
              View all
            </Link>
          }
        >
          {loading ? (
            <div className="p-5 text-xs text-slate-500">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              <Bell className="mx-auto mb-2 size-5 text-slate-300" />
              No notifications yet. Verification and service updates will appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.slice(0, 6).map((notif) => (
                <div
                  key={notif.id}
                  className={`flex items-start justify-between gap-2 px-4 py-3 text-xs ${
                    notif.is_read ? "bg-white" : "bg-[#EEF5F1]/60"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      {!notif.is_read && (
                        <span className="size-1.5 shrink-0 rounded-full bg-[#126B45]" />
                      )}
                      <p className="font-semibold text-slate-900">{notif.title}</p>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600">{notif.body}</p>
                  </div>
                  {!notif.is_read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(notif.id)}
                      title="Mark as read"
                      className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-white hover:text-[#126B45]"
                    >
                      <Check className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DashboardPanel>
      </div>
    </div>
  );
}

export default function BusinessDashboardPage() {
  const [unreadCount, setUnreadCount] = useState(0);

  return (
    <BusinessGuardShell
      unreadCount={unreadCount}
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal" },
      ]}
    >
      {(ctx) => <BusinessOverviewContent {...ctx} onUnreadChange={setUnreadCount} />}
    </BusinessGuardShell>
  );
}
