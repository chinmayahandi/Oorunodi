"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { BusinessGuardShell } from "@/components/business/BusinessGuardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPrimitives";
import { ServiceWizard } from "@/components/services/ServiceWizard";
import { Button } from "@/components/ui/button";

export default function NewBusinessServicePage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Services", href: "/business/services" },
        { label: "Add Service" },
      ]}
    >
      {({ accessToken }) => (
        <div className="space-y-5">
          <DashboardPageHeader
            title="Add New Service"
            description="Create a category-specific tourism service with INR pricing, media gallery, and Asia/Kolkata availability."
            actions={
              <Button variant="secondary" size="sm" asChild>
                <Link href="/business/services">
                  <ArrowLeft className="size-3.5" />
                  Back to My Services
                </Link>
              </Button>
            }
          />
          <ServiceWizard accessToken={accessToken} />
        </div>
      )}
    </BusinessGuardShell>
  );
}
