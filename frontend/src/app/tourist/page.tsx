"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { LoadingScreen } from "@/components/common/LoadingScreen";
import { ProfilePhotoUploader } from "@/components/common/ProfilePhotoUploader";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";

export default function TouristDashboardFoundationPage() {
  const router = useRouter();
  const { status, profile } = useAuth();

  useEffect(() => {
    if (status === "unauthenticated" || status === "unconfigured") {
      router.replace("/login?reason=auth_required&next=/tourist");
      return;
    }
    if (status === "authenticated" && profile && !profile.roles.includes("tourist")) {
      router.replace("/unauthorized");
    }
  }, [status, profile, router]);

  if (status === "loading" || !profile) {
    return <LoadingScreen fullHeight label="Verifying tourist session..." />;
  }

  return (
    <DashboardShell
      role="tourist"
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Tourist Portal" }]}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="forest">Authenticated Tourist</Badge>
              <Badge variant="gold">Account: {profile.account_status}</Badge>
            </div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Welcome, {profile.full_name}
            </h1>
            <p className="text-sm text-secondary-ink">
              Email: {profile.email} · Preferred Language:{" "}
              {profile.preferred_language === "kn" ? "ಕನ್ನಡ (kn)" : "English (en)"}
            </p>
          </div>
        </div>

        <ProfilePhotoUploader />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved Places (Phase 6)</CardTitle>
              <CardDescription>Bookmarks for destinations &amp; stays</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Database schema ready (`saved_destinations`, `saved_services`). Full UI launches in
              Phase 6.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Bookings &amp; Passes (Phase 3)</CardTitle>
              <CardDescription>Reservations &amp; QR confirmations</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Booking foundation tables are ready; checkout and Razorpay launch in Phase 3.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Smart Trip Planner (Phase 4+)</CardTitle>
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
