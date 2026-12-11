import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PaginationLinks, PublicEventCard } from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { getPublicDistricts, getPublicEvents } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Festivals & Cultural Events in Karnataka",
  description:
    "Explore verified festivals, cultural utsavas, and heritage celebrations across Karnataka with Asia/Kolkata schedules and transparent TBA date notices.",
  alternates: { canonical: "/events" },
};

export const dynamic = "force-dynamic";

export default async function EventsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const district = typeof sp.district === "string" ? sp.district : "";
  const eventType = typeof sp.event_type === "string" ? sp.event_type : "";
  const timeframe = typeof sp.timeframe === "string" ? sp.timeframe : "all";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const [eventsData, districtsData] = await Promise.all([
    getPublicEvents({
      q: q || undefined,
      district: district || undefined,
      event_type: eventType || undefined,
      timeframe: timeframe || "all",
      page,
      page_size: 12,
    }),
    getPublicDistricts({ page_size: 40, sort: "name" }),
  ]);

  const items = eventsData?.items ?? [];
  const meta = eventsData?.pagination ?? { page: 1, page_size: 12, total: 0, total_pages: 0 };
  const districts = districtsData?.items ?? [];

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (district) params.set("district", district);
    if (eventType) params.set("event_type", eventType);
    if (timeframe) params.set("timeframe", timeframe);
    params.set("page", String(targetPage));
    return `/events?${params.toString()}`;
  };

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Festivals & Events" },
            ]}
          />
          <SectionHeading
            eyebrow="Asia/Kolkata Schedule"
            title="Festivals & Cultural Events"
            titleKn="ಕರ್ನಾಟಕದ ಉತ್ಸವಗಳು ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಕಾರ್ಯಕ್ರಮಗಳು"
            description="Only confirmed event dates are shown as confirmed. Annual festivals awaiting official calendar announcements are transparently marked Dates TBA."
          />
        </div>

        <form
          method="get"
          action="/events"
          className="grid gap-3 rounded-2xl border border-border bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label htmlFor="event-q" className="mb-1 block text-xs font-semibold text-ink">
              Search Event
            </label>
            <input
              id="event-q"
              name="q"
              defaultValue={q}
              placeholder="e.g., Dasara, Hampi Utsav..."
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="event-district" className="mb-1 block text-xs font-semibold text-ink">
              District
            </label>
            <select
              id="event-district"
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

          <div>
            <label htmlFor="event-type" className="mb-1 block text-xs font-semibold text-ink">
              Event Type
            </label>
            <select
              id="event-type"
              name="event_type"
              defaultValue={eventType}
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="">All Types</option>
              <option value="heritage_festival">Heritage Festival</option>
              <option value="cultural_fair">Cultural Fair</option>
              <option value="folk_performance">Folk Performance</option>
              <option value="temple_utsava">Temple Utsava</option>
              <option value="craft_exhibition">Craft Exhibition</option>
              <option value="food_festival">Food Festival</option>
              <option value="nature_festival">Nature Festival</option>
            </select>
          </div>

          <div>
            <label htmlFor="event-timeframe" className="mb-1 block text-xs font-semibold text-ink">
              Schedule View
            </label>
            <select
              id="event-timeframe"
              name="timeframe"
              defaultValue={timeframe}
              className="h-10 w-full rounded-xl border border-border bg-cream/40 px-3 text-sm text-ink"
            >
              <option value="all">All Published Events</option>
              <option value="upcoming">Upcoming Confirmed</option>
              <option value="past">Past Confirmed</option>
              <option value="tba">Dates To Be Announced</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" className="h-10 flex-1">
              Apply
            </Button>
            {(q || district || eventType || timeframe !== "all") && (
              <Button variant="secondary" className="h-10" asChild>
                <Link href="/events">Reset</Link>
              </Button>
            )}
          </div>
        </form>

        {items.length > 0 ? (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {items.map((event) => (
                <PublicEventCard key={event.id} event={event} />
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
            title="No events matched this filter"
            description="Official festival calendars are updated as dates are announced. Reset filters to view all published Karnataka events."
            action={
              <Button variant="secondary" asChild>
                <Link href="/events">View All Events</Link>
              </Button>
            }
          />
        )}
      </Container>
    </div>
  );
}
