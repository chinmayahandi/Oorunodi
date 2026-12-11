"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { LoadingScreen } from "@/components/common/LoadingScreen";
import { ProfilePhotoUploader } from "@/components/common/ProfilePhotoUploader";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";

export default function TouristDashboardPage() {
  const router = useRouter();
  const { status, profile } = useAuth();

  useEffect(() => {
    if (status === "unauthenticated" || status === "unconfigured") {
      router.replace("/login?reason=auth_required&next=/tourist");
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
      if (!profile.roles.includes("tourist")) {
        router.replace("/unauthorized");
      }
    }
  }, [status, profile, router]);

  if (status === "loading" || !profile || !profile.roles.includes("tourist") || profile.roles.includes("admin")) {
    return <LoadingScreen fullHeight label="Loading tourist portal..." />;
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
              <Badge variant="forest">Tourist Account</Badge>
              <Badge variant="gold">Status: {profile.account_status.replace("_", " ")}</Badge>
            </div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Welcome, {profile.full_name}
            </h1>
            <p className="text-sm text-secondary-ink">
              Email: {profile.email}
              {profile.phone ? ` · Phone: ${profile.phone}` : ""}
            </p>
          </div>
        </div>

        <section id="profile">
          <ProfilePhotoUploader />
        </section>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved Destinations</CardTitle>
              <CardDescription>Bookmarks for stays &amp; heritage places</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Save favorite Karnataka destinations and experiences to revisit before your trip.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Bookings</CardTitle>
              <CardDescription>Reservations &amp; digital passes</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Online reservations and pass management will appear here once bookings go live.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Notifications &amp; Support</CardTitle>
              <CardDescription>Updates &amp; traveler assistance</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              Track trip updates or reach our support team anytime through the Contact page.
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
