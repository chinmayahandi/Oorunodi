"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, History, Loader2, PauseCircle, RotateCcw } from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  PRICING_UNIT_LABELS,
  fetchAdminServiceDetail,
  moderateAdminService,
} from "@/services/service-management.service";
import type { PricingUnitType, ServiceDetailOut } from "@/types/api";

function AdminServiceInspectContent({
  accessToken,
  serviceId,
}: AdminSessionContextValue & { serviceId: string }) {
  const { toast } = useToast();
  const [service, setService] = useState<ServiceDetailOut | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminServiceDetail(accessToken, serviceId);
      setService(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load service details.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, serviceId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleModerate = async (action: "unpublish" | "restore" | "archive") => {
    if (!service) return;
    if ((action === "unpublish" || action === "archive") && !reason.trim()) {
      setErrorMsg("Provide a moderation reason when unpublishing or archiving a service.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await moderateAdminService(accessToken, service.id, {
        action,
        reason: reason.trim() || undefined,
      });
      setService(res.data);
      setReason("");
      toast({
        title: "Moderation recorded",
        description: `Service status is now ${res.data.publication_status}.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Moderation update failed.");
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading service inspection...
      </div>
    );
  }

  if (!service) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" size="sm" asChild>
          <Link href="/admin/services">
            <ArrowLeft className="size-3.5" />
            Back to Services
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
          <>
            <Badge variant={service.publication_status === "published" ? "forest" : "neutral"}>
              {service.publication_status}
            </Badge>
            <Badge variant="coastal">Business: {service.business_verification_status}</Badge>
            <Badge variant="neutral">Category: {service.category_verification_status}</Badge>
          </>
        }
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/admin/services">
              <ArrowLeft className="size-3.5" />
              Back to Services
            </Link>
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Moderation Notice" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <DashboardPanel title="Service Overview & Category Details">
            <div className="space-y-4 text-xs">
              <p className="leading-relaxed text-slate-700">
                {service.description || service.summary || "No description provided."}
              </p>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.entries(service.category_details).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-slate-50 px-3 py-2">
                    <dt className="text-[11px] font-medium text-slate-500 capitalize">
                      {k.replace(/_/g, " ")}
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-900">
                      {Array.isArray(v) ? v.join(", ") : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </DashboardPanel>

          <DashboardPanel title="Configured INR Pricing & Seasonal Rules">
            <div className="space-y-3 text-xs">
              {service.pricing.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.pricing_label}</p>
                    <p className="text-[11px] text-slate-500">
                      {PRICING_UNIT_LABELS[p.unit_type as PricingUnitType] ?? p.unit_type}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#126B45]">
                      {formatPaiseToInr(p.discounted_amount_paise ?? p.base_amount_paise)}
                    </p>
                    {p.discount_percent > 0 && (
                      <p className="text-[10px] text-emerald-700">
                        Base {formatPaiseToInr(p.base_amount_paise)} ({p.discount_percent}% OFF)
                      </p>
                    )}
                  </div>
                </div>
              ))}
              {service.seasonal_pricing.length > 0 && (
                <div className="pt-2">
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    Seasonal Rates
                  </p>
                  {service.seasonal_pricing.map((sp) => (
                    <div key={sp.id} className="flex justify-between py-1 text-slate-700">
                      <span>
                        {sp.season_name} ({sp.start_date} – {sp.end_date})
                      </span>
                      <span className="font-semibold">
                        {formatPaiseToInr(sp.discounted_amount_paise ?? sp.price_paise)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DashboardPanel>

          <DashboardPanel title="Availability Configuration (Asia/Kolkata)">
            {service.availability_schedule ? (
              <div className="space-y-2 text-xs text-slate-700">
                <p>
                  <strong>Mode:</strong> {service.availability_schedule.availability_mode} ·{" "}
                  <strong>Default Capacity:</strong>{" "}
                  {service.availability_schedule.default_capacity}
                </p>
                <p>
                  <strong>Hours:</strong>{" "}
                  {service.availability_schedule.operating_start_time ?? "08:00"} –{" "}
                  {service.availability_schedule.operating_end_time ?? "20:00"} IST
                </p>
                <p>
                  <strong>Blocked / Override Dates:</strong> {service.date_overrides.length}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No schedule configured yet.</p>
            )}
          </DashboardPanel>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <DashboardPanel title="Service Moderation Controls">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="mod-reason" className="text-xs">
                  Moderation Reason (required to unpublish or archive)
                </Label>
                <Textarea
                  id="mod-reason"
                  rows={3}
                  disabled={acting}
                  placeholder="Reason visible to business owner..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                {service.publication_status === "published" && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={acting}
                    onClick={() => handleModerate("unpublish")}
                  >
                    <PauseCircle className="size-3.5" />
                    Unpublish Service
                  </Button>
                )}
                {service.publication_status !== "archived" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={acting}
                    onClick={() => handleModerate("archive")}
                  >
                    <Archive className="size-3.5" />
                    Archive Service
                  </Button>
                )}
                {(service.publication_status === "unpublished" ||
                  service.publication_status === "archived") && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={acting}
                    onClick={() => handleModerate("restore")}
                  >
                    <RotateCcw className="size-3.5" />
                    Restore Eligibility
                  </Button>
                )}
              </div>
            </div>
          </DashboardPanel>

          <DashboardPanel title={`Moderation Audit Log (${service.moderation_logs.length})`}>
            {service.moderation_logs.length === 0 ? (
              <p className="text-xs text-slate-500">No moderation events recorded.</p>
            ) : (
              <div className="space-y-2.5">
                {service.moderation_logs.map((log) => (
                  <div key={log.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                    <p className="inline-flex items-center gap-1 font-semibold text-slate-900 capitalize">
                      <History className="size-3 text-[#126B45]" />
                      {log.action}: {log.previous_status} &rarr; {log.new_status}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {log.moderator_name ?? "Admin"} ·{" "}
                      {new Date(log.created_at).toLocaleString()}
                    </p>
                    {log.reason && <p className="mt-1 text-[11px] text-slate-700">{log.reason}</p>}
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>
        </div>
      </div>
    </div>
  );
}

export default function AdminServiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Services Oversight", href: "/admin/services" },
        { label: "Service Inspection" },
      ]}
    >
      {(ctx) => <AdminServiceInspectContent {...ctx} serviceId={id} />}
    </AdminGuardShell>
  );
}
