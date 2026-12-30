import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { GlobalSearchInput } from "@/components/public/GlobalSearchInput";
import { PaginationLinks } from "@/components/public/TourismCards";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { getPublicDistricts, searchPublicContent } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Search Karnataka Tourism",
  description:
    "Search across Karnataka districts, destinations, verified local businesses, experiences, cultural traditions, and events.",
  alternates: { canonical: "/search" },
};

export const dynamic = "force-dynamic";

const ENTITY_TABS = [
  { value: "", label: "All Results" },
  { value: "district", label: "Districts" },
  { value: "destination", label: "Destinations" },
  { value: "attraction", label: "Attractions" },
  { value: "service", label: "Services" },
  { value: "business", label: "Businesses" },
  { value: "culture", label: "Culture" },
  { value: "event", label: "Events" },
];

export default async function SearchResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const entityType = typeof sp.entity_type === "string" ? sp.entity_type : "";
  const district = typeof sp.district === "string" ? sp.district : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const minPriceInr = typeof sp.min_price === "string" && sp.min_price ? Number(sp.min_price) : undefined;
  const maxPriceInr = typeof sp.max_price === "string" && sp.max_price ? Number(sp.max_price) : undefined;
  const minRating = typeof sp.min_rating === "string" && sp.min_rating ? Number(sp.min_rating) : undefined;
  const availableDate = typeof sp.available_date === "string" ? sp.available_date : "";
  const capacity = typeof sp.capacity === "string" && sp.capacity ? Number(sp.capacity) : undefined;
  const sort = typeof sp.sort === "string" ? sp.sort : "relevance";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [resultsData, districtsData] = await Promise.all([
    searchPublicContent({
      q: q || undefined,
      entity_type: entityType || undefined,
      district: district || undefined,
      category: category || undefined,
      min_price_paise: Number.isFinite(minPriceInr) ? Math.round((minPriceInr ?? 0) * 100) : undefined,
      max_price_paise: Number.isFinite(maxPriceInr) ? Math.round((maxPriceInr ?? 0) * 100) : undefined,
      min_rating: Number.isFinite(minRating) ? minRating : undefined,
      available_date: availableDate || undefined,
      capacity: Number.isFinite(capacity) ? capacity : undefined,
      sort,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page_size: 40, sort: "alpha_asc" }),
  ]);

  const items = resultsData?.items ?? [];
  const meta = resultsData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };
  const districts = districtsData?.items ?? [];

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Search" },
            ]}
          />
          <SectionHeading
            eyebrow="Explore Karnataka"
            title={q ? `Search Results for "${q}"` : "Search OoruNodi"}
            description="Search Karnataka districts, tourist destinations, verified businesses, local experiences, cultural heritage, and events."
          />
        </div>

        <div className="space-y-4 rounded-2xl border border-border bg-white p-4 shadow-xs sm:p-5">
          <GlobalSearchInput
            initialQuery={q}
            placeholder="Search Mysuru, Hampi, Kodagu, Yakshagana, homestay..."
          />

          <div className="flex flex-wrap gap-2">
            {ENTITY_TABS.map((tab) => {
              const active = entityType === tab.value;
              const params = new URLSearchParams();
              if (q) params.set("q", q);
              if (tab.value) params.set("entity_type", tab.value);
              if (district) params.set("district", district);
              if (category) params.set("category", category);
              if (sort) params.set("sort", sort);
              return (
                <Link
                  key={tab.value}
                  href={`/search?${params.toString()}`}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-forest text-white"
                      : "bg-cream text-secondary-ink hover:bg-forest/10 hover:text-forest"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>

          <form method="get" action="/search" className="grid gap-3 pt-1 sm:grid-cols-4">
            <input type="hidden" name="q" value={q} />
            <input type="hidden" name="entity_type" value={entityType} />

            <select
              name="district"
              aria-label="Filter by district"
              defaultValue={district}
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">All Districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              name="category"
              aria-label="Filter by category"
              defaultValue={category}
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">All Service Categories</option>
              {SERVICE_CATEGORIES.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              name="sort"
              aria-label="Sort results"
              defaultValue={sort}
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="alpha_asc">Sort: Alphabetical</option>
            </select>

            <input
              type="number"
              name="min_price"
              min={0}
              placeholder="Min Price (₹)"
              defaultValue={typeof sp.min_price === "string" ? sp.min_price : ""}
              aria-label="Minimum price in INR"
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            />

            <input
              type="number"
              name="max_price"
              min={0}
              placeholder="Max Price (₹)"
              defaultValue={typeof sp.max_price === "string" ? sp.max_price : ""}
              aria-label="Maximum price in INR"
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            />

            <select
              name="min_rating"
              aria-label="Minimum verified rating"
              defaultValue={typeof sp.min_rating === "string" ? sp.min_rating : ""}
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">Any Rating</option>
              <option value="4.5">4.5 ★ & above</option>
              <option value="4">4.0 ★ & above</option>
              <option value="3">3.0 ★ & above</option>
            </select>

            <input
              type="date"
              name="available_date"
              aria-label="Available on date"
              defaultValue={availableDate}
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            />

            <input
              type="number"
              name="capacity"
              min={1}
              max={500}
              placeholder="Guests / Group size"
              defaultValue={typeof sp.capacity === "string" ? sp.capacity : ""}
              aria-label="Minimum guest capacity"
              className="h-10 rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            />

            <Button type="submit" variant="secondary" className="h-10 sm:col-span-2">
              Update Filters
            </Button>
          </form>
        </div>

        <p className="text-xs font-medium text-secondary-ink">
          Showing {items.length} of {meta.total} public matching record
          {meta.total === 1 ? "" : "s"}. Only approved and published public records appear in search.
        </p>

        {items.length > 0 ? (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <Card key={`${item.entity_type}-${item.id}`} className="flex flex-col overflow-hidden">
                  {item.image_url && (
                    <div className="relative aspect-[16/9] w-full bg-muted">
                      <Image
                        src={item.image_url}
                        alt={item.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <CardContent className="flex flex-1 flex-col justify-between gap-3 p-5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="forest" className="capitalize">
                          {item.entity_type}
                        </Badge>
                        {item.district_name && (
                          <span className="inline-flex items-center gap-1 text-xs text-secondary-ink">
                            <MapPin className="size-3" />
                            {item.district_name}
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-bold text-ink">{item.title}</h2>
                      {item.subtitle && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-secondary-ink">
                          {item.subtitle}
                        </p>
                      )}
                    </div>

                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:underline"
                    >
                      Open {item.entity_type}
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
            <PaginationLinks
              page={meta.page}
              totalPages={meta.total_pages}
              basePath="/search"
              queryParams={{
                q,
                entity_type: entityType,
                district,
                category,
                min_price: typeof sp.min_price === "string" ? sp.min_price : "",
                max_price: typeof sp.max_price === "string" ? sp.max_price : "",
                min_rating: typeof sp.min_rating === "string" ? sp.min_rating : "",
                available_date: availableDate,
                capacity: typeof sp.capacity === "string" ? sp.capacity : "",
                sort,
              }}
            />
          </>
        ) : (
          <EmptyState
            title="No public matches found"
            description="Try searching for Mysuru, Hampi, Kodagu, Yakshagana, or browse all districts."
            action={
              <Button variant="secondary" asChild>
                <Link href="/districts">Browse All Districts</Link>
              </Button>
            }
          />
        )}
      </Container>
    </div>
  );
}
