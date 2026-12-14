"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Loader2, Search, Sparkles } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { TouristGuardShell } from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { formatPaiseToInr } from "@/lib/i18n";
import { apiClient } from "@/services/api-client";
import { fetchAllDistrictOptions } from "@/services/business.service";
import type {
  PaginatedData,
  PublicDistrictSummary,
  PublicServiceSummary,
} from "@/types/public";

function ExploreServicesContent() {
  const [services, setServices] = useState<PublicServiceSummary[]>([]);
  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [q, setQ] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [districtSlug, setDistrictSlug] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAllDistrictOptions()
      .then(setDistricts)
      .catch(() => undefined);
  }, []);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (categorySlug) sp.set("category", categorySlug);
      if (districtSlug) sp.set("district", districtSlug);
      sp.set("page", String(page));
      sp.set("page_size", "9");
      const res = await apiClient.get<PaginatedData<PublicServiceSummary>>(
        `/public/services?${sp.toString()}`,
        { timeoutMs: 25000 }
      );
      setServices(res.data.items);
      setTotalPages(Math.max(1, res.data.pagination.total_pages));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load published services.");
    } finally {
      setLoading(false);
    }
  }, [q, categorySlug, districtSlug, page]);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Explore Verified Karnataka Services"
        description="Browse published experiences across all 8 verified tourism categories."
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/categories" target="_blank">
              All Categories <ArrowUpRight className="size-3.5" />
            </Link>
          </Button>
        }
      />

      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search stays, guides, food, transport, crafts..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={categorySlug}
            onChange={(e) => {
              setCategorySlug(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 md:col-span-4"
          >
            <option value="">All 8 Tourism Categories</option>
            {SERVICE_CATEGORIES.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
          <select
            value={districtSlug}
            onChange={(e) => {
              setDistrictSlug(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by district"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 md:col-span-3"
          >
            <option value="">All Districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </DashboardPanel>

      {errorMsg && <ErrorState title="Services Load Error" message={errorMsg} />}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading verified tourism services...
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          title="No published services matched"
          description="Try another category or district filter to explore verified Karnataka partners."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="relative aspect-[16/10] w-full bg-slate-100">
                  {svc.primary_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={svc.primary_image_url}
                      alt={svc.title}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-slate-400">
                      <Sparkles className="size-6" />
                    </div>
                  )}
                  <div className="absolute top-2.5 right-2.5">
                    <SaveToggleButton itemType="service" itemId={svc.id} itemTitle={svc.title} />
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between space-y-3 p-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{svc.title}</h3>
                      {svc.business_verified && (
                        <Badge variant="forest" className="shrink-0 text-[10px]">
                          <BadgeCheck className="size-3" />
                          Verified
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {svc.business_name} · {svc.district_name ?? "Karnataka"}
                    </p>
                    {svc.summary && <p className="line-clamp-2 text-slate-600">{svc.summary}</p>}
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <span className="font-bold text-[#126B45]">
                      {formatPaiseToInr(svc.discounted_price_paise ?? svc.starting_price_paise)}
                    </span>
                    <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" asChild>
                      <Link href={`/services/${svc.slug}`}>View Details</Link>
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TouristServicesPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Explore Services" },
      ]}
    >
      {() => <ExploreServicesContent />}
    </TouristGuardShell>
  );
}
