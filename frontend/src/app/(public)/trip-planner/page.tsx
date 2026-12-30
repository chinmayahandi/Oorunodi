import type { Metadata } from "next";
import { Suspense } from "react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { TripPlannerWorkspace } from "@/components/trip/TripPlannerWorkspace";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { getPublicDistricts } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Karnataka Trip Planner",
  description:
    "Plan day-by-day Karnataka itineraries from verified destinations, attractions, distances, opening hours, and bookable local services.",
  alternates: { canonical: "/trip-planner" },
};

export const revalidate = 600;

export default async function TripPlannerPage() {
  const districtsData = await getPublicDistricts({ page_size: 40, sort: "alpha_asc" });
  const districts = districtsData?.items ?? [];

  return (
    <div className="py-6 sm:py-12">
      <Container className="space-y-6 sm:space-y-8">
        <div className="space-y-3">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Explore", href: "/explore" },
              { label: "Trip Planner" },
            ]}
          />
          <SectionHeading
            eyebrow="Verified Route & Service Planner"
            title="Karnataka Trip Planner"
            description="Generate realistic day-by-day routes using verified attractions, coordinates, visiting hours, and live available local stays, guides, and transport."
          />
        </div>

        <Suspense fallback={<div className="rounded-2xl border bg-white p-6 text-sm text-[#64748B]">Loading trip planner...</div>}>
          <TripPlannerWorkspace districts={districts} />
        </Suspense>
      </Container>
    </div>
  );
}
