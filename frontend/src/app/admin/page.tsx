"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { LoadingScreen } from "@/components/common/LoadingScreen";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import { checkAdminAccess } from "@/services/auth.service";
import type { AdminAccessSummary } from "@/types/api";

export default function AdminDashboardPage() {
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
      const primary = resolvePrimaryRole(profile.roles);
      if (!primary) {
        router.replace("/unauthorized?reason=missing_role");
        return;
      }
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
          router.replace("/admin/login?mfa=required");
        });
    }
  }, [status, profile, accessToken, router]);

  if (status === "loading" || verifying || !adminSummary) {
    return <LoadingScreen fullHeight label="Verifying administrator session..." />;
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
            Signed in as {adminSummary.email} · Authorized platform administrator workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Business Verification</CardTitle>
              <CardDescription>Partner onboarding &amp; approval review</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Only administrator-approved local tourism businesses are permitted to appear in
              public directories and search results.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Destinations &amp; Categories</CardTitle>
              <CardDescription>31 Karnataka districts &amp; 8 experience pillars</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Official Karnataka district hierarchy and eight tourism experience categories are
              active across the public portal.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Governance &amp; Security</CardTitle>
              <CardDescription>MFA-protected administrative access</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Administrative console sessions require active multi-factor verification and are
              logged for accountability.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
