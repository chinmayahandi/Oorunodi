import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminDashboardFoundationPage() {
  return (
    <DashboardShell
      role="admin"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Administrator Console" }]}
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <Badge variant="coastal">Phase 1 Layout Foundation</Badge>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Administrator Console Shell
          </h1>
          <p className="text-sm text-secondary-ink">
            Governance layout foundation for business verification queues, category standards, and
            platform health monitoring.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Approval Queue (Phase 2)</CardTitle>
              <CardDescription>Review local business registrations</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for verifying Karnataka tourism business partners.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Category Governance (Phase 2)</CardTitle>
              <CardDescription>8 core tourism taxonomies</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for regional tags, districts, and listing policies.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Moderation & Health (Phase 3)</CardTitle>
              <CardDescription>Trust & safety controls</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Reserved for platform audit logs and service health telemetry.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
