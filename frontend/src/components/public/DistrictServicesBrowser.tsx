"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PublicServiceCard } from "@/components/public/TourismCards";
import type { PublicServiceSummary } from "@/types/public";

const DISTRICT_SERVICE_CATEGORIES: ReadonlyArray<{
  slug: string;
  label: string;
}> = [
  { slug: "accommodation", label: "Stays" },
  { slug: "tourist-guides", label: "Guides" },
  { slug: "cultural-activities", label: "Culture" },
  { slug: "local-food", label: "Food" },
  { slug: "adventure-tourism", label: "Adventure" },
  { slug: "transportation", label: "Transport" },
  { slug: "handicrafts", label: "Crafts" },
  { slug: "rural-tourism", label: "Rural tourism" },
];

interface DistrictServicesBrowserProps {
  districtName: string;
  services: PublicServiceSummary[];
}

export function DistrictServicesBrowser({
  districtName,
  services,
}: DistrictServicesBrowserProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const countsByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cat of DISTRICT_SERVICE_CATEGORIES) {
      counts.set(cat.slug, 0);
    }
    for (const svc of services) {
      counts.set(svc.category_slug, (counts.get(svc.category_slug) ?? 0) + 1);
    }
    return counts;
  }, [services]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((svc) => {
      if (selectedCategory !== "all" && svc.category_slug !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        svc.title,
        svc.summary ?? "",
        svc.business_name ?? "",
        svc.category_name ?? "",
        svc.locality ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [services, selectedCategory, searchQuery]);

  const groupedSections = useMemo(() => {
    if (selectedCategory !== "all") {
      const cat = DISTRICT_SERVICE_CATEGORIES.find((c) => c.slug === selectedCategory);
      return cat ? [{ ...cat, items: filteredServices }] : [];
    }
    return DISTRICT_SERVICE_CATEGORIES.map((cat) => ({
      ...cat,
      items: filteredServices.filter((svc) => svc.category_slug === cat.slug),
    })).filter((group) => group.items.length > 0);
  }, [filteredServices, selectedCategory]);

  if (services.length === 0) {
    return (
      <EmptyState
        title="No local partners are currently available in this district."
        description={`Verified tourism services in ${districtName} will appear here as approved businesses publish offerings.`}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-secondary-ink"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search services in ${districtName}...`}
            aria-label={`Search available services in ${districtName}`}
            className="h-10 w-full rounded-xl border border-border bg-white pr-3.5 pl-10 text-sm text-ink placeholder:text-secondary-ink focus:border-forest focus:outline-none"
          />
        </div>
        <p className="text-xs font-medium text-secondary-ink">
          Showing <strong className="text-ink">{filteredServices.length}</strong> of{" "}
          <strong className="text-ink">{services.length}</strong> verified service
          {services.length === 1 ? "" : "s"}
        </p>
      </div>

      {/* Category Filter Tabs across the 8 Categories */}
      <div
        role="tablist"
        aria-label="Filter district services by category"
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === "all"}
          onClick={() => setSelectedCategory("all")}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
            selectedCategory === "all"
              ? "border-[#0E5B37] bg-[#0E5B37] text-white"
              : "border-border bg-white text-ink hover:border-[#0E5B37]/40 hover:bg-secondary/50"
          }`}
        >
          All Categories
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] ${
              selectedCategory === "all" ? "bg-white/20 text-white" : "bg-muted text-secondary-ink"
            }`}
          >
            {services.length}
          </span>
        </button>

        {DISTRICT_SERVICE_CATEGORIES.map((cat) => {
          const count = countsByCategory.get(cat.slug) ?? 0;
          const active = selectedCategory === cat.slug;
          return (
            <button
              key={cat.slug}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? "border-[#0E5B37] bg-[#0E5B37] text-white"
                  : "border-border bg-white text-ink hover:border-[#0E5B37]/40 hover:bg-secondary/50"
              }`}
            >
              {cat.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? "bg-white/20 text-white" : "bg-muted text-secondary-ink"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Category-Grouped Services */}
      {filteredServices.length > 0 ? (
        <div className="space-y-8">
          {groupedSections.map((group) => (
            <div key={group.slug} className="space-y-4">
              <div className="flex items-center justify-between border-b border-border/70 pb-2">
                <h3 className="font-display text-lg font-bold text-ink">{group.label}</h3>
                <span className="text-xs font-medium text-secondary-ink">
                  {group.items.length} available
                </span>
              </div>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {group.items.map((svc) => (
                  <PublicServiceCard key={svc.id} service={svc} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No matching services in this category"
          description={`No ${
            selectedCategory === "all"
              ? "services"
              : DISTRICT_SERVICE_CATEGORIES.find((c) => c.slug === selectedCategory)?.label ??
                "services"
          } match your current search in ${districtName}.`}
        />
      )}
    </div>
  );
}
