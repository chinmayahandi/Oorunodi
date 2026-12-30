"use client";

import { BusinessGuardShell } from "@/components/business/BusinessGuardShell";
import { BusinessPricingAvailabilityWorkspace } from "@/components/business/BusinessMonthlyPricingCalendar";

export default function BusinessPricingPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Dashboard", href: "/business" },
        { label: "Pricing & Availability" },
      ]}
    >
      {({ accessToken }) => (
        <BusinessPricingAvailabilityWorkspace accessToken={accessToken} defaultView="calendar" />
      )}
    </BusinessGuardShell>
  );
}
