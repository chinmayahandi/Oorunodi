"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";

import { LoadingScreen } from "@/components/common/LoadingScreen";
import { ProfilePhotoUploader } from "@/components/common/ProfilePhotoUploader";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import { fetchBusinessOnboardingStatus } from "@/services/auth.service";
import type { BusinessOnboardingStatus } from "@/types/api";

export default function BusinessDashboardPage() {
  const router = useRouter();
  const { status, profile, accessToken } = useAuth();
  const [onboarding, setOnboarding] = useState<BusinessOnboardingStatus | null>(null);

  useEffect(() => {
    if (status === "unauthenticated" || status === "unconfigured") {
      router.replace("/login?reason=auth_required&next=/business");
      return;
    }
    if (status === "authenticated" && profile) {
      const primary = resolvePrimaryRole(profile.roles);
      if (!primary) {
        router.replace("/unauthorized?reason=missing_role");
        return;
      }
      if (primary === "admin") {
        router.replace("/admin");
        return;
      }
      if (!profile.roles.includes("business_owner")) {
        router.replace("/unauthorized");
        return;
      }
    }
    if (status === "authenticated" && accessToken && profile?.roles.includes("business_owner")) {
      fetchBusinessOnboardingStatus(accessToken)
        .then((res) => setOnboarding(res.data))
        .catch(() => setOnboarding(null));
    }
  }, [status, profile, accessToken, router]);

  if (
    status === "loading" ||
    !profile ||
    !profile.roles.includes("business_owner") ||
    profile.roles.includes("admin")
  ) {
    return <LoadingScreen fullHeight label="Loading business portal..." />;
  }

  return (
    <DashboardShell
      role="business"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Business Portal" }]}
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sunset">Business Owner Account</Badge>
            <Badge variant="gold">Status: {profile.account_status.replace("_", " ")}</Badge>
          </div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Welcome, {profile.full_name}
          </h1>
          <p className="text-sm text-secondary-ink">
            Email: {profile.email} · Registered Businesses: {onboarding?.total_owned_businesses ?? 0}
          </p>
        </div>

        <section
          id="onboarding"
          className="flex items-start gap-3 rounded-2xl border border-sunset/35 bg-white p-5 ooru-card-shadow"
        >
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sunset/12 text-sunset">
            <AlertCircle className="size-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-ink">Business Onboarding Status</h2>
              <Badge variant="neutral">Pending Verification Setup</Badge>
            </div>
            <p className="text-sm text-secondary-ink">
              Your business owner account is active. Complete business listing setup and
              verification review are required before your business appears in public search.
            </p>
          </div>
        </section>

        <section id="profile">
          <ProfilePhotoUploader />
        </section>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Business Profile &amp; Categories</CardTitle>
              <CardDescription>Location, description &amp; experience categories</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Unverified businesses remain private until approved by an OoruNodi administrator.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Services</CardTitle>
              <CardDescription>Packages, pricing &amp; media gallery</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Publish category-specific stays, tours, cuisine, or craft experiences once verified.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Booking Requests</CardTitle>
              <CardDescription>Traveler reservations &amp; confirmations</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Manage traveler inquiries and booking requests once reservations launch.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
