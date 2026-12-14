"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, MapPin, Search } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { TouristGuardShell } from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/services/api-client";
import { fetchAllDistrictOptions } from "@/services/business.service";
import type {
  PaginatedData,
  PublicDestinationSummary,
  PublicDistrictSummary,
} from "@/types/public";

function ExploreDestinationsContent() {
  const [destinations, setDestinations] = useState<PublicDestinationSummary[]>([]);
  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [q, setQ] = useState("");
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

  const loadDestinations = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (districtSlug) sp.set("district", districtSlug);
      sp.set("page", String(page));
      sp.set("page_size", "9");
      const res = await apiClient.get<PaginatedData<PublicDestinationSummary>>(
        `/public/destinations?${sp.toString()}`,
        { timeoutMs: 25000 }
      );
      setDestinations(res.data.items);
      setTotalPages(Math.max(1, res.data.pagination.total_pages));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load destinations.");
    } finally {
      setLoading(false);
    }
  }, [q, districtSlug, page]);

  useEffect(() => {
    void loadDestinations();
  }, [loadDestinations]);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Explore Karnataka Destinations"
        description="Discover curated heritage, nature, coastal, and rural places across Karnataka."
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/map" target="_blank">
              Interactive Map
              <ArrowUpRight className="size-3.5" />
            </Link>
          </Button>
        }
      />

      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search destinations, localities, or highlights..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={districtSlug}
            onChange={(e) => {
              setDistrictSlug(e.target.value);
              setPage(1);
            }}
            aria-label="Filter destinations by district"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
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

      {errorMsg && <ErrorState title="Could not load destinations" message={errorMsg} />}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading destinations...
        </div>
      ) : destinations.length === 0 ? (
        <EmptyState
          title="No destinations matched your filter"
          description="Try clearing the district filter or searching for another place in Karnataka."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((dest) => (
              <Link
                key={dest.id}
                href={`/destinations/${dest.slug}`}
                className="group overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#126B45]/40"
              >
                <div className="relative aspect-[16/10] w-full bg-slate-100">
                  {dest.primary_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={dest.primary_image_url}
                      alt={dest.primary_image_alt ?? dest.name}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-slate-400">
                      <MapPin className="size-6" />
                    </div>
                  )}
                  <div className="absolute top-2.5 right-2.5">
                    <SaveToggleButton
                      itemType="destination"
                      itemId={dest.id}
                      itemTitle={dest.name}
                    />
                  </div>
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 group-hover:text-[#126B45]">
                      {dest.name}
                    </h3>
                    {dest.tourism_types?.[0] && (
                      <Badge variant="neutral" className="shrink-0 capitalize text-[10px]">
                        {dest.tourism_types[0]}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {[dest.locality, dest.district_name].filter(Boolean).join(", ")}
                  </p>
                  {dest.description && (
                    <p className="line-clamp-2 text-xs text-slate-600">{dest.description}</p>
                  )}
                </div>
              </Link>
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
        </>
      )}
    </div>
  );
}

export default function TouristExplorePage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Explore Destinations" },
      ]}
    >
      {() => <ExploreDestinationsContent />}
    </TouristGuardShell>
  );
}
