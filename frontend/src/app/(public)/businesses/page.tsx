import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { FilterDrawer } from "@/components/public/FilterDrawer";
import { PaginationLinks, PublicBusinessCard } from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { getPublicBusinesses, getPublicDistricts } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Verified Local Tourism Businesses",
  description:
    "Browse verified local tourism businesses across Karnataka by district and service category.",
  alternates: { canonical: "/businesses" },
};

export const dynamic = "force-dynamic";

export default async function BusinessesDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const district = typeof sp.district === "string" ? sp.district : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [bizData, districtsData] = await Promise.all([
    getPublicBusinesses({
      q: q || undefined,
      district: district || undefined,
      category: category || undefined,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" }),
  ]);

  const items = bizData?.items ?? [];
  const meta = bizData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };
  const activeFilterCount = [q, district, category].filter(Boolean).length;

  return (
    <div className="py-8 sm:py-12">
      <Container className="space-y-6 sm:space-y-8">
        <div className="space-y-3">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Local Businesses" }]} />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Verified Partners"
              title="Local Tourism Businesses"
              description="Discover approved local stays, certified guides, regional eateries, artisans, and rural hospitality operators across Karnataka."
            />
            <Button variant="primary" size="sm" asChild>
              <Link href="/register/business">Register Business</Link>
            </Button>
          </div>
        </div>

        <FilterDrawer
          action="/businesses"
          resetHref="/businesses"
          activeFilterCount={activeFilterCount}
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search verified businesses..."
            aria-label="Search verified businesses"
            className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF9] px-3 text-sm text-[#172B24] md:col-span-4"
          />
          <select
            name="district"
            defaultValue={district}
            aria-label="Filter by district"
            className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF9] px-3 text-sm text-[#172B24] md:col-span-3"
          >
            <option value="">All Districts</option>
            {(districtsData?.items ?? []).map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            name="category"
            defaultValue={category}
            aria-label="Filter by service category"
            className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAF9] px-3 text-sm text-[#172B24] md:col-span-3"
          >
            <option value="">All 8 Categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </FilterDrawer>

        {items.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((biz) => (
                <PublicBusinessCard key={biz.id} business={biz} />
              ))}
            </div>
            <PaginationLinks
              page={meta.page}
              totalPages={meta.total_pages}
              basePath="/businesses"
              queryParams={{ q, district, category }}
            />
          </>
        ) : (
          <div className="space-y-4">
            <EmptyState
              title="No approved local businesses published yet"
              description="OoruNodi strictly verifies local tourism providers before listing them publicly. Partner applications are currently open."
            />
            <div className="flex justify-center">
              <Button variant="primary" size="md" asChild>
                <Link href="/register/business">Create a Business Owner Account</Link>
              </Button>
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
