"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { BusinessRegistrationWizard } from "@/components/business/BusinessRegistrationWizard";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPrimitives";
import { Button } from "@/components/ui/button";
import { fetchOwnedBusinessDetail } from "@/services/business.service";
import type { BusinessOwnerDetail } from "@/types/api";

function EditBusinessContent({
  accessToken,
  profile,
  businessId,
}: BusinessSessionContextValue & { businessId: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<BusinessOwnerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchOwnedBusinessDetail(accessToken, businessId);
      setDetail(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load business draft.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, businessId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading business application for editing...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" size="sm" asChild>
          <Link href="/business/businesses">
            <ArrowLeft className="size-3.5" />
            Back to My Businesses
          </Link>
        </Button>
        <ErrorState
          title="Cannot load application"
          message={errorMsg ?? "Business application not found."}
        />
      </div>
    );
  }

  const canEdit =
    detail.application_status === "draft" ||
    detail.application_status === "correction_required";

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title={
          detail.application_status === "correction_required"
            ? `Correct & Resubmit — ${detail.business_name}`
            : `Edit Draft — ${detail.business_name}`
        }
        description={`Reference ${detail.registration_ref} · v${detail.current_version}`}
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/business/businesses/${detail.id}`}>
              <ArrowLeft className="size-3.5" />
              Back to Details
            </Link>
          </Button>
        }
      />

      {!canEdit ? (
        <ErrorState
          title="Application Locked for Review"
          message={`Applications in '${detail.application_status.replace("_", " ")}' status cannot be edited until an administrator requests updates.`}
        />
      ) : (
        <BusinessRegistrationWizard
          key={detail.id}
          accessToken={accessToken}
          initialBusiness={detail}
          defaultContactEmail={profile.email}
          onSaved={(updated) => setDetail(updated)}
          onSubmitted={(updated) => {
            router.push(`/business/businesses/${updated.id}`);
            router.refresh();
          }}
          onCancel={() => router.push(`/business/businesses/${detail.id}`)}
        />
      )}
    </div>
  );
}

export default function EditBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Businesses", href: "/business/businesses" },
        { label: "Edit Application" },
      ]}
    >
      {(ctx) => <EditBusinessContent {...ctx} businessId={id} />}
    </BusinessGuardShell>
  );
}
