import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PaginationLinks, PublicDestinationCard } from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import {
  getPublicDestinations,
  getPublicDistricts,
  getPublicTaluks,
} from "@/services/public.service";

export const metadata: Metadata = {
  title: "Tourist Destinations in Karnataka",
  description:
    "Search and filter verified Karnataka tourist destinations by district, taluk, and tourism type.",
  alternates: { canonical: "/destinations" },
};

export const dynamic = "force-dynamic";

export default async function DestinationsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const district = typeof sp.district === "string" ? sp.district : "";
  const talukId = typeof sp.taluk_id === "string" ? sp.taluk_id : "";
  const tourismType = typeof sp.tourism_type === "string" ? sp.tourism_type : "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [destData, districtsData, taluks] = await Promise.all([
    getPublicDestinations({
      q: q || undefined,
      district: district || undefined,
      taluk_id: talukId || undefined,
      tourism_type: tourismType || undefined,
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" }),
    getPublicTaluks(district || undefined),
  ]);

  const items = destData?.items ?? [];
  const meta = destData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (district) params.set("district", district);
    if (talukId) params.set("taluk_id", talukId);
    if (tourismType) params.set("tourism_type", tourismType);
    params.set("page", String(targetPage));
    return `/destinations?${params.toString()}`;
  };

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Explore Karnataka", href: "/explore" },
              { label: "Tourist Destinations" },
            ]}
          />
          <SectionHeading
            eyebrow="Verified Places Across Karnataka"
            title="Tourist Destinations"
            titleKn="ಕರ್ನಾಟಕದ ಪ್ರವಾಸಿ ತಾಣಗಳು"
            description="Filter verified destinations by Karnataka district, taluk, and tourism experience type."
          />
        </div>

        <form
          method="GET"
          action="/destinations"
          className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 ooru-card-shadow"
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search Hampi, Mysuru Palace..."
            aria-label="Search destinations"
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
            name="taluk_id"
            defaultValue={talukId}
            aria-label="Filter by taluk"
            className="h-10 rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
          >
            <option value="">All Taluks</option>
            {taluks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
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
            <option value="religious">Religious</option>
            <option value="coastal">Coastal</option>
            <option value="adventure">Adventure</option>
            <option value="rural">Rural</option>
            <option value="cultural">Cultural</option>
          </select>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="md" className="flex-1">
              Filter
            </Button>
            {(q || district || talukId || tourismType) && (
              <Button variant="ghost" size="md" asChild>
                <Link href="/destinations">Reset</Link>
              </Button>
            )}
          </div>
        </form>

        {items.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((dest) => (
                <PublicDestinationCard key={dest.id} destination={dest} />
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
            title="No published destinations matched these filters"
            description="Clear one or more filters to browse all verified Karnataka destinations."
          />
        )}
      </Container>
    </div>
  );
}
