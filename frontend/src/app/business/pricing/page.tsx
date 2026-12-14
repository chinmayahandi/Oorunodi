"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, IndianRupee, Loader2, Save } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { ServicePricingEditor } from "@/components/services/ServicePricingEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  fetchMyServiceDetail,
  fetchMyServices,
  type SeasonalPricingPayload,
  type ServicePricingTierPayload,
  updateServicePricing,
} from "@/services/service-management.service";
import type { ServiceDetailOut, ServiceListItem } from "@/types/api";

function BusinessPricingContent({ accessToken }: BusinessSessionContextValue) {
  const { toast } = useToast();
  const [services, setServices] = useState<ServiceListItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [detail, setDetail] = useState<ServiceDetailOut | null>(null);
  const [pricing, setPricing] = useState<ServicePricingTierPayload[]>([]);
  const [seasonal, setSeasonal] = useState<SeasonalPricingPayload[]>([]);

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
        setDetail(res.data);
        setPricing(
          res.data.pricing.map((p) => ({
            pricing_label: p.pricing_label,
            unit_type: p.unit_type,
            base_amount_paise: p.base_amount_paise,
            discounted_amount_paise: p.discounted_amount_paise ?? null,
            min_participants: p.min_participants,
            max_participants: p.max_participants ?? null,
            is_active: p.is_active,
          }))
        );
        setSeasonal(
          res.data.seasonal_pricing.map((sp) => ({
            season_name: sp.season_name,
            start_date: sp.start_date,
            end_date: sp.end_date,
            price_paise: sp.price_paise,
            discounted_amount_paise: sp.discounted_amount_paise ?? null,
            priority: sp.priority,
            is_active: sp.is_active,
          }))
        );
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Could not load service pricing.");
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, selectedServiceId]);

  const handleSavePricing = async () => {
    if (!detail) return;
    setErrorMsg(null);
    if (pricing.length === 0) {
      setErrorMsg("At least one active INR pricing tier is required.");
      return;
    }
    setSaving(true);
    try {
      await updateServicePricing(accessToken, detail.id, {
        pricing,
        seasonal_pricing: seasonal,
      });
      toast({
        title: "Pricing saved",
        description: `Updated INR rates and seasonal pricing for ${detail.title}.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update service pricing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Pricing Management"
        description="Configure INR rates, discounted offers, and seasonal pricing across your registered services."
        meta={
          <Badge variant="forest">
            <IndianRupee className="size-3" />
            Currency: INR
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

      {errorMsg && <ErrorState title="Pricing Error" message={errorMsg} />}

      {loadingList ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading your services...
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          title="No services available for pricing"
          description="Create a service for an approved business first, then configure its INR pricing tiers."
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
                <Label htmlFor="pricing-service-select">Select Service</Label>
                <select
                  id="pricing-service-select"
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
                  onClick={handleSavePricing}
                >
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Pricing Changes
                </Button>
              </div>
            </div>
          </DashboardPanel>

          {loadingDetail ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading category pricing rules...
            </div>
          ) : (
            detail && (
              <DashboardPanel
                title={`INR Pricing Configuration — ${detail.title}`}
                description={`Business: ${detail.business_name} · Category: ${detail.category_name ?? detail.category_slug}`}
              >
                <ServicePricingEditor
                  categorySlug={detail.category_slug}
                  pricing={pricing}
                  seasonalPricing={seasonal}
                  onChangePricing={setPricing}
                  onChangeSeasonal={setSeasonal}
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

export default function BusinessPricingPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Pricing Management" },
      ]}
    >
      {(ctx) => <BusinessPricingContent {...ctx} />}
    </BusinessGuardShell>
  );
}
