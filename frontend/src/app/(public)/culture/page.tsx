import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PaginationLinks, PublicCultureCard } from "@/components/public/TourismCards";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicCulture, getPublicDistricts } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Culture, Heritage & Traditional Food of Karnataka",
  description:
    "Explore Karnataka's living traditions, folk arts, historical monuments, silk weaving, handicrafts, and regional cuisine across Northern, Southern, Coastal, and Malnad regions.",
  alternates: { canonical: "/culture" },
};

export const dynamic = "force-dynamic";

const CULTURE_CATEGORIES = [
  { value: "", label: "All Categories" },
  { value: "regional_traditions", label: "Regional Traditions" },
  { value: "folk_dances", label: "Folk Dances" },
  { value: "traditional_music", label: "Traditional Music" },
  { value: "historical_monuments", label: "Historical Monuments" },
  { value: "religious_heritage", label: "Religious Heritage" },
  { value: "festivals", label: "Festivals" },
  { value: "traditional_clothing", label: "Traditional Clothing" },
  { value: "handicrafts", label: "Handicrafts" },
  { value: "local_cuisine", label: "Local Cuisine" },
  { value: "rural_lifestyles", label: "Rural Lifestyles" },
];

const KARNATAKA_REGIONS = [
  {
    name: "Old Mysuru & South",
    value: "Old Mysuru",
    highlight: "Mysuru Dasara, Dollu Kunitha, Channapatna wooden crafts, Mysuru silk, and Ragi Mudde traditions.",
  },
  {
    name: "North & Kalyana Karnataka",
    value: "North Karnataka",
    highlight: "Hampi Vijayanagara stone heritage, Ilkal sarees, Bidriware, and Jolada Rotti cuisine.",
  },
  {
    name: "Coastal Karavali",
    value: "Coastal Karnataka",
    highlight: "Yakshagana night-long theatre, Kambala traditions, temple architecture, and coastal coconut-spice cuisine.",
  },
  {
    name: "Malnad & Kodagu Hills",
    value: "Malnad",
    highlight: "Coffee estate hospitality, Kodava folk traditions, sacred groves, and Western Ghats rural lifestyles.",
  },
];

export default async function CultureAndHeritagePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const region = typeof sp.region === "string" ? sp.region : "";
  const district = typeof sp.district === "string" ? sp.district : "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [cultureData, districtsData] = await Promise.all([
    getPublicCulture({
      q: q || undefined,
      category: category || undefined,
      region: region || undefined,
      district: district || undefined,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page_size: 40, sort: "name" }),
  ]);

  const items = cultureData?.items ?? [];
  const meta = cultureData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };
  const districts = districtsData?.items ?? [];

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (region) params.set("region", region);
    if (district) params.set("district", district);
    params.set("page", String(targetPage));
    return `/culture?${params.toString()}`;
  };

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-10">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Culture & Heritage" },
            ]}
          />
          <SectionHeading
            eyebrow="Living Heritage of Karnataka"
            title="Culture, Heritage & Traditional Food"
            titleKn="ಕರ್ನಾಟಕದ ಸಂಸ್ಕೃತಿ, ಪರಂಪರೆ ಮತ್ತು ಆಹಾರ"
            description="Discover the folk arts, classical monuments, weaving clusters, handicrafts, and culinary traditions across Karnataka's distinct cultural regions."
          />
        </div>

        <section aria-label="Regional cultural diversity" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KARNATAKA_REGIONS.map((reg) => {
            const active = region === reg.value;
            return (
              <Link
                key={reg.value}
                href={`/culture?region=${encodeURIComponent(reg.value)}`}
                className={`rounded-2xl border p-4 transition-colors ${
                  active
                    ? "border-forest bg-forest/5"
                    : "border-border bg-white hover:border-forest/40"
                }`}
              >
                <Badge variant={active ? "forest" : "gold"}>{reg.name}</Badge>
                <p className="mt-2.5 text-xs leading-relaxed text-secondary-ink">{reg.highlight}</p>
              </Link>
            );
          })}
        </section>

        <form
          method="get"
          action="/culture"
          className="grid gap-3 rounded-2xl border border-border bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label htmlFor="culture-q" className="mb-1 block text-xs font-semibold text-ink">
              Keyword
            </label>
            <input
              id="culture-q"
              name="q"
              defaultValue={q}
              placeholder="e.g., Yakshagana, Hampi, Ilkal..."
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="culture-category" className="mb-1 block text-xs font-semibold text-ink">
              Cultural Topic
            </label>
            <select
              id="culture-category"
              name="category"
              defaultValue={category}
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              {CULTURE_CATEGORIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="culture-region" className="mb-1 block text-xs font-semibold text-ink">
              Region
            </label>
            <select
              id="culture-region"
              name="region"
              defaultValue={region}
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">All Regions</option>
              <option value="Old Mysuru">Old Mysuru</option>
              <option value="North Karnataka">North Karnataka</option>
              <option value="Kalyana Karnataka">Kalyana Karnataka</option>
              <option value="Coastal Karnataka">Coastal Karnataka</option>
              <option value="Malnad">Malnad</option>
              <option value="Statewide">Statewide</option>
            </select>
          </div>

          <div>
            <label htmlFor="culture-district" className="mb-1 block text-xs font-semibold text-ink">
              District
            </label>
            <select
              id="culture-district"
              name="district"
              defaultValue={district}
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">All Districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" className="h-10 flex-1">
              Filter
            </Button>
            {(q || category || region || district) && (
              <Button variant="secondary" className="h-10" asChild>
                <Link href="/culture">Reset</Link>
              </Button>
            )}
          </div>
        </form>

        {items.length > 0 ? (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <PublicCultureCard key={item.id} item={item} />
              ))}
            </div>

            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold text-ink">
                Detailed Heritage & Cultural Notes
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {items.map((item) => (
                  <Card key={`detail-${item.id}`} id={item.slug}>
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="forest" className="capitalize">
                          {item.category.replace("_", " ")}
                        </Badge>
                        <Badge variant="gold">{item.region}</Badge>
                      </div>
                      <CardTitle className="mt-1 text-lg">{item.title}</CardTitle>
                      {item.title_kn && (
                        <p lang="kn" className="font-kannada text-xs font-semibold text-forest">
                          {item.title_kn}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm leading-relaxed text-secondary-ink">
                      <p>{item.content}</p>
                      {item.source_reference && (
                        <p className="text-xs text-secondary-ink/80">
                          Reference: {item.source_reference}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>

            <PaginationLinks
              page={meta.page}
              totalPages={meta.total_pages}
              buildHref={buildPageHref}
            />
          </>
        ) : (
          <EmptyState
            title="No cultural highlights matched"
            description="Try clearing a region or topic filter, or explore Karnataka's districts directly."
            action={
              <Button variant="secondary" asChild>
                <Link href="/culture">Show All Cultural Highlights</Link>
              </Button>
            }
          />
        )}
      </Container>
    </div>
  );
}
