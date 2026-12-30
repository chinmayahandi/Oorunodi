"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  Clock,
  FileBarChart2,
  History,
  Layers,
  Loader2,
  Package,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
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
import { useToast } from "@/hooks/use-toast";
import { getUserFriendlyErrorMessage } from "@/lib/error-handler";
import { fetchAdminBusinesses, invalidateAdminPublicCache } from "@/services/admin.service";
import { fetchAdminOverview } from "@/services/dashboard.service";
import type {
  AdminBusinessApplicationListItem,
  AdminOverviewResponse,
} from "@/types/api";

function AdminOverviewContent({ accessToken, adminSummary }: AdminSessionContextValue) {
  const { toast } = useToast();
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [pendingItems, setPendingItems] = useState<AdminBusinessApplicationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [flushingCache, setFlushingCache] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [overviewRes, activeQueueRes] = await Promise.all([
        fetchAdminOverview(accessToken),
        fetchAdminBusinesses(accessToken, { status: "active_queue", page: 1, page_size: 5 }),
      ]);
      setOverview(overviewRes.data);
      setPendingItems(activeQueueRes.data.items);
    } catch (err) {
      setErrorMsg(getUserFriendlyErrorMessage(err, "data"));
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleInvalidateCache = async () => {
    setFlushingCache(true);
    try {
      await invalidateAdminPublicCache(accessToken);
      toast({
        title: "Public lookup cache refreshed",
        description: "Verified directory, districts, and category caches invalidated.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Cache invalidation failed.");
    } finally {
      setFlushingCache(false);
    }
  };

  const maxCatTotal = Math.max(
    1,
    ...(overview?.services_by_category.map((c) => c.total_services) ?? [1])
  );

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Administrator Overview"
        description={`Signed in as ${adminSummary.full_name} (${adminSummary.email})`}
        meta={
          <Badge variant="forest">
            <ShieldCheck className="size-3" />
            MFA Verified ({adminSummary.aal.toUpperCase()})
          </Badge>
        }
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={flushingCache}
              onClick={handleInvalidateCache}
            >
              <RefreshCw className={`size-3.5 ${flushingCache ? "animate-spin" : ""}`} />
              Refresh Cache
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/admin/reports">
                <FileBarChart2 className="size-3.5" />
                Reports
              </Link>
            </Button>
            <Button variant="primary" size="sm" asChild>
              <Link href="/admin/verifications">
                Verification Queue
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      {errorMsg && (
        <ErrorState
          title="Could not load dashboard"
          message={errorMsg}
          onRetry={() => void loadOverview()}
          retrying={loading}
        />
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardStatCard
          label="Registered Tourists"
          value={loading || !overview ? "—" : overview.total_tourists}
          hint={overview ? `${overview.total_business_owners ?? 0} business owner account(s)` : "—"}
          icon={<Users className="size-4" />}
          tone="default"
        />
        <DashboardStatCard
          label="Registered Businesses"
          value={loading || !overview ? "—" : overview.total_businesses}
          hint={
            overview
              ? `${overview.approved_businesses ?? 0} approved · ${overview.draft_businesses ?? 0} draft(s)`
              : "—"
          }
          icon={<Building2 className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Pending Applications"
          value={loading || !overview ? "—" : overview.pending_verification_applications}
          hint={overview ? `${overview.correction_required_applications ?? 0} awaiting owner correction` : "—"}
          icon={<Clock className="size-4" />}
          tone="gold"
        />
        <DashboardStatCard
          label="Services Catalog"
          value={loading || !overview ? "—" : overview.total_services}
          hint={
            overview
              ? `${overview.published_services ?? 0} published · ${overview.unpublished_services ?? 0} unpublished`
              : "—"
          }
          icon={<Package className="size-4" />}
          tone="forest"
        />
      </div>

      {/* Secondary Operational Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardStatCard
          label="Approved Businesses"
          value={loading || !overview ? "—" : overview.approved_businesses}
          hint="Live on public directory"
          icon={<BadgeCheck className="size-4" />}
          tone="forest"
        />
        <DashboardStatCard
          label="Correction Required"
          value={loading || !overview ? "—" : overview.correction_required_applications}
          hint="Returned for partner edits"
          icon={<AlertTriangle className="size-4" />}
          tone="gold"
        />
        <DashboardStatCard
          label="Suspended Businesses"
          value={loading || !overview ? "—" : overview.suspended_businesses}
          hint={overview ? `${overview.rejected_businesses ?? 0} rejected` : "—"}
          icon={<XCircle className="size-4" />}
          tone="sunset"
        />
        <DashboardStatCard
          label="Published Destinations"
          value={loading || !overview ? "—" : overview.published_destinations}
          hint={overview ? `${overview.total_destinations ?? 0} total Karnataka destinations` : "—"}
          icon={<Layers className="size-4" />}
          tone="default"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Pending Verification Queue */}
        <DashboardPanel
          title="Pending Verification Queue"
          description="Submitted and in-review business partner applications"
          className="lg:col-span-7"
          contentClassName="p-0"
          actions={
            <Link
              href="/admin/verifications?status=active_queue"
              className="text-xs font-medium text-[#126B45] hover:underline"
            >
              Open queue
            </Link>
          }
        >
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading verification queue...
            </div>
          ) : pendingItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Queue is clear"
                description="All submitted applications have been reviewed."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Business</th>
                    <th className="px-4 py-2.5">Location</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] font-medium text-[#064E3B]">
                        {item.registration_ref}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{item.business_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.owner_name ?? item.owner_email ?? "Owner"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {item.district_name ?? item.locality ?? "Karnataka"}
                      </td>
                      <td className="px-4 py-3">
                        <BusinessStatusBadge status={item.application_status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" asChild>
                          <Link href={`/admin/verifications/${item.id}`}>Review</Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashboardPanel>

        {/* Quick Actions & Services by Category */}
        <div className="space-y-5 lg:col-span-5">
          <DashboardPanel
            title="Quick Actions"
            description="Jump directly to governance and catalog modules"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button variant="secondary" size="sm" className="justify-between" asChild>
                <Link href="/admin/verifications">
                  <span>Verify Businesses</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
              <Button variant="secondary" size="sm" className="justify-between" asChild>
                <Link href="/admin/tourists">
                  <span>Manage Tourists</span>
                  <Users className="size-3.5" />
                </Link>
              </Button>
              <Button variant="secondary" size="sm" className="justify-between" asChild>
                <Link href="/admin/catalog">
                  <span>Catalog & Regions</span>
                  <Layers className="size-3.5" />
                </Link>
              </Button>
              <Button variant="secondary" size="sm" className="justify-between" asChild>
                <Link href="/admin/audit">
                  <span>Audit Logs</span>
                  <History className="size-3.5" />
                </Link>
              </Button>
            </div>
          </DashboardPanel>

          <DashboardPanel
            title="Services by Category"
            description="Live distribution across Karnataka tourism verticals"
          >
            {loading ? (
              <p className="text-xs text-slate-500">Loading category breakdown...</p>
            ) : (
              <div className="space-y-2.5">
                {(overview?.services_by_category ?? []).map((cat) => {
                  const pct = Math.round((cat.total_services / maxCatTotal) * 100);
                  return (
                    <div key={cat.category_slug} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">{cat.category_name}</span>
                        <span className="text-[11px] text-slate-500">
                          {cat.published_services} published / {cat.total_services} total
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#126B45]"
                          style={{ width: `${cat.total_services > 0 ? Math.max(8, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </DashboardPanel>
        </div>
      </div>

      {/* Recent Platform Activities (Audit Trail) */}
      <DashboardPanel
        title="Recent Platform Activity"
        description="Latest verified administrative and security events"
        contentClassName="p-0"
        actions={
          <Link href="/admin/audit" className="text-xs font-medium text-[#126B45] hover:underline">
            View full audit log
          </Link>
        }
      >
        {loading ? (
          <div className="p-5 text-xs text-slate-500">Loading platform audit log...</div>
        ) : (overview?.recent_activities ?? []).length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No recent audit events recorded.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {(overview?.recent_activities ?? []).map((act) => (
              <div
                key={act.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral" className="font-mono text-[10px]">
                      {act.event_type}
                    </Badge>
                    <span className="font-medium text-slate-800">
                      {act.actor_name ?? act.actor_email ?? "System"}
                    </span>
                    <span className="text-slate-500">
                      on <span className="font-medium text-slate-700">{act.resource_type}</span>
                    </span>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {new Date(act.created_at).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console" },
      ]}
    >
      {(ctx) => <AdminOverviewContent {...ctx} />}
    </AdminGuardShell>
  );
}
