import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, Clock, Info, MapPin } from "lucide-react";

import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatEventDateAsiaKolkata } from "@/lib/i18n";
import { getPublicEventDetail } from "@/services/public.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventDetail(slug);
  if (!event) return { title: "Event Not Found" };
  return {
    title: `${event.title} — Karnataka Cultural Event`,
    description: event.description.slice(0, 155),
    alternates: { canonical: `/events/${event.slug}` },
  };
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getPublicEventDetail(slug);
  if (!event) notFound();

  const dateDisplay = formatEventDateAsiaKolkata(
    event.start_date,
    event.dates_confirmed,
    event.date_note
  );

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Events", href: "/events" },
            { label: event.title },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {event.image_url && (
              <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-muted">
                <Image
                  src={event.image_url}
                  alt={event.title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 66vw"
                  className="object-cover"
                />
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="sunset" className="capitalize">
                  {event.event_type.replace("_", " ")}
                </Badge>
                <Badge variant={event.dates_confirmed ? "forest" : "gold"}>
                  {event.dates_confirmed ? "Confirmed Schedule" : "Dates TBA"}
                </Badge>
              </div>
              <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                {event.title}
              </h1>
              {event.title_kn && (
                <p lang="kn" className="font-kannada text-lg font-semibold text-forest">
                  {event.title_kn}
                </p>
              )}
            </div>

            <Card>
              <CardHeader>
                <CardTitle>About This Event</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm leading-relaxed text-secondary-ink">
                <p>{event.description}</p>
                {event.description_kn && (
                  <p lang="kn" className="font-kannada text-ink">
                    {event.description_kn}
                  </p>
                )}
                {event.source_reference && (
                  <p className="text-xs text-secondary-ink/80">
                    Official / Cultural Source: {event.source_reference}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Schedule & Venue</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 size-4 shrink-0 text-forest" />
                  <div>
                    <p className="font-semibold text-ink">Dates (Asia/Kolkata)</p>
                    <p className="text-secondary-ink">{dateDisplay}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-sunset" />
                  <div>
                    <p className="font-semibold text-ink">Venue</p>
                    <p className="text-secondary-ink">
                      {event.venue}
                      {event.district_name ? `, ${event.district_name}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 size-4 shrink-0 text-coastal" />
                  <div>
                    <p className="font-semibold text-ink">Time Zone</p>
                    <p className="text-secondary-ink">IST (Asia/Kolkata)</p>
                  </div>
                </div>

                <div className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-xs text-ink">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Info className="size-3.5 text-forest" />
                    Event Ticketing Status
                  </p>
                  <p className="mt-1 text-secondary-ink">
                    Event ticket booking and QR passes will become available in Phase 7.
                  </p>
                </div>

                {event.district_slug && (
                  <Button variant="secondary" className="w-full" asChild>
                    <Link href={`/districts/${event.district_slug}`}>
                      Explore {event.district_name} District
                    </Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
      </Container>
    </div>
  );
}
