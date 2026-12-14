"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Loader2, RefreshCw, Search } from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { formatPaiseToInr } from "@/lib/i18n";
import { PRICING_UNIT_LABELS, fetchAdminServices } from "@/services/service-management.service";
import type { PricingUnitType, ServiceListItem } from "@/types/api";

const ADMIN_SERVICE_TABS = [
  { value: "", label: "All Services" },
  { value: "published", label: "Published" },
  { value: "unpublished", label: "Unpublished" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
] as const;

function AdminServicesContent({ accessToken }: AdminSessionContextValue) {
  const [items, setItems] = useState<ServiceListItem[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminServices(accessToken, {
        status: statusFilter || undefined,
        category_slug: categoryFilter || undefined,
        q: searchTerm.trim() || undefined,
        page,
        page_size: 12,
      });
      setItems(res.data.items);
      setStatusCounts(res.data.status_counts ?? {});
      setTotalCount(res.data.total);
      setTotalPages(Math.max(1, res.data.total_pages));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load services catalog.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, statusFilter, categoryFilter, searchTerm, page]);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  const totalAll = Object.values(statusCounts).reduce((acc, n) => acc + n, 0);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Services Management & Oversight"
        description="Inspect pricing, availability, and moderate published services across approved businesses."
        actions={
          <Button type="button" variant="secondary" size="sm" onClick={loadServices} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh ({totalCount})
          </Button>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {ADMIN_SERVICE_TABS.map((tab) => {
          const count = tab.value === "" ? totalAll : (statusCounts[tab.value] ?? 0);
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#126B45] bg-[#126B45] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search service title or locality..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">All 8 Categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </DashboardPanel>

      {errorMsg && <ErrorState title="Could not load services" message={errorMsg} />}

      <DashboardPanel contentClassName="p-0">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading services...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching services"
              description="Adjust your search or status filter."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Business &amp; Category</th>
                  <th className="px-4 py-3">INR Rate</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((svc) => {
                  const effective = svc.discounted_price_paise ?? svc.starting_price_paise;
                  const unitLbl = svc.pricing_unit
                    ? (PRICING_UNIT_LABELS[svc.pricing_unit as PricingUnitType] ?? svc.pricing_unit)
                    : "";
                  return (
                    <tr key={svc.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/services/${svc.id}`}
                          className="font-semibold text-slate-900 hover:text-[#126B45]"
                        >
                          {svc.title}
                        </Link>
                        <p className="text-[11px] text-slate-500">
                          {svc.locality || svc.district_name || "Karnataka"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{svc.business_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {svc.category_name} · Biz: {svc.business_verification_status}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {effective !== null && effective !== undefined ? (
                          <span className="font-semibold text-[#126B45]">
                            {formatPaiseToInr(effective)} {unitLbl}
                          </span>
                        ) : (
                          <span className="text-slate-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {svc.availability_summary ?? "Not set"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={svc.publication_status === "published" ? "forest" : "neutral"}>
                          {svc.publication_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="secondary" size="sm" asChild>
                          <Link href={`/admin/services/${svc.id}`}>
                            <Eye className="size-3.5" />
                            Inspect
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

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600">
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
    </div>
  );
}

export default function AdminServicesPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Services Oversight" },
      ]}
    >
      {(ctx) => <AdminServicesContent {...ctx} />}
    </AdminGuardShell>
  );
}
