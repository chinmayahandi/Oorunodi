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
import { fetchBusinessOnboardingStatus } from "@/services/auth.service";
import type { BusinessOnboardingStatus } from "@/types/api";

export default function BusinessDashboardFoundationPage() {
  const router = useRouter();
  const { status, profile, accessToken } = useAuth();
  const [onboarding, setOnboarding] = useState<BusinessOnboardingStatus | null>(null);

  useEffect(() => {
    if (status === "unauthenticated" || status === "unconfigured") {
      router.replace("/login?reason=auth_required&next=/business");
      return;
    }
    if (status === "authenticated" && profile && !profile.roles.includes("business_owner")) {
      router.replace("/unauthorized");
      return;
    }
    if (status === "authenticated" && accessToken) {
      fetchBusinessOnboardingStatus(accessToken)
        .then((res) => setOnboarding(res.data))
        .catch(() => setOnboarding(null));
    }
  }, [status, profile, accessToken, router]);

  if (status === "loading" || !profile) {
    return <LoadingScreen fullHeight label="Verifying business owner session..." />;
  }

  return (
    <DashboardShell
      role="business"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Business Owner Portal" }]}
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sunset">Business Owner Account</Badge>
            <Badge variant="gold">Account: {profile.account_status}</Badge>
          </div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Welcome, {profile.full_name}
          </h1>
          <p className="text-sm text-secondary-ink">
            Email: {profile.email} · Owned Businesses: {onboarding?.total_owned_businesses ?? 0}
          </p>
        </div>

        {/* Mandatory Phase 2 Onboarding-Required Notice */}
        <div className="flex items-start gap-3 rounded-2xl border border-sunset/35 bg-white p-5 ooru-card-shadow">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sunset/12 text-sunset">
            <AlertCircle className="size-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-ink">Business Onboarding Required</h2>
              <Badge variant="neutral">
                {onboarding?.onboarding_stage ?? "business_profile_required"}
              </Badge>
            </div>
            <p className="text-sm text-secondary-ink">
              {onboarding?.next_phase_notice ??
                "Your business owner account is authenticated, but your business is not yet registered or verified. Detailed business category registration and document verification launch in Phase 4."}
            </p>
          </div>
        </div>

        <ProfilePhotoUploader />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Business Registration (Phase 4)</CardTitle>
              <CardDescription>Profile, address &amp; 8 categories</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Unverified businesses remain excluded from public listings until approved.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Private Verification Docs (Phase 4)</CardTitle>
              <CardDescription>Authenticated Cloudinary storage</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Private document storage policies (`authenticated` delivery) are enforced on the
              backend.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Reservations &amp; Payouts (Phase 3)</CardTitle>
              <CardDescription>Booking approvals &amp; settlements</CardDescription>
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
