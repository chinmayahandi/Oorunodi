import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function BusinessDashboardFoundationPage() {
  return (
    <DashboardShell
      role="business"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Business Owner Portal" }]}
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <Badge variant="sunset">Phase 1 Layout Foundation</Badge>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Business Owner Dashboard Shell
          </h1>
          <p className="text-sm text-secondary-ink">
            Layout foundation for local homestays, guides, artisans, food businesses, and tour
            operators across Karnataka.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Listing Management (Phase 2)</CardTitle>
              <CardDescription>Services across 8 categories</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for creating and updating local tourism service listings.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">KYC Verification (Phase 2)</CardTitle>
              <CardDescription>Document & badge status</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for local business verification and trust badges.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Reservations & Payouts (Phase 3)</CardTitle>
              <CardDescription>Order tracking & settlements</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for Razorpay-backed booking management in Phase 3.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
