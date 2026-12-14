"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { openCashfreeSandboxCheckout } from "@/lib/cashfree";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  createBookingRequest,
  createCashfreeOrder,
  fetchBookingQuote,
  fetchServiceAvailabilityCalendar,
  verifyCashfreeOrder,
} from "@/services/booking.service";
import type {
  BookingQuoteResponse,
  ServiceAvailabilityCalendarResponse,
} from "@/types/api";
import type { PublicServiceDetail } from "@/types/public";

function tomorrowIso(offsetDays = 1): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

export function ServiceBookingForm({ service }: { service: PublicServiceDetail }) {
  const router = useRouter();
  const { accessToken, profile } = useAuth();
  const { toast } = useToast();

  const catDetails = useMemo(
    () => (service.category_details ?? {}) as Record<string, unknown>,
    [service.category_details]
  );
  const timeSlots = useMemo(
    () => service.availability?.time_slots ?? [],
    [service.availability?.time_slots]
  );

  const [calendar, setCalendar] = useState<ServiceAvailabilityCalendarResponse | null>(null);
  const [pricingId, setPricingId] = useState(service.pricing[0]?.id ?? "");

  // Category fields
  const [startDate, setStartDate] = useState(tomorrowIso(1));
  const [endDate, setEndDate] = useState(tomorrowIso(2));
  const [roomsCount, setRoomsCount] = useState(1);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [guestName, setGuestName] = useState(profile?.full_name ?? "");
  const [guestPhone, setGuestPhone] = useState(profile?.phone ?? "");
  const [specialRequests, setSpecialRequests] = useState("");

  const [timeSlot, setTimeSlot] = useState(
    timeSlots[0]?.slot_label ?? String(catDetails.session_timing ?? catDetails.meal_timings ?? "Morning Session")
  );
  const [durationHours, setDurationHours] = useState(
    Number(catDetails.tour_duration_hours ?? 4) || 4
  );
  const [meetingLocation, setMeetingLocation] = useState(
    String(catDetails.meeting_location ?? service.location_label ?? service.locality ?? "Main Entrance")
  );
  const [participantCount, setParticipantCount] = useState(1);
  const [selectedMealOptions, setSelectedMealOptions] = useState<string>(() => {
    const meals = Array.isArray(catDetails.meal_types)
      ? catDetails.meal_types
      : Array.isArray(catDetails.menu_items)
        ? catDetails.menu_items
        : [];
    return meals.length > 0 ? String(meals[0]) : "Standard Meal";
  });
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const [pickupLocation, setPickupLocation] = useState(service.locality ?? "City Center");
  const [dropoffLocation, setDropoffLocation] = useState(service.district_name ?? "Destination");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<"pickup" | "local_delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  const [quote, setQuote] = useState<BookingQuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchServiceAvailabilityCalendar(service.id, 14)
      .then((res) => {
        if (!active) return;
        setCalendar(res.data);
        const firstOpen = res.data.days.find((d) => d.is_available);
        if (firstOpen) {
          setStartDate(firstOpen.date);
          const nextIdx = res.data.days.findIndex((d) => d.date === firstOpen.date) + 1;
          if (res.data.days[nextIdx]) {
            setEndDate(res.data.days[nextIdx]!.date);
          }
          const openSlot = firstOpen.slots.find((s) => s.remaining_capacity > 0);
          if (openSlot) setTimeSlot(openSlot.slot_label);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [service.id]);

  const selectedDayInfo = useMemo(
    () => calendar?.days.find((d) => d.date === startDate) ?? null,
    [calendar, startDate]
  );

  const availableDates = useMemo(
    () => (calendar?.days ?? []).filter((d) => d.is_available),
    [calendar]
  );

  const liveSlots = useMemo(() => {
    if (selectedDayInfo && selectedDayInfo.slots.length > 0) {
      return selectedDayInfo.slots.filter((s) => s.remaining_capacity > 0);
    }
    return timeSlots.map((s) => ({
      slot_label: s.slot_label,
      start_time: s.start_time,
      end_time: s.end_time,
      capacity: s.capacity,
      reserved_count: 0,
      remaining_capacity: s.capacity,
    }));
  }, [selectedDayInfo, timeSlots]);

  const maxAllowedUnits =
    selectedDayInfo?.remaining_capacity ?? calendar?.max_bookable_quantity ?? 50;

  const builtPayload = useMemo((): Record<string, unknown> => {
    switch (service.category_slug) {
      case "accommodation":
        return {
          check_in_date: startDate,
          check_out_date: endDate,
          rooms_count: roomsCount,
          adults,
          children,
          guest_name: guestName.trim() || profile?.full_name || "Guest",
          guest_phone: guestPhone.trim() || profile?.phone || "9999999999",
          special_requests: specialRequests.trim() || null,
        };
      case "tourist-guides":
        return {
          tour_date: startDate,
          time_slot: timeSlot,
          duration_hours: durationHours,
          tourists_count: participantCount,
          meeting_location: meetingLocation.trim() || "Main Entrance",
        };
      case "cultural-activities":
        return {
          activity_date: startDate,
          session_name: timeSlot,
          participants_count: participantCount,
        };
      case "local-food":
        return {
          meal_date: startDate,
          meal_time: timeSlot,
          guests_count: participantCount,
          selected_meal_options: selectedMealOptions
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        };
      case "adventure-tourism":
        return {
          activity_date: startDate,
          session_name: timeSlot,
          participants_count: participantCount,
          safety_acknowledged: safetyAcknowledged,
        };
      case "transportation":
        return {
          travel_date: startDate,
          pickup_location: pickupLocation,
          dropoff_location: dropoffLocation,
          vehicle_type: String(catDetails.vehicle_type ?? "Sedan"),
          passenger_count: participantCount,
        };
      case "handicrafts":
        return {
          product_name: String(catDetails.product_name ?? service.title),
          quantity: participantCount,
          fulfillment_method: fulfillmentMethod,
          delivery_address: fulfillmentMethod === "local_delivery" ? deliveryAddress : null,
        };
      case "rural-tourism":
      default:
        return {
          experience_date: startDate,
          session_name: timeSlot,
          visitors_count: participantCount,
          selected_experience: String(
            (Array.isArray(catDetails.included_activities) && catDetails.included_activities[0]) ||
              service.title
          ),
        };
    }
  }, [
    service.category_slug,
    service.title,
    startDate,
    endDate,
    roomsCount,
    adults,
    children,
    guestName,
    guestPhone,
    specialRequests,
    profile?.full_name,
    profile?.phone,
    timeSlot,
    durationHours,
    participantCount,
    meetingLocation,
    selectedMealOptions,
    safetyAcknowledged,
    pickupLocation,
    dropoffLocation,
    catDetails,
    fulfillmentMethod,
    deliveryAddress,
  ]);

  if (service.pricing.length === 0) {
    return null;
  }

  const handleCheckQuote = async () => {
    setErrorMsg(null);
    setQuoting(true);
    try {
      const res = await fetchBookingQuote({
        service_id: service.id,
        pricing_id: pricingId || null,
        category_payload: builtPayload,
      });
      setQuote(res.data);
    } catch (err) {
      setQuote(null);
      setErrorMsg(err instanceof Error ? err.message : "Could not calculate booking quote.");
    } finally {
      setQuoting(false);
    }
  };

  const handleInstantBookAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!accessToken || !profile) {
      router.push(`/login?next=${encodeURIComponent(`/services/${service.slug}`)}`);
      return;
    }
    if (!profile.roles.includes("tourist")) {
      setErrorMsg("Sign in with a Tourist account to book experiences.");
      return;
    }

    setSubmitting(true);
    try {
      // 1. Automatically check availability, reserve inventory & create awaiting_payment booking
      const idem = `bk-${service.id.slice(0, 8)}-${Date.now()}`;
      const bkRes = await createBookingRequest(accessToken, {
        service_id: service.id,
        pricing_id: pricingId || null,
        category_payload: builtPayload,
        idempotency_key: idem,
      });
      const bookingId = bkRes.data.id;

      // 2. Create Cashfree Sandbox order & open Checkout immediately
      try {
        const orderRes = await createCashfreeOrder(accessToken, bookingId);
        const { order_id, payment_session_id } = orderRes.data;
        const checkout = await openCashfreeSandboxCheckout(payment_session_id);
        if (checkout.error) {
          toast({
            title: "Payment not completed",
            description: checkout.error,
          });
        }
        const verified = await verifyCashfreeOrder(accessToken, order_id);
        if (verified.data.payment_status_snapshot === "captured") {
          toast({
            title: `Booking Confirmed (${verified.data.booking_ref})`,
            description: "Payment verified! Your QR check-in voucher is ready.",
            variant: "success",
          });
        } else {
          toast({
            title: `Inventory Held (${bkRes.data.booking_ref})`,
            description: "Complete Cashfree Sandbox payment from My Bookings before the hold expires.",
          });
        }
      } catch {
        toast({
          title: `Booking Held (${bkRes.data.booking_ref})`,
          description: "Complete Cashfree Sandbox checkout from My Bookings.",
        });
      }

      router.push(`/tourist/bookings?booking=${bookingId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not reserve availability.");
    } finally {
      setSubmitting(false);
    }
  };

  const mealOptionsList: string[] = Array.isArray(catDetails.meal_types)
    ? catDetails.meal_types.map(String)
    : Array.isArray(catDetails.menu_items)
      ? catDetails.menu_items.map(String)
      : [];

  return (
    <Card className="border-[#126B45]/25 bg-white shadow-sm">
      <CardHeader className="border-b border-slate-100 pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base text-[#172B24]">Instant Booking</CardTitle>
          <Badge variant="gold" className="text-[10px]">
            TEST MODE
          </Badge>
        </div>
        <p className="text-xs text-slate-500">
          Live availability check with instant Cashfree Sandbox confirmation and QR voucher.
        </p>
      </CardHeader>

      <CardContent className="pt-4">
        {calendar?.is_temporarily_unavailable ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            This service is temporarily paused
            {calendar.unavailability_reason ? `: ${calendar.unavailability_reason}` : "."}
          </div>
        ) : (
          <form onSubmit={handleInstantBookAndPay} className="space-y-3.5 text-xs">
            {service.pricing.length > 1 && (
              <div className="space-y-1">
                <Label htmlFor="bk-pricing-tier">Rate Option</Label>
                <select
                  id="bk-pricing-tier"
                  value={pricingId}
                  onChange={(e) => {
                    setPricingId(e.target.value);
                    setQuote(null);
                  }}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                >
                  {service.pricing.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.pricing_label} — {formatPaiseToInr(t.discounted_amount_paise ?? t.base_amount_paise)} (
                      {t.unit_type.replace("_", " ")})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Genuinely available upcoming dates strip when available */}
            {availableDates.length > 0 && service.category_slug !== "handicrafts" && (
              <div className="space-y-1">
                <Label>Open Dates (Next 14 Days)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {availableDates.slice(0, 6).map((d) => (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => {
                        setStartDate(d.date);
                        setQuote(null);
                      }}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        startDate === d.date
                          ? "border-[#126B45] bg-[#126B45] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-[#126B45]/40"
                      }`}
                    >
                      {d.date.slice(5)} ({d.remaining_capacity} left)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {service.category_slug === "accommodation" ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="bk-checkin">Check-in Date</Label>
                    <Input
                      id="bk-checkin"
                      type="date"
                      value={startDate}
                      min={tomorrowIso(0)}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setQuote(null);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bk-checkout">Check-out Date</Label>
                    <Input
                      id="bk-checkout"
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setQuote(null);
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="bk-rooms">Rooms</Label>
                    <Input
                      id="bk-rooms"
                      type="number"
                      min={1}
                      max={Math.max(1, maxAllowedUnits)}
                      value={roomsCount}
                      onChange={(e) => {
                        setRoomsCount(Math.max(1, Number(e.target.value) || 1));
                        setQuote(null);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bk-adults">Adults</Label>
                    <Input
                      id="bk-adults"
                      type="number"
                      min={1}
                      max={50}
                      value={adults}
                      onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bk-children">Children</Label>
                    <Input
                      id="bk-children"
                      type="number"
                      min={0}
                      max={30}
                      value={children}
                      onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="bk-guest-name">Primary Guest Name</Label>
                    <Input
                      id="bk-guest-name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full name"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bk-guest-phone">Guest Phone</Label>
                    <Input
                      id="bk-guest-phone"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="10-digit mobile"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bk-requests">Special Requests (Optional)</Label>
                  <Textarea
                    id="bk-requests"
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Arrival timing, bedding preference..."
                  />
                </div>
              </>
            ) : service.category_slug === "handicrafts" ? (
              <>
                <div className="space-y-1">
                  <Label htmlFor="bk-craft-qty">
                    Quantity ({maxAllowedUnits} in stock)
                  </Label>
                  <Input
                    id="bk-craft-qty"
                    type="number"
                    min={1}
                    max={Math.max(1, maxAllowedUnits)}
                    value={participantCount}
                    onChange={(e) => {
                      setParticipantCount(Math.max(1, Number(e.target.value) || 1));
                      setQuote(null);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bk-fulfill">Fulfillment</Label>
                  <select
                    id="bk-fulfill"
                    value={fulfillmentMethod}
                    onChange={(e) =>
                      setFulfillmentMethod(e.target.value as "pickup" | "local_delivery")
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                  >
                    <option value="pickup">Workshop Pickup</option>
                    <option value="local_delivery">Local Delivery</option>
                  </select>
                </div>
                {fulfillmentMethod === "local_delivery" && (
                  <div className="space-y-1">
                    <Label htmlFor="bk-delivery-addr">Delivery Address *</Label>
                    <Textarea
                      id="bk-delivery-addr"
                      rows={2}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Street, locality, Karnataka PIN code"
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="bk-date">Service Date</Label>
                    <Input
                      id="bk-date"
                      type="date"
                      value={startDate}
                      min={tomorrowIso(0)}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setQuote(null);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bk-qty">
                      {service.category_slug === "transportation" ? "Passengers" : "Participants / Guests"}
                    </Label>
                    <Input
                      id="bk-qty"
                      type="number"
                      min={1}
                      max={Math.max(1, maxAllowedUnits)}
                      value={participantCount}
                      onChange={(e) => {
                        setParticipantCount(Math.max(1, Number(e.target.value) || 1));
                        setQuote(null);
                      }}
                    />
                  </div>
                </div>

                {service.category_slug === "transportation" ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="bk-pickup">Pickup Location</Label>
                      <Input
                        id="bk-pickup"
                        value={pickupLocation}
                        onChange={(e) => setPickupLocation(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="bk-dropoff">Drop-off Location</Label>
                      <Input
                        id="bk-dropoff"
                        value={dropoffLocation}
                        onChange={(e) => setDropoffLocation(e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label htmlFor="bk-slot">Available Session / Slot</Label>
                    {liveSlots.length > 0 ? (
                      <select
                        id="bk-slot"
                        value={timeSlot}
                        onChange={(e) => {
                          setTimeSlot(e.target.value);
                          setQuote(null);
                        }}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                      >
                        {liveSlots.map((s) => (
                          <option key={s.slot_label} value={s.slot_label}>
                            {s.slot_label} ({s.start_time}–{s.end_time}) · {s.remaining_capacity} left
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id="bk-slot"
                        value={timeSlot}
                        onChange={(e) => setTimeSlot(e.target.value)}
                      />
                    )}
                  </div>
                )}

                {service.category_slug === "tourist-guides" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="bk-dur">Duration (Hours)</Label>
                      <Input
                        id="bk-dur"
                        type="number"
                        min={1}
                        max={24}
                        value={durationHours}
                        onChange={(e) => setDurationHours(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="bk-meet">Meeting Point</Label>
                      <Input
                        id="bk-meet"
                        value={meetingLocation}
                        onChange={(e) => setMeetingLocation(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {service.category_slug === "local-food" && (
                  <div className="space-y-1">
                    <Label htmlFor="bk-meal">Meal Selection</Label>
                    {mealOptionsList.length > 0 ? (
                      <select
                        id="bk-meal"
                        value={selectedMealOptions}
                        onChange={(e) => setSelectedMealOptions(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                      >
                        {mealOptionsList.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id="bk-meal"
                        value={selectedMealOptions}
                        onChange={(e) => setSelectedMealOptions(e.target.value)}
                      />
                    )}
                  </div>
                )}

                {service.category_slug === "adventure-tourism" && (
                  <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    <input
                      type="checkbox"
                      checked={safetyAcknowledged}
                      onChange={(e) => setSafetyAcknowledged(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I confirm participants meet age/fitness safety requirements (
                      {String(catDetails.safety_instructions ?? "Follow guide instructions")}).
                    </span>
                  </label>
                )}
              </>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-700">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {quote && (
              <div className="space-y-1.5 rounded-xl border border-[#126B45]/25 bg-[#F8FAF9] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#172B24]">Availability</span>
                  <Badge variant={quote.is_available ? "forest" : "sunset"}>
                    {quote.is_available ? `${quote.remaining_capacity} left` : "Unavailable"}
                  </Badge>
                </div>
                <p className="text-[11px] text-[#64748B]">{quote.availability_message}</p>
                <div className="space-y-1 border-t border-slate-200 pt-2">
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {quote.pricing_label} ({quote.quantity} × {quote.nights_or_units})
                    </span>
                    <span>{formatPaiseToInr(quote.subtotal_paise)}</span>
                  </div>
                  {quote.discount_paise > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Partner Discount</span>
                      <span>-{formatPaiseToInr(quote.discount_paise)}</span>
                    </div>
                  )}
                  {quote.tax_paise > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Taxes</span>
                      <span>{formatPaiseToInr(quote.tax_paise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-[#126B45]">
                    <span>Total Payable</span>
                    <span>{formatPaiseToInr(quote.total_paise)}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={quoting}
                onClick={handleCheckQuote}
              >
                {quoting ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                Check Price
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                {submitting ? <Loader2 className="size-3.5 animate-spin" /> : <CalendarCheck className="size-3.5" />}
                {accessToken ? "Book & Pay Now" : "Sign In to Book"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
