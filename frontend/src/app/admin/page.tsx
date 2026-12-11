"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { LoadingScreen } from "@/components/common/LoadingScreen";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { checkAdminAccess } from "@/services/auth.service";
import type { AdminAccessSummary } from "@/types/api";

export default function AdminDashboardFoundationPage() {
  const router = useRouter();
  const { status, profile, accessToken } = useAuth();
  const [adminSummary, setAdminSummary] = useState<AdminAccessSummary | null>(null);
  const [verifying, setVerifying] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated" || status === "unconfigured") {
      router.replace("/admin/login");
      return;
    }
    if (status === "authenticated" && profile) {
      if (!profile.roles.includes("admin")) {
        router.replace("/unauthorized");
        return;
      }
      if (!accessToken) {
        router.replace("/admin/login");
        return;
      }
      checkAdminAccess(accessToken)
        .then((res) => {
          setAdminSummary(res.data);
          setVerifying(false);
        })
        .catch(() => {
          // Rejects when MFA (aal2) is missing
          router.replace("/admin/login");
        });
    }
  }, [status, profile, accessToken, router]);

  if (status === "loading" || verifying || !adminSummary) {
    return <LoadingScreen fullHeight label="Verifying administrator role & MFA..." />;
  }

  return (
    <DashboardShell
      role="admin"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Administrator Console" }]}
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="coastal">MFA Verified ({adminSummary.aal.toUpperCase()})</Badge>
            <Badge variant="forest">
              <ShieldCheck className="size-3" />
              Administrator
            </Badge>
          </div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Administrator Console — {adminSummary.full_name}
          </h1>
          <p className="text-sm text-secondary-ink">
            Verified session: {adminSummary.email} · Security check logged in{" "}
            <code className="font-mono text-xs">audit_logs</code>.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Approval Queue (Phase 4)</CardTitle>
              <CardDescription>Review local business registrations</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Admin verification review and private document access audit workflows launch in
              Phase 4.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Category Governance</CardTitle>
              <CardDescription>8 approved tourism taxonomies</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              All 8 Karnataka tourism service categories are seeded and enforced by DB constraints.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Security &amp; Audit Logs</CardTitle>
              <CardDescription>Immutable administrative trail</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              RLS-protected <code className="font-mono text-xs">audit_logs</code> table records
              privileged access and media events.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
