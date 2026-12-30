"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Eye,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  PRICING_UNIT_LABELS,
  fetchEligibleServiceContexts,
  fetchMyServices,
  transitionServiceStatus,
} from "@/services/service-management.service";
import type {
  EligibleBusinessCategoryContext,
  PricingUnitType,
  ServiceListItem,
} from "@/types/api";

const STATUS_TABS = [
  { value: "", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
  { value: "unpublished", label: "Unpublished" },
  { value: "archived", label: "Archived" },
] as const;

function ServiceStatusPill({ status }: { status: string }) {
  if (status === "published") return <Badge variant="forest">Published</Badge>;
  if (status === "draft") return <Badge variant="gold">Draft</Badge>;
  if (status === "unpublished") return <Badge variant="coastal">Unpublished</Badge>;
  return <Badge variant="neutral">Archived</Badge>;
}

function MyServicesContent({ accessToken }: BusinessSessionContextValue) {
  const { toast } = useToast();
  const [items, setItems] = useState<ServiceListItem[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [contexts, setContexts] = useState<EligibleBusinessCategoryContext[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [businessFilter, setBusinessFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorServiceId, setErrorServiceId] = useState<string | null>(null);

  useEffect(() => {
    fetchEligibleServiceContexts(accessToken)
      .then((res) => setContexts(res.data))
      .catch(() => undefined);
  }, [accessToken]);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchMyServices(accessToken, {
        business_id: businessFilter || undefined,
        category_slug: categoryFilter || undefined,
        status: statusFilter || undefined,
        q: searchTerm.trim() || undefined,
        page,
        page_size: 12,
      });
      setItems(res.data.items);
      setStatusCounts(res.data.status_counts ?? {});
      setTotalCount(res.data.total);
      setTotalPages(Math.max(1, res.data.total_pages));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your services.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, businessFilter, categoryFilter, statusFilter, searchTerm, page]);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  const handleQuickAction = async (
    svc: ServiceListItem,
    action: "publish" | "unpublish" | "archive" | "restore_draft"
  ) => {
    setActingId(svc.id);
    setErrorMsg(null);
    setErrorServiceId(null);
    try {
      const res = await transitionServiceStatus(accessToken, svc.id, action);
      setItems((prev) => prev.map((it) => (it.id === svc.id ? res.data : it)));
      toast({
        title: "Service updated",
        description: `${res.data.title} is now ${res.data.publication_status}.`,
        variant: "success",
      });
      void loadServices();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update service status.");
      setErrorServiceId(svc.id);
    } finally {
      setActingId(null);
    }
  };

  const totalAll = Object.values(statusCounts).reduce((acc, n) => acc + n, 0);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="My Services"
        description="Manage category-specific services, INR pricing tiers, and Asia/Kolkata availability across your approved businesses."
        actions={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={loadServices} disabled={loading}>
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="primary" size="sm" asChild>
              <Link href="/business/services/new">
                <Plus className="size-3.5" />
                Add Service
              </Link>
            </Button>
          </>
        }
      />

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => {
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

      {/* Filters */}
      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search service title, summary, or locality..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={businessFilter}
            onChange={(e) => {
              setBusinessFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by business"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">All Approved Businesses</option>
            {contexts.map((c) => (
              <option key={c.business_id} value={c.business_id}>
                {c.business_name}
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
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">All Categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </DashboardPanel>

      {errorMsg && (
        <div className="space-y-2">
          <ErrorState title="Service management notice" message={errorMsg} />
          {errorServiceId && (
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" asChild>
                <Link href={`/business/services/${errorServiceId}`}>Open Service Editor</Link>
              </Button>
            </div>
          )}
        </div>
      )}

      <DashboardPanel contentClassName="p-0">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading your services...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No services match your filter"
              description={
                contexts.length > 0
                  ? "Create your first category-specific tourism service under your approved business."
                  : "Once your business and category are approved by an administrator, you can publish services here."
              }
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
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((svc) => {
                  const busy = actingId === svc.id;
                  const effectivePrice = svc.discounted_price_paise ?? svc.starting_price_paise;
                  const unitLabel = svc.pricing_unit
                    ? (PRICING_UNIT_LABELS[svc.pricing_unit as PricingUnitType] ?? svc.pricing_unit)
                    : "";
                  return (
                    <tr key={svc.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {svc.primary_image_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={svc.primary_image_url}
                              alt={svc.title}
                              className="size-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                              <Package className="size-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/business/services/${svc.id}`}
                              className="font-semibold text-slate-900 hover:text-[#126B45]"
                            >
                              {svc.title}
                            </Link>
                            <p className="truncate text-[11px] text-slate-500">
                              {svc.locality || svc.district_name || "Karnataka"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{svc.business_name}</p>
                        <p className="text-[11px] text-slate-500">{svc.category_name}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {effectivePrice !== null && effectivePrice !== undefined ? (
                          <div>
                            <p className="font-semibold text-[#126B45]">
                              {formatPaiseToInr(effectivePrice)}{" "}
                              <span className="font-normal text-slate-500">{unitLabel}</span>
                            </p>
                            {svc.discount_percent > 0 && (
                              <span className="text-[10px] font-semibold text-emerald-700">
                                {svc.discount_percent}% OFF
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {svc.availability_summary ?? "Not configured"}
                      </td>
                      <td className="px-4 py-3">
                        <ServiceStatusPill status={svc.publication_status} />
                        {svc.moderation_reason && (
                          <p className="mt-1 max-w-[180px] truncate text-[10px] text-rose-600">
                            {svc.moderation_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <Button variant="secondary" size="sm" asChild>
                            <Link href={`/business/services/${svc.id}`}>
                              <Pencil className="size-3" />
                              Manage
                            </Link>
                          </Button>
                          {svc.publication_status === "published" && (
                            <>
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={`/services/${svc.slug}`} target="_blank">
                                  <Eye className="size-3.5" />
                                </Link>
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                onClick={() => handleQuickAction(svc, "unpublish")}
                              >
                                Unpublish
                              </Button>
                            </>
                          )}
                          {(svc.publication_status === "draft" ||
                            svc.publication_status === "unpublished") && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={busy}
                              onClick={() => handleQuickAction(svc, "publish")}
                            >
                              <Sparkles className="size-3" />
                              Publish
                            </Button>
                          )}
                          {svc.publication_status !== "archived" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => handleQuickAction(svc, "archive")}
                              aria-label="Archive service"
                            >
                              <Archive className="size-3.5 text-slate-500" />
                            </Button>
                          )}
                        </div>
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
            Showing page {page} of {totalPages} ({totalCount} total services)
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

export default function BusinessMyServicesPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Services" },
      ]}
    >
      {(ctx) => <MyServicesContent {...ctx} />}
    </BusinessGuardShell>
  );
}
