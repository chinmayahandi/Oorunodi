import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PaginationLinks, PublicBusinessCard } from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { getPublicBusinesses, getPublicDistricts } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Verified Local Tourism Businesses",
  description:
    "Browse verified and published local tourism businesses across Karnataka by district, category, and rating.",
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
  const minRating = typeof sp.min_rating === "string" ? sp.min_rating : "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [bizData, districtsData] = await Promise.all([
    getPublicBusinesses({
      q: q || undefined,
      district: district || undefined,
      category: category || undefined,
      min_rating: minRating ? Number(minRating) : undefined,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" }),
  ]);

  const items = bizData?.items ?? [];
  const meta = bizData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };

  const buildPageHref = (targetPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (district) p.set("district", district);
    if (category) p.set("category", category);
    if (minRating) p.set("min_rating", minRating);
    p.set("page", String(targetPage));
    return `/businesses?${p.toString()}`;
  };

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Local Businesses" }]} />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Approved & Published Only"
              title="Local Tourism Business Directory"
              titleKn="ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳೀಯ ಪ್ರವಾಸಿ ಉದ್ಯಮಗಳು"
              description="Only businesses with approved verification and active publication status appear here. Unverified or draft records remain private."
            />
            <Button variant="primary" size="sm" asChild>
              <Link href="/register/business">Register Your Business</Link>
            </Button>
          </div>
        </div>

        <form
          method="GET"
          action="/businesses"
          className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 ooru-card-shadow"
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search verified businesses..."
            aria-label="Search verified businesses"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          />
          <select
            name="district"
            defaultValue={district}
            aria-label="Filter by district"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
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
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="">All 8 Categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            name="min_rating"
            defaultValue={minRating}
            aria-label="Minimum rating"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="">Any Rating</option>
            <option value="4">4.0+ Stars</option>
            <option value="3">3.0+ Stars</option>
          </select>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="md" className="flex-1">
              Filter
            </Button>
            {(q || district || category || minRating) && (
              <Button variant="ghost" size="md" asChild>
                <Link href="/businesses">Reset</Link>
              </Button>
            )}
          </div>
        </form>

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
              buildHref={buildPageHref}
            />
          </>
        ) : (
          <div className="space-y-4">
            <EmptyState
              title="No approved local businesses published yet"
              description="OoruNodi strictly enforces verification before listing businesses publicly. Business onboarding and administrator approval launch in Phase 4."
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
