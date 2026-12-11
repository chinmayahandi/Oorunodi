import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PaginationLinks, PublicDistrictCard } from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { getPublicDistricts } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Karnataka Districts Directory",
  description:
    "Search and filter all 31 districts of Karnataka by region, tourism theme, and verified destinations.",
  alternates: { canonical: "/districts" },
};

export const dynamic = "force-dynamic";

export default async function DistrictsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const region = typeof sp.region === "string" ? sp.region : "";
  const tourismType = typeof sp.tourism_type === "string" ? sp.tourism_type : "";
  const sort = typeof sp.sort === "string" ? sp.sort : "featured";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const data = await getPublicDistricts({
    q: q || undefined,
    region: region || undefined,
    tourism_type: tourismType || undefined,
    sort,
    page,
    page_size: 12,
  });

  const items = data?.items ?? [];
  const meta = data?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (region) params.set("region", region);
    if (tourismType) params.set("tourism_type", tourismType);
    if (sort) params.set("sort", sort);
    params.set("page", String(targetPage));
    return `/districts?${params.toString()}`;
  };

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Explore Karnataka", href: "/explore" },
              { label: "All Districts" },
            ]}
          />
          <SectionHeading
            eyebrow="Official Karnataka Master Directory"
            title="Districts of Karnataka"
            titleKn="ಕರ್ನಾಟಕದ ಜಿಲ್ಲೆಗಳ ಕೈಪಿಡಿ"
            description="Browse all 31 Karnataka districts. Hampi is represented as a UNESCO destination within Vijayanagara district."
          />
        </div>

        {/* Filter Form */}
        <form
          method="GET"
          action="/districts"
          className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 ooru-card-shadow"
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search district or Kannada name..."
            aria-label="Search districts"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          />
          <select
            name="region"
            defaultValue={region}
            aria-label="Filter by region"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="">All Regions</option>
            <option value="Old Mysuru">Old Mysuru</option>
            <option value="Kalyana Karnataka">Kalyana Karnataka</option>
            <option value="Kittur Karnataka">Kittur Karnataka</option>
            <option value="Western Ghats">Western Ghats &amp; Malnad</option>
            <option value="Karavali">Karavali Coast</option>
            <option value="Central Karnataka">Central Karnataka</option>
          </select>
          <select
            name="tourism_type"
            defaultValue={tourismType}
            aria-label="Filter by tourism type"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="">All Tourism Types</option>
            <option value="heritage">Heritage</option>
            <option value="nature">Nature</option>
            <option value="coastal">Coastal</option>
            <option value="cultural">Cultural</option>
            <option value="religious">Religious</option>
            <option value="rural">Rural</option>
            <option value="adventure">Adventure</option>
          </select>
          <select
            name="sort"
            defaultValue={sort}
            aria-label="Sort districts"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="featured">Pilot Featured First</option>
            <option value="alpha_asc">Alphabetical (A–Z)</option>
            <option value="alpha_desc">Alphabetical (Z–A)</option>
          </select>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="md" className="flex-1">
              Apply Filters
            </Button>
            {(q || region || tourismType || sort !== "featured") && (
              <Button variant="ghost" size="md" asChild>
                <Link href="/districts">Reset</Link>
              </Button>
            )}
          </div>
        </form>

        {items.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((district) => (
                <PublicDistrictCard key={district.id} district={district} />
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
            title="No Karnataka districts matched your filter"
            description="Try clearing the search query or choosing another Karnataka region."
          />
        )}
      </Container>
    </div>
  );
}
