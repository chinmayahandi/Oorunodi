"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  IndianRupee,
  Loader2,
  Package,
  Save,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { ServiceAvailabilityEditor } from "@/components/services/ServiceAvailabilityEditor";
import { ServicePricingEditor } from "@/components/services/ServicePricingEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import { fetchServiceAvailabilityCalendar } from "@/services/booking.service";
import {
  CATEGORY_DEFAULT_AVAILABILITY_MODE,
  type SeasonalPricingPayload,
  type ServiceAvailabilityPayload,
  type ServicePricingTierPayload,
  fetchMyServiceDetail,
  fetchMyServices,
  updateServiceAvailability,
  updateServicePricing,
} from "@/services/service-management.service";
import type {
  ServiceDateAvailabilityOut,
  ServiceDetailOut,
  ServiceListItem,
} from "@/types/api";

function toIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function enumerateIsoRange(startIso: string, endIso: string): string[] {
  const out: string[] = [];
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return out;
  const cur = new Date(start);
  while (cur <= end && out.length < 90) {
    out.push(toIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

export function BusinessPricingAvailabilityWorkspace({
  accessToken,
  defaultView = "calendar",
}: {
  accessToken: string;
  defaultView?: "calendar" | "schedule";
}) {
  const { toast } = useToast();

  const [services, setServices] = useState<ServiceListItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [detail, setDetail] = useState<ServiceDetailOut | null>(null);
  const [pricing, setPricing] = useState<ServicePricingTierPayload[]>([]);
  const [seasonal, setSeasonal] = useState<SeasonalPricingPayload[]>([]);
  const [availability, setAvailability] = useState<ServiceAvailabilityPayload>({
    availability_mode: "room_inventory",
    timezone: "Asia/Kolkata",
    default_capacity: 5,
    available_weekdays: [1, 2, 3, 4, 5, 6, 7],
    operating_start_time: "08:00",
    operating_end_time: "20:00",
    time_slots: [],
    is_temporarily_unavailable: false,
    unavailability_reason: null,
    date_overrides: [],
  });

  // Calendar state
  const [activeTab, setActiveTab] = useState<"calendar" | "tiers" | "schedule">(
    defaultView === "schedule" ? "schedule" : "calendar"
  );
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [liveCalendarDays, setLiveCalendarDays] = useState<Map<string, ServiceDateAvailabilityOut>>(
    new Map()
  );
  const [rangeStart, setRangeStart] = useState<string>("");
  const [rangeEnd, setRangeEnd] = useState<string>("");
  const [datePriceRupees, setDatePriceRupees] = useState<string>("");
  const [dateCapacityInput, setDateCapacityInput] = useState<string>("");
  const [dateBlocked, setDateBlocked] = useState<boolean>(false);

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

  const loadServiceDetail = useCallback(
    async (svcId: string) => {
      if (!svcId) return;
      setLoadingDetail(true);
      setErrorMsg(null);
      try {
        const res = await fetchMyServiceDetail(accessToken, svcId);
        const d = res.data;
        setDetail(d);
        setPricing(
          d.pricing.map((p) => ({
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
          d.seasonal_pricing.map((sp) => ({
            season_name: sp.season_name,
            start_date: sp.start_date,
            end_date: sp.end_date,
            price_paise: sp.price_paise,
            discounted_amount_paise: sp.discounted_amount_paise ?? null,
            priority: sp.priority,
            is_active: sp.is_active,
          }))
        );
        const sched = d.availability_schedule;
        setAvailability({
          availability_mode:
            sched?.availability_mode ??
            CATEGORY_DEFAULT_AVAILABILITY_MODE[d.category_slug] ??
            "scheduled_sessions",
          timezone: "Asia/Kolkata",
          default_capacity: sched?.default_capacity ?? 5,
          available_weekdays: sched?.available_weekdays ?? [1, 2, 3, 4, 5, 6, 7],
          operating_start_time: sched?.operating_start_time ?? "08:00",
          operating_end_time: sched?.operating_end_time ?? "20:00",
          time_slots: (sched?.time_slots ?? []).map((t) => ({
            slot_label: t.slot_label,
            start_time: t.start_time,
            end_time: t.end_time,
            capacity: t.capacity,
          })),
          is_temporarily_unavailable: sched?.is_temporarily_unavailable ?? false,
          unavailability_reason: sched?.unavailability_reason ?? null,
          date_overrides: d.date_overrides.map((o) => ({
            available_date: o.available_date,
            total_capacity: o.total_capacity,
            is_blocked: o.is_blocked,
            start_time: o.start_time ?? null,
            end_time: o.end_time ?? null,
            notes: o.notes ?? "",
          })),
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not load service configuration.");
      } finally {
        setLoadingDetail(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (selectedServiceId) {
      setRangeStart("");
      setRangeEnd("");
      void loadServiceDetail(selectedServiceId);
    }
  }, [selectedServiceId, loadServiceDetail]);

  // Fetch live calendar availability + reserved capacity for the visible month
  useEffect(() => {
    if (!detail || detail.category_slug === "handicrafts") return;
    const monthStartIso = toIsoDate(calendarMonth);
    const todayIso = toIsoDate(new Date());
    const effectiveStart = monthStartIso < todayIso ? todayIso : monthStartIso;
    let active = true;
    fetchServiceAvailabilityCalendar(detail.id, { startDate: effectiveStart, days: 35 })
      .then((res) => {
        if (!active) return;
        const map = new Map<string, ServiceDateAvailabilityOut>();
        for (const d of res.data.days) {
          map.set(d.date, d);
        }
        setLiveCalendarDays(map);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [detail, calendarMonth]);

  const overrideMap = useMemo(() => {
    const map = new Map<string, ServiceAvailabilityPayload["date_overrides"][number]>();
    for (const ov of availability.date_overrides) {
      map.set(ov.available_date, ov);
    }
    return map;
  }, [availability.date_overrides]);

  const baseEffectivePaise = useMemo(() => {
    const first = pricing[0];
    if (!first) return 0;
    return first.discounted_amount_paise ?? first.base_amount_paise;
  }, [pricing]);

  const getRulePricePaise = useCallback(
    (isoDate: string): number => {
      const sorted = [...seasonal]
        .filter((s) => s.is_active !== false)
        .sort((a, b) => a.priority - b.priority);
      for (const rule of sorted) {
        if (rule.start_date <= isoDate && isoDate <= rule.end_date) {
          return rule.discounted_amount_paise ?? rule.price_paise;
        }
      }
      return baseEffectivePaise;
    },
    [seasonal, baseEffectivePaise]
  );

  const monthCells = useMemo(() => {
    const y = calendarMonth.getFullYear();
    const m = calendarMonth.getMonth();
    const firstDay = new Date(y, m, 1);
    const leadingBlanks = (firstDay.getDay() + 6) % 7; // Mon-Sun
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push({ iso: null, dayNum: null });
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ iso: toIsoDate(new Date(y, m, day)), dayNum: day });
    }
    return cells;
  }, [calendarMonth]);

  const todayIso = toIsoDate(new Date());

  const handleCalendarDayClick = (iso: string) => {
    if (iso < todayIso) return;
    if (!rangeStart || (rangeStart && rangeEnd)) {
      setRangeStart(iso);
      setRangeEnd("");
      const ov = overrideMap.get(iso);
      const live = liveCalendarDays.get(iso);
      setDatePriceRupees(String(Math.round(getRulePricePaise(iso) / 100)));
      setDateCapacityInput(
        String(ov ? ov.total_capacity : live?.total_capacity ?? availability.default_capacity)
      );
      setDateBlocked(Boolean(ov?.is_blocked ?? live?.is_blocked));
      return;
    }
    if (iso < rangeStart) {
      setRangeEnd(rangeStart);
      setRangeStart(iso);
    } else {
      setRangeEnd(iso);
    }
  };

  const applySelectionToState = async () => {
    if (!detail || !rangeStart) return;
    const effectiveEnd = rangeEnd || rangeStart;
    const targetDates = enumerateIsoRange(rangeStart, effectiveEnd);
    if (targetDates.length === 0) return;

    const newCap = Math.max(0, Number.parseInt(dateCapacityInput || "0", 10) || 0);
    const priceNum = Number.parseFloat(datePriceRupees || "0");
    const newPricePaise = Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum * 100) : null;

    // Client-side overbooking check against known live reserved capacity
    for (const dIso of targetDates) {
      const live = liveCalendarDays.get(dIso);
      const reserved = live?.reserved_capacity ?? 0;
      if (reserved > 0) {
        if (dateBlocked) {
          setErrorMsg(
            `Cannot block ${dIso}: ${reserved} confirmed booking or hold currently reserved.`
          );
          return;
        }
        if (newCap < reserved) {
          setErrorMsg(
            `Cannot set capacity to ${newCap} on ${dIso}: ${reserved} unit(s) currently booked/reserved.`
          );
          return;
        }
      }
    }

    const nextOverrideMap = new Map(overrideMap);
    for (const dIso of targetDates) {
      nextOverrideMap.set(dIso, {
        available_date: dIso,
        total_capacity: dateBlocked ? 0 : newCap,
        is_blocked: dateBlocked,
        notes: dateBlocked ? "Blocked by business" : "Calendar rate & inventory update",
      });
    }
    const nextAvailability: ServiceAvailabilityPayload = {
      ...availability,
      date_overrides: Array.from(nextOverrideMap.values()).sort((a, b) =>
        a.available_date.localeCompare(b.available_date)
      ),
    };

    let nextSeasonal = [...seasonal];
    if (newPricePaise !== null && newPricePaise > 0) {
      // Remove non-overlapping fragments with exact matching date window and insert deterministic priority-1 rule
      const maxPriority = Math.max(0, ...nextSeasonal.map((s) => s.priority));
      nextSeasonal = nextSeasonal.filter(
        (r) => r.end_date < rangeStart || r.start_date > effectiveEnd
      );
      nextSeasonal.unshift({
        season_name:
          rangeStart === effectiveEnd
            ? `Custom Rate (${rangeStart})`
            : `Custom Range (${rangeStart} to ${effectiveEnd})`,
        start_date: rangeStart,
        end_date: effectiveEnd,
        price_paise: newPricePaise,
        discounted_amount_paise: null,
        priority: maxPriority + 1,
        is_active: true,
      });
      // Re-index unique priorities cleanly starting at 1
      nextSeasonal = nextSeasonal.map((r, idx) => ({ ...r, priority: idx + 1 }));
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await updateServicePricing(accessToken, detail.id, {
        pricing,
        seasonal_pricing: nextSeasonal,
      });
      await updateServiceAvailability(accessToken, detail.id, nextAvailability);
      await loadServiceDetail(detail.id);
      toast({
        title: "Calendar updated & synchronized",
        description: `Saved inventory and INR pricing for ${targetDates.length} day(s). Public listings updated.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save calendar changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async () => {
    if (!detail) return;
    if (pricing.length === 0) {
      setErrorMsg("At least one active INR rate tier is required.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateServicePricing(accessToken, detail.id, {
        pricing,
        seasonal_pricing: seasonal,
      });
      await updateServiceAvailability(accessToken, detail.id, availability);
      await loadServiceDetail(detail.id);
      toast({
        title: "Pricing & availability saved",
        description: "Updated across public service pages, calendars, and live quotes.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save pricing & availability.");
    } finally {
      setSaving(false);
    }
  };

  const isCrafts = detail?.category_slug === "handicrafts";

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Pricing & Availability Calendar"
        description="Manage daily INR pricing, room or session inventory, blocked dates, and time slots with instant public synchronization."
        actions={
          detail && (
            <div className="flex flex-wrap items-center gap-2">
              {detail.publication_status === "published" && (
                <Button variant="secondary" size="sm" asChild>
                  <Link href={`/services/${detail.slug}`} target="_blank">
                    View Public Listing
                    <ExternalLink className="size-3.5" />
                  </Link>
                </Button>
              )}
              <Button variant="primary" size="sm" disabled={saving} onClick={handleSaveAll}>
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                Save &amp; Sync All
              </Button>
            </div>
          )
        }
      />

      {errorMsg && <ErrorState title="Calendar Sync Notice" message={errorMsg} />}

      {loadingList ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[#E4DEC9] bg-white p-6 text-xs text-[#5C7065]">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading your services...
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          title="No services available to manage"
          description="Create your first service first to configure monthly calendar pricing and inventory."
          actionLabel="Add Service"
          onAction={() => {
            window.location.href = "/business/services/new";
          }}
        />
      ) : (
        <>
          <DashboardPanel contentClassName="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full max-w-md space-y-1.5">
                <Label htmlFor="cal-svc-select" className="text-xs font-semibold text-[#172B24]">
                  Select Service
                </Label>
                <select
                  id="cal-svc-select"
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-sm font-medium text-[#172B24]"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.category_name ?? s.category_slug}) — {s.publication_status}
                    </option>
                  ))}
                </select>
              </div>
              {detail && (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold">{detail.category_name ?? detail.category_slug}</Badge>
                  <Badge variant={detail.publication_status === "published" ? "forest" : "neutral"}>
                    {detail.publication_status}
                  </Badge>
                </div>
              )}
            </div>
          </DashboardPanel>

          {loadingDetail || !detail ? (
            <div className="flex items-center gap-2 rounded-2xl border border-[#E4DEC9] bg-white p-6 text-xs text-[#5C7065]">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading calendar and rate rules...
            </div>
          ) : isCrafts ? (
            /* Crafts: Dedicated Stock & Product Pricing Management instead of accommodation calendar */
            <div className="space-y-5">
              <DashboardPanel
                title="Handicraft Stock & Readiness"
                description="Manage available stock quantity and temporary storefront pause without unnecessary date calendars."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Available Product Stock (Units)"
                    type="number"
                    min={0}
                    value={String(availability.default_capacity)}
                    onChange={(e) =>
                      setAvailability((prev) => ({
                        ...prev,
                        default_capacity: Math.max(0, Number.parseInt(e.target.value || "0", 10) || 0),
                      }))
                    }
                  />
                  <div className="flex items-center gap-2 pt-6">
                    <input
                      id="craft-pause"
                      type="checkbox"
                      checked={availability.is_temporarily_unavailable}
                      onChange={(e) =>
                        setAvailability((prev) => ({
                          ...prev,
                          is_temporarily_unavailable: e.target.checked,
                        }))
                      }
                      className="size-4 rounded accent-[#0E5B37]"
                    />
                    <Label htmlFor="craft-pause" className="text-xs font-semibold">
                      Temporarily pause orders (Out of Stock / Workshop Break)
                    </Label>
                  </div>
                </div>
              </DashboardPanel>

              <DashboardPanel title="Product INR Pricing" description="Set standard item pricing and discounts">
                <ServicePricingEditor
                  categorySlug={detail.category_slug}
                  pricing={pricing}
                  seasonalPricing={seasonal}
                  onChangePricing={setPricing}
                  onChangeSeasonal={setSeasonal}
                />
              </DashboardPanel>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Mode Tabs */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("calendar")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    activeTab === "calendar"
                      ? "bg-[#064E3B] text-white"
                      : "border border-[#E4DEC9] bg-white text-[#35473E] hover:bg-[#FAF7F0]"
                  }`}
                >
                  <CalendarClock className="size-3.5" />
                  Monthly Calendar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("tiers")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    activeTab === "tiers"
                      ? "bg-[#064E3B] text-white"
                      : "border border-[#E4DEC9] bg-white text-[#35473E] hover:bg-[#FAF7F0]"
                  }`}
                >
                  <IndianRupee className="size-3.5" />
                  Base, Weekend &amp; Seasonal Tiers
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("schedule")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    activeTab === "schedule"
                      ? "bg-[#064E3B] text-white"
                      : "border border-[#E4DEC9] bg-white text-[#35473E] hover:bg-[#FAF7F0]"
                  }`}
                >
                  <Package className="size-3.5" />
                  Operating Hours &amp; Time Slots
                </button>
              </div>

              {activeTab === "calendar" && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Monthly Grid */}
                  <DashboardPanel
                    className="lg:col-span-8"
                    title={calendarMonth.toLocaleDateString("en-IN", {
                      month: "long",
                      year: "numeric",
                    })}
                    description="Click one date or click start & end dates to edit rates, inventory, or blocks"
                    actions={
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setCalendarMonth(
                              (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                            )
                          }
                          aria-label="Previous month"
                        >
                          <ChevronLeft className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setCalendarMonth(
                              (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                            )
                          }
                          aria-label="Next month"
                        >
                          <ChevronRight className="size-4" />
                        </Button>
                      </div>
                    }
                  >
                    <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#5C7065]">
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="mt-1 grid grid-cols-7 gap-1.5">
                      {monthCells.map((cell, idx) => {
                        if (!cell.iso || !cell.dayNum) {
                          return <div key={`empty-${idx}`} className="min-h-[68px]" />;
                        }
                        const iso = cell.iso;
                        const isPast = iso < todayIso;
                        const live = liveCalendarDays.get(iso);
                        const ov = overrideMap.get(iso);
                        const isBlocked = Boolean(ov?.is_blocked ?? live?.is_blocked);
                        const cap = ov
                          ? ov.total_capacity
                          : live?.total_capacity ?? availability.default_capacity;
                        const reserved = live?.reserved_capacity ?? 0;
                        const remaining = Math.max(0, cap - reserved);
                        const effPricePaise = live?.unit_price_paise ?? getRulePricePaise(iso);

                        const inRange =
                          rangeStart &&
                          ((!rangeEnd && iso === rangeStart) ||
                            (rangeEnd && iso >= rangeStart && iso <= rangeEnd));

                        return (
                          <button
                            key={iso}
                            type="button"
                            disabled={isPast}
                            onClick={() => handleCalendarDayClick(iso)}
                            className={`flex min-h-[70px] flex-col justify-between rounded-xl border p-1.5 text-left transition ${
                              isPast
                                ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-45"
                                : inRange
                                  ? "border-[#064E3B] bg-[#EEF5F1] ring-2 ring-[#064E3B]/25"
                                  : isBlocked
                                    ? "border-rose-200 bg-rose-50/70"
                                    : "border-[#E4DEC9] bg-white hover:border-[#126B45]/50"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#172B24]">
                                {cell.dayNum}
                              </span>
                              {reserved > 0 && (
                                <span className="rounded bg-[#064E3B] px-1 text-[9px] font-bold text-white">
                                  {reserved} bkd
                                </span>
                              )}
                            </div>

                            <div className="space-y-0.5">
                              <p className="truncate text-[10px] font-semibold text-[#126B45]">
                                {formatPaiseToInr(effPricePaise)}
                              </p>
                              <p
                                className={`truncate text-[9px] font-medium ${
                                  isBlocked ? "text-rose-700" : "text-[#5C7065]"
                                }`}
                              >
                                {isBlocked ? "Blocked" : `${remaining}/${cap} left`}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </DashboardPanel>

                  {/* Selected Date / Range Editor */}
                  <DashboardPanel
                    className="lg:col-span-4"
                    title="Edit Selected Dates"
                    description={
                      rangeStart
                        ? rangeEnd
                          ? `${rangeStart} to ${rangeEnd}`
                          : rangeStart
                        : "Select any open date on the calendar"
                    }
                  >
                    {!rangeStart ? (
                      <p className="text-xs text-[#5C7065]">
                        Click a date on the monthly calendar (and optionally click a second date for
                        a range) to adjust INR price, room/session inventory, or block dates.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        <Input
                          label="Nightly / Session INR Rate (₹)"
                          type="number"
                          min={0}
                          value={datePriceRupees}
                          onChange={(e) => setDatePriceRupees(e.target.value)}
                        />
                        <Input
                          label="Available Inventory / Capacity"
                          type="number"
                          min={0}
                          value={dateCapacityInput}
                          disabled={dateBlocked}
                          onChange={(e) => setDateCapacityInput(e.target.value)}
                        />
                        <label className="flex items-center gap-2 rounded-xl border border-[#E4DEC9] bg-[#FAF7F0] p-3 text-xs font-semibold text-[#172B24]">
                          <input
                            type="checkbox"
                            checked={dateBlocked}
                            onChange={(e) => setDateBlocked(e.target.checked)}
                            className="size-4 accent-rose-600"
                          />
                          <CalendarOff className="size-3.5 text-rose-600" />
                          <span>Block selected date(s)</span>
                        </label>
                        <Button
                          type="button"
                          className="w-full"
                          disabled={saving}
                          onClick={applySelectionToState}
                        >
                          {saving ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Save className="size-4" />
                          )}
                          Apply to Calendar
                        </Button>
                      </div>
                    )}
                  </DashboardPanel>
                </div>
              )}

              {activeTab === "tiers" && (
                <DashboardPanel
                  title="Base Pricing Tiers, Weekend & Seasonal Rules"
                  description="Manage category rates, active discounts, and seasonal/weekend price ranges"
                >
                  <ServicePricingEditor
                    categorySlug={detail.category_slug}
                    pricing={pricing}
                    seasonalPricing={seasonal}
                    onChangePricing={setPricing}
                    onChangeSeasonal={setSeasonal}
                  />
                </DashboardPanel>
              )}

              {activeTab === "schedule" && (
                <DashboardPanel
                  title="Operating Weekdays, Hours, Capacity & Time Slots"
                  description="Configure default capacity, operating days, session time slots, and date exceptions"
                >
                  <ServiceAvailabilityEditor
                    categorySlug={detail.category_slug}
                    availability={availability}
                    onChange={setAvailability}
                  />
                </DashboardPanel>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
