import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Layers, MapPin, ShieldCheck } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "About OoruNodi — Smart Local Tourism Business Portal",
  description:
    "Learn about OoruNodi, Karnataka's Smart Local Tourism Business Portal connecting travelers with destinations, heritage, and verified local tourism providers.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-10">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "About Us" },
            ]}
          />
          <SectionHeading
            eyebrow="Smart Local Tourism Business Portal"
            title="About OoruNodi"
            description="Explore Local. Discover More. OoruNodi connects travelers with authentic Karnataka destinations, regional culture, and verified local tourism businesses."
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Discovering Local Karnataka With Trust</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm leading-relaxed text-secondary-ink">
              <p>
                <strong className="text-ink">OoruNodi</strong> (&ldquo;Explore Your Town&rdquo;)
                brings together Karnataka&apos;s regional homestays, local guides, cultural
                experiences, traditional food, adventure providers, transport services, handicrafts,
                and rural tourism hosts in one trusted marketplace.
              </p>
              <p>
                Travelers often struggle to find verified local operators beyond major cities.
                OoruNodi solves this by organizing every destination by Karnataka&apos;s official
                districts and listing only verified, approved local tourism providers.
              </p>
              <p>
                Whether you are planning a heritage walk in{" "}
                <strong className="text-ink">Hampi (Vijayanagara)</strong>, a royal cultural visit
                in <strong className="text-ink">Mysuru</strong>, or a misty coffee-estate stay in{" "}
                <strong className="text-ink">Kodagu</strong>, OoruNodi helps you discover authentic
                local experiences responsibly.
              </p>
            </CardContent>
          </Card>

          <Card className="border-forest/25 bg-forest/5">
            <CardHeader>
              <CardTitle>Our Commitment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-secondary-ink">
              <p>
                <strong className="text-ink">Verified Providers Only:</strong> Business owners
                undergo verification checks before their listings appear publicly on OoruNodi.
              </p>
              <p>
                <strong className="text-ink">Accurate Regional Information:</strong> Destination
                histories, festival notes, and district guides are maintained using reliable state
                and cultural references.
              </p>
              <p>
                <strong className="text-ink">Empowering Local Communities:</strong> Built to help
                rural hosts, artisans, and regional guides reach travelers directly.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: MapPin,
              title: "31 Karnataka Districts",
              body: "Organized geographically across all districts, taluks, and destinations in Karnataka.",
            },
            {
              icon: Layers,
              title: "8 Experience Categories",
              body: "Accommodation, Tourist Guides, Cultural Activities, Local Food, Adventure, Transport, Handicrafts, and Rural Tourism.",
            },
            {
              icon: ShieldCheck,
              title: "Verified Local Partners",
              body: "Strict verification standards keep unapproved listings out of public search.",
            },
            {
              icon: Compass,
              title: "Living Culture & Festivals",
              body: "Celebrate regional folk arts, culinary heritage, and seasonal utsavas across Karnataka.",
            },
          ].map((item) => (
            <Card key={item.title}>
              <CardContent className="space-y-2 p-5">
                <item.icon className="size-5 text-forest" />
                <h2 className="text-base font-bold text-ink">{item.title}</h2>
                <p className="text-xs leading-relaxed text-secondary-ink">{item.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" asChild>
            <Link href="/destinations">Explore Destinations</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/register/business">List Your Business</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/contact">Contact Us</Link>
          </Button>
        </div>
      </Container>
    </div>
  );
}
