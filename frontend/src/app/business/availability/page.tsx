"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Loader2, Save } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { ServiceAvailabilityEditor } from "@/components/services/ServiceAvailabilityEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  CATEGORY_DEFAULT_AVAILABILITY_MODE,
  type ServiceAvailabilityPayload,
  fetchMyServiceDetail,
  fetchMyServices,
  updateServiceAvailability,
} from "@/services/service-management.service";
import type { ServiceDetailOut, ServiceListItem } from "@/types/api";

function BusinessAvailabilityContent({ accessToken }: BusinessSessionContextValue) {
  const { toast } = useToast();
  const [services, setServices] = useState<ServiceListItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [detail, setDetail] = useState<ServiceDetailOut | null>(null);
  const [availability, setAvailability] = useState<ServiceAvailabilityPayload>({
    availability_mode: "scheduled_sessions",
    timezone: "Asia/Kolkata",
    default_capacity: 10,
    available_weekdays: [1, 2, 3, 4, 5, 6, 7],
    operating_start_time: "09:00",
    operating_end_time: "18:00",
    is_temporarily_unavailable: false,
    unavailability_reason: null,
    time_slots: [],
    date_overrides: [],
  });

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadServicesList = useCallback(async () => {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const res = await fetchMyServices(accessToken, { page: 1, page_size: 50 });
      const activeList = res.data.items.filter((s) => s.publication_status !== "archived");
      setServices(activeList);
      if (activeList.length > 0 && !selectedServiceId) {
        setSelectedServiceId(activeList[0]!.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your services.");
    } finally {
      setLoadingList(false);
    }
  }, [accessToken, selectedServiceId]);

  useEffect(() => {
    void loadServicesList();
  }, [loadServicesList]);

  useEffect(() => {
    if (!selectedServiceId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    setErrorMsg(null);
    fetchMyServiceDetail(accessToken, selectedServiceId)
      .then((res) => {
        if (!active) return;
        const d = res.data;
        setDetail(d);
        const sched = d.availability_schedule;
        setAvailability({
          availability_mode:
            sched?.availability_mode ??
            CATEGORY_DEFAULT_AVAILABILITY_MODE[d.category_slug] ??
            "scheduled_sessions",
          timezone: "Asia/Kolkata",
          default_capacity: sched?.default_capacity ?? 10,
          available_weekdays: sched?.available_weekdays ?? [1, 2, 3, 4, 5, 6, 7],
          operating_start_time: sched?.operating_start_time ?? "09:00",
          operating_end_time: sched?.operating_end_time ?? "18:00",
          is_temporarily_unavailable: sched?.is_temporarily_unavailable ?? false,
          unavailability_reason: sched?.unavailability_reason ?? null,
          time_slots: (sched?.time_slots ?? []).map((t) => ({
            slot_label: t.slot_label,
            start_time: t.start_time,
            end_time: t.end_time,
            capacity: t.capacity,
          })),
          date_overrides: d.date_overrides.map((o) => ({
            available_date: o.available_date,
            total_capacity: o.total_capacity,
            is_blocked: o.is_blocked,
            start_time: o.start_time ?? null,
            end_time: o.end_time ?? null,
            notes: o.notes ?? "",
          })),
        });
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Could not load service schedule.");
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, selectedServiceId]);

  const handleSaveAvailability = async () => {
    if (!detail) return;
    setErrorMsg(null);
    if (availability.available_weekdays.length === 0) {
      setErrorMsg("Select at least one operating weekday.");
      return;
    }
    setSaving(true);
    try {
      await updateServiceAvailability(accessToken, detail.id, availability);
      toast({
        title: "Availability schedule saved",
        description: `Updated capacity, operating days, and blocked dates for ${detail.title}.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update availability.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Availability Management"
        description="Manage weekdays, operating hours (Asia/Kolkata), time slots, blocked dates, and daily capacities."
        meta={
          <Badge variant="forest">
            <CalendarClock className="size-3" />
            Timezone: Asia/Kolkata
          </Badge>
        }
        actions={
          detail && (
            <Button variant="secondary" size="sm" asChild>
              <Link href={`/business/services/${detail.id}`}>
                Open Full Service
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          )
        }
      />

      {errorMsg && <ErrorState title="Availability Error" message={errorMsg} />}

      {loadingList ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading your services...
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          title="No services available for schedule setup"
          description="Create a service for an approved business first, then configure its operating schedule."
          actionLabel="Add Service"
          onAction={() => {
            window.location.href = "/business/services/new";
          }}
        />
      ) : (
        <div className="space-y-5">
          <DashboardPanel contentClassName="p-4">
            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-8">
                <Label htmlFor="availability-service-select">Select Service</Label>
                <select
                  id="availability-service-select"
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} — {s.business_name} ({s.category_name ?? s.category_slug}) [{s.publication_status}]
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end md:col-span-4">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={saving || loadingDetail || !detail}
                  onClick={handleSaveAvailability}
                >
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Availability
                </Button>
              </div>
            </div>
          </DashboardPanel>

          {loadingDetail ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading operating hours and date overrides...
            </div>
          ) : (
            detail && (
              <DashboardPanel
                title={`Schedule & Capacity — ${detail.title}`}
                description={`Business: ${detail.business_name} · Category: ${detail.category_name ?? detail.category_slug}`}
              >
                <ServiceAvailabilityEditor
                  categorySlug={detail.category_slug}
                  availability={availability}
                  onChange={setAvailability}
                  disabled={saving}
                />
              </DashboardPanel>
            )
          )}
        </div>
      )}
    </div>
  );
}

export default function BusinessAvailabilityPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Availability" },
      ]}
    >
      {(ctx) => <BusinessAvailabilityContent {...ctx} />}
    </BusinessGuardShell>
  );
}
