"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { BusinessGuardShell } from "@/components/business/BusinessGuardShell";
import { BusinessRegistrationWizard } from "@/components/business/BusinessRegistrationWizard";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPrimitives";
import { Button } from "@/components/ui/button";

export default function RegisterBusinessPage() {
  const router = useRouter();
  const [savedId, setSavedId] = useState<string | null>(null);

  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Businesses", href: "/business/businesses" },
        { label: "Register Business" },
      ]}
    >
      {({ accessToken, profile }) => (
        <div className="space-y-5">
          <DashboardPageHeader
            title="Register Business"
            description="Complete business details, Karnataka location, media, and verification documents."
            actions={
              <>
                {savedId && (
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/business/businesses/${savedId}`}>View Saved Record</Link>
                  </Button>
                )}
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/business/businesses">
                    <ArrowLeft className="size-3.5" />
                    My Businesses
                  </Link>
                </Button>
              </>
            }
          />

          <BusinessRegistrationWizard
            accessToken={accessToken}
            defaultContactEmail={profile.email}
            onSaved={(detail) => setSavedId(detail.id)}
            onSubmitted={(detail) => {
              router.push(`/business/businesses/${detail.id}`);
              router.refresh();
            }}
            onCancel={() => router.push("/business/businesses")}
          />
        </div>
      )}
    </BusinessGuardShell>
  );
}
