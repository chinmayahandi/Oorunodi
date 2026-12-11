import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getMapLocations, getPublicDistricts } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Interactive Karnataka Tourism Map",
  description:
    "Explore verified Karnataka tourist destinations and published local businesses on an interactive OpenStreetMap view with accessible directory fallback.",
  alternates: { canonical: "/map" },
};

export const dynamic = "force-dynamic";

export default async function InteractiveMapPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const district = typeof sp.district === "string" ? sp.district : "";

  const [markers, districtsData] = await Promise.all([
    getMapLocations(district || undefined),
    getPublicDistricts({ page_size: 40, sort: "name" }),
  ]);

  const districts = districtsData?.items ?? [];

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Interactive Tourism Map" },
            ]}
          />
          <SectionHeading
            eyebrow="OpenStreetMap & Leaflet"
            title="Interactive Karnataka Tourism Map"
            titleKn="ಕರ್ನಾಟಕ ಪ್ರವಾಸಿ ನಕ್ಷೆ"
            description="View verified destination coordinates and approved local businesses. Advanced route planning and AI itineraries belong to Phase 8."
          />
        </div>

        <form
          method="get"
          action="/map"
          className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4 shadow-xs sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label htmlFor="map-district" className="mb-1 block text-xs font-semibold text-ink">
              Filter Markers by District
            </label>
            <select
              id="map-district"
              name="district"
              defaultValue={district}
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">All Karnataka Districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="primary" className="h-10">
            Update Map
          </Button>
          {district && (
            <Button variant="secondary" className="h-10" asChild>
              <Link href="/map">Show All</Link>
            </Button>
          )}
        </form>

        <TourismMapWrapper markers={markers} heightClass="h-[440px]" />

        <section aria-labelledby="accessible-map-list" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="accessible-map-list" className="font-display text-xl font-bold text-ink">
              Accessible Location Directory ({markers.length})
            </h2>
            <p className="text-xs text-secondary-ink">
              Keyboard and screen-reader friendly list alternative for mapped locations
            </p>
          </div>

          {markers.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {markers.map((marker) => (
                <Card key={`${marker.marker_type}-${marker.id}`}>
                  <CardContent className="flex items-start justify-between gap-3 p-4">
                    <div className="space-y-1">
                      <Badge variant={marker.marker_type === "destination" ? "forest" : "gold"}>
                        {marker.marker_type === "destination" ? "Destination" : "Verified Business"}
                      </Badge>
                      <h3 className="text-sm font-bold text-ink">{marker.title}</h3>
                      {marker.title_kn && (
                        <p lang="kn" className="font-kannada text-xs text-forest">
                          {marker.title_kn}
                        </p>
                      )}
                      <p className="inline-flex items-center gap-1 text-xs text-secondary-ink">
                        <MapPin className="size-3" />
                        {marker.district_name ?? "Karnataka"} ({marker.latitude.toFixed(4)},{" "}
                        {marker.longitude.toFixed(4)})
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={marker.href}>Open</Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="text-sm text-secondary-ink">
              No verified destination or business coordinates matched this district filter yet.
            </p>
          )}
        </section>
      </Container>
    </div>
  );
}
