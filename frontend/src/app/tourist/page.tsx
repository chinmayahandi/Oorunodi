import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function TouristDashboardFoundationPage() {
  return (
    <DashboardShell
      role="tourist"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Tourist Portal" }]}
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <Badge variant="forest">Phase 1 Layout Foundation</Badge>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Tourist Dashboard Shell
          </h1>
          <p className="text-sm text-secondary-ink">
            Responsive sidebar, mobile drawer, header, and breadcrumb foundation for Karnataka
            travelers. Functional modules activate in Phases 2–4.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved Places (Phase 2)</CardTitle>
              <CardDescription>Bookmarks for destinations & stays</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for tourist wishlists once database persistence is connected.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Bookings & Passes (Phase 3)</CardTitle>
              <CardDescription>Reservations & QR confirmations</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for verified booking records and payment receipts.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Smart Trip Planner (Phase 4)</CardTitle>
              <CardDescription>District-by-district itineraries</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for AI-assisted Karnataka travel route generation.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
