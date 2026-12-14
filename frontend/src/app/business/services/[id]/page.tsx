"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Eye, Loader2 } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPrimitives";
import { ServiceWizard } from "@/components/services/ServiceWizard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchMyServiceDetail } from "@/services/service-management.service";
import type { ServiceDetailOut } from "@/types/api";

function ManageServiceDetailContent({
  accessToken,
  serviceId,
}: BusinessSessionContextValue & { serviceId: string }) {
  const [service, setService] = useState<ServiceDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchMyServiceDetail(accessToken, serviceId);
      setService(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load service.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, serviceId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading service configuration...
      </div>
    );
  }

  if (!service) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" size="sm" asChild>
          <Link href="/business/services">
            <ArrowLeft className="size-3.5" />
            Back to My Services
          </Link>
        </Button>
        <ErrorState
          title="Service unavailable"
          message={errorMsg ?? "Service could not be loaded."}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title={service.title}
        description={`${service.business_name ?? "Business"} · ${service.category_name ?? service.category_slug}`}
        meta={
          <Badge variant={service.publication_status === "published" ? "forest" : "gold"}>
            {service.publication_status}
          </Badge>
        }
        actions={
          <>
            {service.publication_status === "published" && (
              <Button variant="secondary" size="sm" asChild>
                <Link href={`/services/${service.slug}`} target="_blank">
                  <Eye className="size-3.5" />
                  Live Page
                </Link>
              </Button>
            )}
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/services">
                <ArrowLeft className="size-3.5" />
                Back to My Services
              </Link>
            </Button>
          </>
        }
      />

      {service.moderation_reason && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Administrator Moderation Note</p>
            <p className="mt-0.5 text-amber-900">{service.moderation_reason}</p>
          </div>
        </div>
      )}

      <ServiceWizard
        accessToken={accessToken}
        initialService={service}
        initialStep={2}
        onUpdated={setService}
      />
    </div>
  );
}

export default function BusinessServiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Services", href: "/business/services" },
        { label: "Manage Service" },
      ]}
    >
      {(ctx) => <ManageServiceDetailContent {...ctx} serviceId={id} />}
    </BusinessGuardShell>
  );
}
