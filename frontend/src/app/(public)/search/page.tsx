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
    "Search across Karnataka districts, destinations, verified local businesses, services, cultural traditions, and events in English and Kannada.",
  alternates: { canonical: "/search" },
};

export const dynamic = "force-dynamic";

const ENTITY_TABS = [
  { value: "", label: "All Results" },
  { value: "district", label: "Districts" },
  { value: "destination", label: "Destinations" },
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
  const sort = typeof sp.sort === "string" ? sp.sort : "relevance";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [resultsData, districtsData] = await Promise.all([
    searchPublicContent({
      q: q || undefined,
      entity_type: entityType || undefined,
      district: district || undefined,
      category: category || undefined,
      sort,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page_size: 40, sort: "name" }),
  ]);

  const items = resultsData?.items ?? [];
  const meta = resultsData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };
  const districts = districtsData?.items ?? [];

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (entityType) params.set("entity_type", entityType);
    if (district) params.set("district", district);
    if (category) params.set("category", category);
    if (sort) params.set("sort", sort);
    params.set("page", String(targetPage));
    return `/search?${params.toString()}`;
  };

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
            eyebrow="Global Tourism Search"
            title={q ? `Search Results for "${q}"` : "Search OoruNodi"}
            titleKn="ಕರ್ನಾಟಕ ಪ್ರವಾಸೋದ್ಯಮ ಹುಡುಕಾಟ"
            description="Search published Karnataka districts, tourist destinations, verified businesses, services, cultural traditions, and events in English or Kannada."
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
              <option value="title">Sort: Alphabetical</option>
            </select>

            <Button type="submit" variant="secondary" className="h-10">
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
                      {item.title_kn && (
                        <p lang="kn" className="font-kannada text-xs font-semibold text-forest">
                          {item.title_kn}
                        </p>
                      )}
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
              buildHref={buildPageHref}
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
