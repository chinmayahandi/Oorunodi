"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Calendar, CheckCircle2, Compass, Loader2, MapPin, Phone, Star, Users } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { formatPaiseToInr } from "@/lib/i18n";
import { apiClient } from "@/services/api-client";
import type { PublicAttractionDetail, PublicDestinationDetail, PublicNearbyServiceItem } from "@/types/public";

const CATEGORY_TABS = [
  { slug: "all", label: "All Services" },
  { slug: "accommodation", label: "Stays" },
  { slug: "tourist-guides", label: "Guides" },
  { slug: "cultural-activities", label: "Culture" },
  { slug: "local-food", label: "Food" },
  { slug: "adventure-tourism", label: "Adventure" },
  { slug: "transportation", label: "Transport" },
  { slug: "handicrafts", label: "Crafts" },
  { slug: "rural-tourism", label: "Rural" },
] as const;

interface RelatedServicesDiscoveryProps {
  entityType: "destination" | "attraction";
  slug: string;
  contextTitle: string;
  initialItems: PublicNearbyServiceItem[];
  initialByCategory: Record<string, PublicNearbyServiceItem[]>;
}

export function RelatedServicesDiscovery({
  entityType,
  slug,
  contextTitle,
  initialItems,
  initialByCategory,
}: RelatedServicesDiscoveryProps) {
  const [items, setItems] = useState<PublicNearbyServiceItem[]>(initialItems);
  const [byCategory, setByCategory] =
    useState<Record<string, PublicNearbyServiceItem[]>>(initialByCategory);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [travelers, setTravelers] = useState<string>("2");
  const [loading, setLoading] = useState(false);

  const visibleItems =
    activeCategory === "all" ? items : (byCategory[activeCategory] ?? []);

  async function refreshWithAvailability() {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (startDate) sp.set("start_date", startDate);
      if (endDate) sp.set("end_date", endDate);
      const t = Number(travelers);
      if (Number.isFinite(t) && t >= 1) sp.set("travelers", String(Math.floor(t)));
      const suffix = sp.toString() ? `?${sp.toString()}` : "";
      const path =
        entityType === "attraction"
          ? `/public/attractions/${encodeURIComponent(slug)}${suffix}`
          : `/public/destinations/${encodeURIComponent(slug)}${suffix}`;

      const res = await apiClient.get<PublicAttractionDetail | PublicDestinationDetail>(path, {
        cache: "no-store",
        timeoutMs: 15000,
      });
      setItems(res.data.nearby_service_items ?? []);
      setByCategory(res.data.nearby_services_by_category ?? {});
    } catch {
      // Keep previously loaded items safely
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[#172B24] sm:text-2xl">
              Verified Services Near {contextTitle}
            </h2>
            <p className="text-xs text-[#64748B]">
              Automatically matched by district, destination coverage, distance, and live date availability.
            </p>
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#126B45]">
              <Loader2 className="size-3.5 animate-spin" />
              Checking live availability...
            </span>
          )}
        </div>

        {/* Date & Travelers Availability Checker */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <label className="space-y-1 text-xs font-medium text-[#172B24]">
            <span className="flex items-center gap-1 text-[#64748B]">
              <Calendar className="size-3" /> Check-in / Visit Date
            </span>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#172B24]">
            <span className="flex items-center gap-1 text-[#64748B]">
              <Calendar className="size-3" /> End Date (Optional)
            </span>
            <Input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#172B24]">
            <span className="flex items-center gap-1 text-[#64748B]">
              <Users className="size-3" /> Travelers / Guests
            </span>
            <Input
              type="number"
              min={1}
              max={25}
              value={travelers}
              onChange={(e) => setTravelers(e.target.value)}
            />
          </label>
          <div className="flex items-end">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => void refreshWithAvailability()}
              disabled={loading}
            >
              Check Live Availability
            </Button>
          </div>
        </div>

        {/* 8-Category Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {CATEGORY_TABS.map((cat) => {
            const count =
              cat.slug === "all" ? items.length : (byCategory[cat.slug]?.length ?? 0);
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeCategory === cat.slug
                    ? "bg-[#064E3B] text-white"
                    : "border border-[#E2E8F0] bg-[#FAF7F0] text-[#172B24] hover:border-[#126B45]"
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          title="No verified services matched for this category yet"
          description="Try another service category or adjust travel dates to discover nearby verified partners."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => {
            const svc = item.service;
            const query = new URLSearchParams();
            if (startDate) query.set("date", startDate);
            if (Number(travelers) > 0) query.set("guests", String(Math.floor(Number(travelers))));
            const href = query.toString()
              ? `/services/${svc.slug}?${query.toString()}`
              : `/services/${svc.slug}`;
            const displayPrice = item.quoted_price_paise ?? svc.starting_price_paise;

            return (
              <article
                key={svc.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white transition-shadow hover:shadow-md"
              >
                <Link href={href} className="relative block aspect-[16/10] w-full bg-[#064E3B]/10">
                  {svc.primary_image_url ? (
                    <Image
                      src={optimizeCloudinaryUrl(svc.primary_image_url, 800) ?? svc.primary_image_url}
                      alt={svc.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs font-medium text-[#64748B]">
                      <Compass className="mr-1.5 size-4 text-[#126B45]" />
                      {svc.category_name ?? svc.category_slug}
                    </div>
                  )}
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                    <Badge variant="forest">{svc.category_name ?? svc.category_slug}</Badge>
                    {item.distance_km !== null && (
                      <Badge variant="gold">{item.distance_km.toFixed(1)} km away</Badge>
                    )}
                  </div>
                </Link>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={href}
                        className="line-clamp-1 font-display text-base font-bold text-[#172B24] hover:text-[#126B45]"
                      >
                        {svc.title}
                      </Link>
                      {(svc.average_rating ?? 0) > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[#172B24]">
                          <Star className="size-3.5 fill-[#F5B700] text-[#F5B700]" />
                          {(svc.average_rating ?? 0).toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-[#64748B]">
                      {svc.business_name}
                      {svc.locality ? ` · ${svc.locality}` : ""}
                      {svc.district_name ? `, ${svc.district_name}` : ""}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[#126B45]">
                      <MapPin className="size-3 shrink-0" />
                      {item.match_reason}
                    </p>
                  </div>

                  <div className="space-y-2.5 border-t border-slate-100 pt-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#172B24]">
                        {displayPrice !== null
                          ? `From ${formatPaiseToInr(displayPrice)}`
                          : "View live pricing"}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          item.is_available_for_dates ? "text-[#126B45]" : "text-amber-700"
                        }`}
                      >
                        <CheckCircle2 className="size-3.5" />
                        {item.is_available_for_dates
                          ? item.remaining_capacity !== null
                            ? `${item.remaining_capacity} left`
                            : "Available"
                          : "Check alternate dates"}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="primary" size="sm" className="flex-1" asChild>
                        <Link href={href}>Book Now</Link>
                      </Button>
                      <Button variant="secondary" size="sm" asChild>
                        <Link href={`${href}#contact-business`}>
                          <Phone className="size-3.5" />
                          Details
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
