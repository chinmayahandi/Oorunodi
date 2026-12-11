import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PaginationLinks, PublicServiceCard } from "@/components/public/TourismCards";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { CATEGORY_EXPERIENCE_MAP } from "@/constants/category-filters";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import {
  getPublicCategoryDetail,
  getPublicDistricts,
  getPublicServices,
} from "@/services/public.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const fallback = SERVICE_CATEGORIES.find((c) => c.slug === slug);
  const detail = await getPublicCategoryDetail(slug);
  const name = detail?.category.name ?? fallback?.name;
  const description = detail?.category.description ?? fallback?.description;
  if (!name) return { title: "Category Not Found" };
  return {
    title: `${name} in Karnataka`,
    description,
    alternates: { canonical: `/categories/${slug}` },
  };
}

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;

  const fallbackCategory = SERVICE_CATEGORIES.find((c) => c.slug === slug);
  const expConfig = CATEGORY_EXPERIENCE_MAP[slug];
  if (!fallbackCategory && !expConfig) {
    notFound();
  }

  const q = typeof sp.q === "string" ? sp.q : "";
  const district = typeof sp.district === "string" ? sp.district : "";
  const maxPriceInr = typeof sp.max_price === "string" ? sp.max_price : "";
  const difficulty = typeof sp.difficulty === "string" ? sp.difficulty : "";
  const language = typeof sp.language === "string" ? sp.language : "";
  const capacity = typeof sp.capacity === "string" ? sp.capacity : "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [catDetail, filteredServices, districtsData] = await Promise.all([
    getPublicCategoryDetail(slug, { page: 1, page_size: 1 }),
    getPublicServices({
      category: slug,
      q: q || undefined,
      district: district || undefined,
      max_price_paise: maxPriceInr ? Number(maxPriceInr) * 100 : undefined,
      difficulty: difficulty || undefined,
      language: language || undefined,
      capacity: capacity ? Number(capacity) : undefined,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" }),
  ]);

  const catInfo = catDetail?.category ?? {
    id: fallbackCategory!.id,
    slug: fallbackCategory!.slug,
    name: fallbackCategory!.name,
    name_kn: fallbackCategory!.nameKn,
    description: fallbackCategory!.description,
    icon_name: fallbackCategory!.iconName,
    display_order: 1,
    published_service_count: 0,
  };

  const items = filteredServices?.items ?? [];
  const meta = filteredServices?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };

  const buildPageHref = (targetPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (district) p.set("district", district);
    if (maxPriceInr) p.set("max_price", maxPriceInr);
    if (difficulty) p.set("difficulty", difficulty);
    if (language) p.set("language", language);
    if (capacity) p.set("capacity", capacity);
    p.set("page", String(targetPage));
    return `/categories/${slug}?${p.toString()}`;
  };

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Categories", href: "/categories" },
              { label: catInfo.name },
            ]}
          />

          <div className="flex flex-wrap items-start justify-between gap-4">
            <SectionHeading
              eyebrow={`${catInfo.published_service_count} Published Services`}
              title={catInfo.name}
              titleKn={catInfo.name_kn}
              description={catInfo.description}
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/register/business">List {catInfo.name} Service</Link>
            </Button>
          </div>

          {expConfig && (
            <div className="flex flex-wrap gap-2">
              {expConfig.subtypes.map((sub) => (
                <Badge key={sub} variant="neutral">
                  {sub}
                </Badge>
              ))}
            </div>
          )}
        </div>

        {/* Category-Aware Filters */}
        <form
          method="GET"
          action={`/categories/${slug}`}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 ooru-card-shadow"
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={`Search ${catInfo.name.toLowerCase()}...`}
            aria-label={`Search ${catInfo.name}`}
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
            name="max_price"
            defaultValue={maxPriceInr}
            aria-label="Maximum published price"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="">Any Price</option>
            <option value="1500">Up to ₹1,500</option>
            <option value="3500">Up to ₹3,500</option>
            <option value="7500">Up to ₹7,500</option>
          </select>

          {expConfig?.extraFilterField ? (
            <select
              name={expConfig.extraFilterField.param}
              defaultValue={
                expConfig.extraFilterField.param === "difficulty"
                  ? difficulty
                  : expConfig.extraFilterField.param === "language"
                    ? language
                    : capacity
              }
              aria-label={expConfig.extraFilterField.label}
              className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">{expConfig.extraFilterField.label}: Any</option>
              {expConfig.extraFilterField.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <div className="hidden lg:block" />
          )}

          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="md" className="flex-1">
              Apply Filters
            </Button>
            {(q || district || maxPriceInr || difficulty || language || capacity) && (
              <Button variant="ghost" size="md" asChild>
                <Link href={`/categories/${slug}`}>Reset</Link>
              </Button>
            )}
          </div>
        </form>

        {items.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((svc) => (
                <PublicServiceCard key={svc.id} service={svc} />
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
            title={`No published ${catInfo.name.toLowerCase()} listings yet`}
            description="Only services published by verified local businesses appear here. Business verification and service publishing activate in Phases 4 and 5."
          />
        )}
      </Container>
    </div>
  );
}
