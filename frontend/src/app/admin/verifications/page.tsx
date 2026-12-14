"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, RefreshCw, Search } from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { BusinessStatusBadge } from "@/components/business/BusinessStatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchAdminBusinesses } from "@/services/admin.service";
import { fetchAllDistrictOptions, fetchCategoryFormSchemas } from "@/services/business.service";
import type { AdminBusinessApplicationListItem, CategoryFormConfig } from "@/types/api";
import type { PublicDistrictSummary } from "@/types/public";

const QUEUE_TABS = [
  { value: "active_queue", label: "Active Queue" },
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under Review" },
  { value: "correction_required", label: "Correction Required" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
] as const;

function AdminVerificationsContent({ accessToken }: AdminSessionContextValue) {
  const [items, setItems] = useState<AdminBusinessApplicationListItem[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [statusFilter, setStatusFilter] = useState<string>("active_queue");
  const [searchTerm, setSearchTerm] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [categories, setCategories] = useState<CategoryFormConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchAllDistrictOptions(), fetchCategoryFormSchemas()])
      .then(([dList, cRes]) => {
        setDistricts(dList);
        setCategories(cRes.data);
      })
      .catch(() => undefined);
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const commonParams = {
      q: searchTerm.trim() || undefined,
      district_id: districtFilter || undefined,
      category_slug: categoryFilter || undefined,
    };
    try {
      const res = await fetchAdminBusinesses(accessToken, {
        ...commonParams,
        status: statusFilter,
        page,
        page_size: 12,
      });
      setItems(res.data.items);
      setStatusCounts(res.data.status_counts ?? {});
      setTotalCount(res.data.total);
      setTotalPages(Math.max(1, res.data.total_pages));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load verification queue.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, statusFilter, searchTerm, districtFilter, categoryFilter, page]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const activeQueueCount = (statusCounts.submitted ?? 0) + (statusCounts.under_review ?? 0);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Business Verification Queue"
        description="Only submitted and reviewed applications appear here. Drafts remain private to owners."
        actions={
          <Button type="button" variant="secondary" size="sm" onClick={loadQueue} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh ({totalCount})
          </Button>
        }
      />

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {QUEUE_TABS.map((tab) => {
          const count =
            tab.value === "active_queue" ? activeQueueCount : statusCounts[tab.value] ?? 0;
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#126B45] bg-[#126B45] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Search & Attribute Filters */}
      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search business name, ON-KA reference, owner, or locality..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by district"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">All Districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </DashboardPanel>

      {errorMsg && <ErrorState title="Could not load applications" message={errorMsg} />}

      {/* Full-Width Professional Data Table */}
      <DashboardPanel contentClassName="p-0">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading verification queue...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching applications"
              description="Adjust your filters or check another status tab."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Business</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-[11px] font-medium text-slate-700 whitespace-nowrap">
                      {item.registration_ref}
                      <span className="ml-1.5 text-slate-400">v{item.current_version}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/verifications/${item.id}`}
                        className="font-semibold text-slate-900 hover:text-[#126B45]"
                      >
                        {item.business_name}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {item.document_count} doc(s) · {item.pending_document_count} pending
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <p className="font-medium text-slate-800">{item.owner_name ?? "Owner"}</p>
                      <p className="text-[11px] text-slate-500">{item.owner_email ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {item.category_names.map((cn) => (
                          <Badge key={cn} variant="neutral" className="text-[10px]">
                            {cn}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {[item.locality, item.district_name].filter(Boolean).join(", ") || "Karnataka"}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {item.submitted_at
                        ? new Date(item.submitted_at).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <BusinessStatusBadge status={item.application_status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button variant="secondary" size="sm" asChild>
                        <Link href={`/admin/verifications/${item.id}`}>Review</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages} ({totalCount} total)
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function AdminVerificationsPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Business Verification" },
      ]}
    >
      {(ctx) => <AdminVerificationsContent {...ctx} />}
    </AdminGuardShell>
  );
}
