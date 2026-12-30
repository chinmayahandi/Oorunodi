"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
} from "lucide-react";

import { FormErrorMessage } from "@/components/common/FormErrorMessage";
import {
  PaymentStatusMessage,
  type PaymentMessageState,
} from "@/components/common/PaymentStatusMessage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { openCashfreeSandboxCheckout } from "@/lib/cashfree";
import { getUserFriendlyErrorMessage, STANDARD_ERROR_MESSAGES } from "@/lib/error-handler";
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
  ServiceDateAvailabilityOut,
} from "@/types/api";
import type { PublicServiceDetail } from "@/types/public";

function toIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T00:00:00`);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

function enumerateStayNights(checkInIso: string, checkOutIso: string): string[] {
  const out: string[] = [];
  if (!checkInIso || !checkOutIso || checkOutIso <= checkInIso) return out;
  let cur = checkInIso;
  while (cur < checkOutIso && out.length < 60) {
    out.push(cur);
    cur = addDaysIso(cur, 1);
  }
  return out;
}

interface StepperFieldProps {
  id: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}

function StepperField({ id, label, hint, value, min, max, onChange }: StepperFieldProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4DEC9] bg-[#FAF7F0] px-3.5 py-2.5">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-xs font-semibold text-[#172B24]">
          {label}
        </Label>
        {hint && <p className="text-[11px] text-[#5C7065]">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="inline-flex size-8 items-center justify-center rounded-xl border border-[#DCE5DE] bg-white text-[#172B24] transition hover:bg-[#EEF5F1] disabled:opacity-40"
        >
          <Minus className="size-3.5" />
        </button>
        <span
          id={id}
          aria-live="polite"
          className="min-w-[24px] text-center text-sm font-bold text-[#064E3B]"
        >
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="inline-flex size-8 items-center justify-center rounded-xl border border-[#DCE5DE] bg-white text-[#172B24] transition hover:bg-[#EEF5F1] disabled:opacity-40"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ServiceBookingForm({ service }: { service: PublicServiceDetail }) {
  const router = useRouter();
  const { accessToken, profile } = useAuth();
  const { toast } = useToast();

  const draftStorageKey = `oorunodi_booking_draft_${service.id}`;
  const isAccommodation = service.category_slug === "accommodation";
  const isCrafts = service.category_slug === "handicrafts";

  const catDetails = useMemo(
    () => (service.category_details ?? {}) as Record<string, unknown>,
    [service.category_details]
  );
  const timeSlots = useMemo(
    () => service.availability?.time_slots ?? [],
    [service.availability?.time_slots]
  );

  const todayIso = toIsoDate(new Date());
  const defaultCheckIn = addDaysIso(todayIso, 1);
  const defaultCheckOut = addDaysIso(todayIso, 2);

  const [pricingId, setPricingId] = useState(service.pricing[0]?.id ?? "");
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [dayMap, setDayMap] = useState<Map<string, ServiceDateAvailabilityOut>>(new Map());
  const [bookingWindowDays, setBookingWindowDays] = useState(service.booking_window_days ?? 180);
  const [tempUnavailable, setTempUnavailable] = useState(
    Boolean(service.availability?.is_temporarily_unavailable)
  );
  const [unavailReason, setUnavailReason] = useState<string | null>(
    service.availability?.unavailability_reason ?? null
  );
  const [maxBookableFallback, setMaxBookableFallback] = useState<number>(
    service.availability?.default_capacity ?? 10
  );

  const [startDate, setStartDate] = useState(defaultCheckIn);
  const [endDate, setEndDate] = useState(defaultCheckOut);
  const [selectingCheckout, setSelectingCheckout] = useState(false);

  const [roomsCount, setRoomsCount] = useState(1);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [guestName, setGuestName] = useState(profile?.full_name ?? "");
  const [guestPhone, setGuestPhone] = useState(profile?.phone ?? "");
  const [specialRequests, setSpecialRequests] = useState("");

  const [timeSlot, setTimeSlot] = useState(
    timeSlots[0]?.slot_label ??
      String(catDetails.session_timing ?? catDetails.meal_timings ?? "Morning Session")
  );
  const [durationHours, setDurationHours] = useState(
    Number(catDetails.tour_duration_hours ?? 4) || 4
  );
  const [meetingLocation, setMeetingLocation] = useState(
    String(
      catDetails.meeting_location ?? service.location_label ?? service.locality ?? "Main Entrance"
    )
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
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<{
    bookingId: string;
    orderId: string;
    state: PaymentMessageState;
    message?: string;
  } | null>(null);
  const idempotencyKeyRef = useRef<{ signature: string; key: string } | null>(null);
  const initialDatePickedRef = useRef(false);

  // Pre-fill signed-in tourist name/phone cleanly
  useEffect(() => {
    if (profile?.full_name && !guestName) setGuestName(profile.full_name);
    if (profile?.phone && !guestPhone) setGuestPhone(profile.phone);
  }, [profile?.full_name, profile?.phone, guestName, guestPhone]);

  // Restore saved booking draft after returning from login
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Record<string, unknown>;
      if (typeof saved.pricingId === "string") setPricingId(saved.pricingId);
      if (typeof saved.startDate === "string") {
        setStartDate(saved.startDate);
        initialDatePickedRef.current = true;
      }
      if (typeof saved.endDate === "string") setEndDate(saved.endDate);
      if (typeof saved.roomsCount === "number") setRoomsCount(saved.roomsCount);
      if (typeof saved.adults === "number") setAdults(saved.adults);
      if (typeof saved.children === "number") setChildren(saved.children);
      if (typeof saved.participantCount === "number") setParticipantCount(saved.participantCount);
      if (typeof saved.timeSlot === "string") setTimeSlot(saved.timeSlot);
      if (typeof saved.durationHours === "number") setDurationHours(saved.durationHours);
      if (typeof saved.meetingLocation === "string") setMeetingLocation(saved.meetingLocation);
      if (typeof saved.selectedMealOptions === "string") {
        setSelectedMealOptions(saved.selectedMealOptions);
      }
      if (typeof saved.safetyAcknowledged === "boolean") {
        setSafetyAcknowledged(saved.safetyAcknowledged);
      }
      if (typeof saved.pickupLocation === "string") setPickupLocation(saved.pickupLocation);
      if (typeof saved.dropoffLocation === "string") setDropoffLocation(saved.dropoffLocation);
      if (saved.fulfillmentMethod === "pickup" || saved.fulfillmentMethod === "local_delivery") {
        setFulfillmentMethod(saved.fulfillmentMethod);
      }
      if (typeof saved.deliveryAddress === "string") setDeliveryAddress(saved.deliveryAddress);
      if (typeof saved.specialRequests === "string") setSpecialRequests(saved.specialRequests);
      window.sessionStorage.removeItem(draftStorageKey);
    } catch {
      // ignore corrupted draft
    }
  }, [draftStorageKey]);

  // Load monthly calendar inventory + per-date INR pricing
  useEffect(() => {
    const monthStartIso = toIsoDate(calendarMonth);
    const effectiveStart = monthStartIso < todayIso ? todayIso : monthStartIso;
    let active = true;
    fetchServiceAvailabilityCalendar(service.id, {
      startDate: effectiveStart,
      days: 45,
      pricingId: pricingId || null,
    })
      .then((res) => {
        if (!active) return;
        const cal = res.data;
        setTempUnavailable(cal.is_temporarily_unavailable);
        setUnavailReason(cal.unavailability_reason ?? null);
        setMaxBookableFallback(cal.max_bookable_quantity);
        if (cal.booking_window_days) setBookingWindowDays(cal.booking_window_days);

        setDayMap((prev) => {
          const next = new Map(prev);
          for (const d of cal.days) {
            next.set(d.date, d);
          }
          return next;
        });

        if (!initialDatePickedRef.current) {
          const firstOpen = cal.days.find((d) => d.is_available);
          if (firstOpen) {
            initialDatePickedRef.current = true;
            setStartDate(firstOpen.date);
            setEndDate(addDaysIso(firstOpen.date, 1));
            const openSlot = firstOpen.slots.find((s) => s.remaining_capacity > 0);
            if (openSlot) setTimeSlot(openSlot.slot_label);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [service.id, calendarMonth, pricingId, todayIso]);

  const stayNights = useMemo(
    () => (isAccommodation ? enumerateStayNights(startDate, endDate) : [startDate]),
    [isAccommodation, startDate, endDate]
  );

  const maxAllowedUnits = useMemo(() => {
    if (isAccommodation) {
      let minRooms = maxBookableFallback;
      for (const n of stayNights) {
        const info = dayMap.get(n);
        if (info) {
          minRooms = Math.min(minRooms, info.remaining_capacity);
        }
      }
      return Math.max(1, minRooms);
    }
    const dayInfo = dayMap.get(startDate);
    return Math.max(1, dayInfo?.remaining_capacity ?? maxBookableFallback);
  }, [isAccommodation, stayNights, dayMap, startDate, maxBookableFallback]);

  const maxGuestsPerRoom = Number(catDetails.max_guests ?? 4) || 4;
  const maxTotalGuests = isAccommodation
    ? maxGuestsPerRoom * roomsCount
    : Number(
        catDetails.passenger_capacity ??
          catDetails.participant_capacity ??
          catDetails.max_group_size ??
          maxAllowedUnits
      ) || maxAllowedUnits;

  // Enforce room & guest bounds automatically when selection changes
  useEffect(() => {
    if (isAccommodation) {
      const clampedRooms = Math.min(roomsCount, maxAllowedUnits);
      if (clampedRooms !== roomsCount) setRoomsCount(clampedRooms);
      const maxForRooms = maxGuestsPerRoom * clampedRooms;
      if (adults + children > maxForRooms) {
        const nextAdults = Math.min(adults, maxForRooms);
        const nextChildren = Math.max(0, maxForRooms - nextAdults);
        if (nextAdults !== adults) setAdults(Math.max(1, nextAdults));
        if (nextChildren !== children) setChildren(nextChildren);
      }
    } else if (participantCount > maxAllowedUnits) {
      setParticipantCount(maxAllowedUnits);
    }
  }, [
    isAccommodation,
    roomsCount,
    maxAllowedUnits,
    maxGuestsPerRoom,
    adults,
    children,
    participantCount,
  ]);

  const selectedDayInfo = dayMap.get(startDate) ?? null;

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

  // Automatic debounced live quote calculation whenever inputs change
  const quoteSignature = JSON.stringify({
    serviceId: service.id,
    pricingId,
    builtPayload,
  });

  useEffect(() => {
    if (service.pricing.length === 0 || tempUnavailable) {
      setQuote(null);
      return;
    }
    if (isAccommodation && (!endDate || endDate <= startDate)) {
      setQuote(null);
      return;
    }
    // Wait until safety acknowledgement on adventure ONLY when clicking Pay OR preview pricing safely
    let active = true;
    setQuoting(true);
    setErrorMsg(null);

    const timer = window.setTimeout(() => {
      const quotePayload =
        service.category_slug === "adventure-tourism" && !safetyAcknowledged
          ? { ...builtPayload, safety_acknowledged: true }
          : builtPayload;

      fetchBookingQuote({
        service_id: service.id,
        pricing_id: pricingId || null,
        category_payload: quotePayload,
      })
        .then((res) => {
          if (!active) return;
          setQuote(res.data);
          if (!res.data.is_available) {
            setErrorMsg(res.data.availability_message || STANDARD_ERROR_MESSAGES.serviceUnavailable);
          }
        })
        .catch((err) => {
          if (!active) return;
          setQuote(null);
          setErrorMsg(getUserFriendlyErrorMessage(err, "booking"));
        })
        .finally(() => {
          if (active) setQuoting(false);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteSignature, tempUnavailable]);

  const monthCells = useMemo(() => {
    const y = calendarMonth.getFullYear();
    const m = calendarMonth.getMonth();
    const first = new Date(y, m, 1);
    const blanks = (first.getDay() + 6) % 7;
    const totalDays = new Date(y, m + 1, 0).getDate();
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < blanks; i++) cells.push({ iso: null, dayNum: null });
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ iso: toIsoDate(new Date(y, m, d)), dayNum: d });
    }
    return cells;
  }, [calendarMonth]);

  const windowMaxIso = addDaysIso(todayIso, bookingWindowDays);

  const handleCalendarDateSelect = useCallback(
    (iso: string) => {
      if (iso < todayIso || iso > windowMaxIso) return;
      const dayInfo = dayMap.get(iso);

      if (!isAccommodation) {
        if (dayInfo && !dayInfo.is_available) return;
        setStartDate(iso);
        setErrorMsg(null);
        return;
      }

      // Accommodation Check-in / Check-out selection:
      // Allow valid check-out date even if check-out date's overnight inventory is 0,
      // while validating that EVERY stay night in [check_in .. check_out - 1] is available.
      if (!selectingCheckout || iso <= startDate) {
        if (dayInfo && !dayInfo.is_available) return;
        setStartDate(iso);
        setEndDate(addDaysIso(iso, 1));
        setSelectingCheckout(true);
        setErrorMsg(null);
        return;
      }

      const candidateNights = enumerateStayNights(startDate, iso);
      const blockedNight = candidateNights.find((n) => {
        const info = dayMap.get(n);
        return info ? !info.is_available : false;
      });
      if (blockedNight) {
        setErrorMsg(
          `Date ${blockedNight} inside your stay range is sold out or blocked. Starting new check-in from ${iso}.`
        );
        if (!dayInfo || dayInfo.is_available) {
          setStartDate(iso);
          setEndDate(addDaysIso(iso, 1));
          setSelectingCheckout(true);
        }
        return;
      }

      setEndDate(iso);
      setSelectingCheckout(false);
      setErrorMsg(null);
    },
    [todayIso, windowMaxIso, dayMap, isAccommodation, selectingCheckout, startDate]
  );

  const persistBookingDraftForLogin = () => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          pricingId,
          startDate,
          endDate,
          roomsCount,
          adults,
          children,
          participantCount,
          timeSlot,
          durationHours,
          meetingLocation,
          selectedMealOptions,
          safetyAcknowledged,
          pickupLocation,
          dropoffLocation,
          fulfillmentMethod,
          deliveryAddress,
          specialRequests,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  };

  const handleCheckPendingOrder = async () => {
    if (!accessToken || !pendingOrder) return;
    setSubmitting(true);
    setVerifyingPayment(true);
    try {
      const verified = await verifyCashfreeOrder(accessToken, pendingOrder.orderId);
      if (
        verified.data.payment_status_snapshot === "captured" ||
        verified.data.status === "confirmed"
      ) {
        try {
          window.sessionStorage.setItem(`oorunodi_celebrate_${pendingOrder.bookingId}`, "1");
        } catch {
          // ignore
        }
        setPendingOrder({
          ...pendingOrder,
          state: "captured",
          message: `Booking Confirmed (${verified.data.booking_ref}).`,
        });
        toast({
          title: `Booking Confirmed (${verified.data.booking_ref})`,
          description: "Payment verified! Your QR voucher is ready.",
          variant: "success",
        });
        router.push(`/tourist/bookings?booking=${pendingOrder.bookingId}`);
      } else {
        setPendingOrder({
          ...pendingOrder,
          state: "pending_verification",
          message: STANDARD_ERROR_MESSAGES.paymentPending,
        });
      }
    } catch (err) {
      setErrorMsg(getUserFriendlyErrorMessage(err, "payment"));
    } finally {
      setVerifyingPayment(false);
      setSubmitting(false);
    }
  };

  const handleInstantBookAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!accessToken || !profile) {
      persistBookingDraftForLogin();
      router.push(
        `/login?reason=auth_required&next=${encodeURIComponent(
          `/services/${service.slug}/book?resume=1`
        )}`
      );
      return;
    }
    if (!profile.roles.includes("tourist")) {
      setErrorMsg("Sign in with a Tourist account to book experiences.");
      return;
    }
    if (service.category_slug === "adventure-tourism" && !safetyAcknowledged) {
      setErrorMsg("Please confirm participant safety & eligibility requirements.");
      return;
    }
    if (pendingOrder?.state === "pending_verification") {
      setErrorMsg(STANDARD_ERROR_MESSAGES.paymentPending);
      return;
    }

    const signature = quoteSignature;
    if (!idempotencyKeyRef.current || idempotencyKeyRef.current.signature !== signature) {
      const randomPart =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().slice(0, 12)
          : String(Date.now());
      idempotencyKeyRef.current = {
        signature,
        key: `bk-${service.id.slice(0, 8)}-${randomPart}`,
      };
    }

    setSubmitting(true);
    try {
      const bkRes = await createBookingRequest(accessToken, {
        service_id: service.id,
        pricing_id: pricingId || null,
        category_payload: builtPayload,
        idempotency_key: idempotencyKeyRef.current.key,
      });
      const bookingId = bkRes.data.id;

      try {
        const orderRes = await createCashfreeOrder(accessToken, bookingId);
        const { order_id, payment_session_id } = orderRes.data;
        const checkout = await openCashfreeSandboxCheckout(payment_session_id);
        if (checkout.error) {
          toast({
            title: "Payment not completed",
            description: STANDARD_ERROR_MESSAGES.paymentFailed,
          });
        }
        setVerifyingPayment(true);
        const verified = await verifyCashfreeOrder(accessToken, order_id);
        setVerifyingPayment(false);
        if (
          verified.data.payment_status_snapshot === "captured" ||
          verified.data.status === "confirmed"
        ) {
          idempotencyKeyRef.current = null;
          try {
            window.sessionStorage.setItem(`oorunodi_celebrate_${bookingId}`, "1");
          } catch {
            // ignore
          }
          toast({
            title: `Booking Confirmed (${verified.data.booking_ref})`,
            description: "Payment verified! Your QR check-in voucher is ready.",
            variant: "success",
          });
          router.push(`/tourist/bookings?booking=${bookingId}`);
          return;
        }
        setPendingOrder({
          bookingId,
          orderId: order_id,
          state: "pending_verification",
          message: STANDARD_ERROR_MESSAGES.paymentPending,
        });
      } catch (payErr) {
        setVerifyingPayment(false);
        const payMsg = getUserFriendlyErrorMessage(payErr, "payment");
        toast({
          title: `Booking Held (${bkRes.data.booking_ref})`,
          description: payMsg,
        });
        router.push(`/tourist/bookings?booking=${bookingId}`);
      }
    } catch (err) {
      setErrorMsg(getUserFriendlyErrorMessage(err, "booking"));
    } finally {
      setSubmitting(false);
    }
  };

  if (service.pricing.length === 0) {
    return null;
  }

  const mealOptionsList: string[] = Array.isArray(catDetails.meal_types)
    ? catDetails.meal_types.map(String)
    : Array.isArray(catDetails.menu_items)
      ? catDetails.menu_items.map(String)
      : [];

  const canPay = Boolean(
    !quoting && !submitting && !tempUnavailable && (!quote || quote.is_available)
  );

  return (
    <Card className="border-[#DFD8CA] bg-white shadow-sm">
      <CardHeader className="border-b border-[#EDE8D8] pb-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg text-[#172B24]">
            {isCrafts ? "Complete Your Craft Order" : "Select Dates, Options & Checkout"}
          </CardTitle>
          <Badge variant="gold" className="text-[10px]">
            TEST MODE
          </Badge>
        </div>
        <p className="text-xs text-[#5C7065]">
          Live availability verification, automatic INR pricing, and instant Cashfree confirmation.
        </p>
      </CardHeader>

      <CardContent className="pt-5">
        {tempUnavailable ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            This service is temporarily paused
            {unavailReason ? `: ${unavailReason}` : "."}
          </div>
        ) : (
          <form onSubmit={handleInstantBookAndPay} className="space-y-5 text-xs">
            {service.pricing.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="bk-pricing-tier" className="font-semibold text-[#172B24]">
                  Rate / Package Option
                </Label>
                <select
                  id="bk-pricing-tier"
                  value={pricingId}
                  onChange={(e) => setPricingId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-xs font-medium text-[#172B24]"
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

            {/* Monthly Interactive Price & Availability Calendar (Not shown for Crafts) */}
            {!isCrafts && (
              <div className="space-y-3 rounded-2xl border border-[#E4DEC9] bg-[#FAF7F0] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#172B24]">
                      {calendarMonth.toLocaleDateString("en-IN", {
                        month: "long",
                        year: "numeric",
                      })}
                    </p>
                    <p className="text-[11px] text-[#5C7065]">
                      {isAccommodation
                        ? selectingCheckout
                          ? `Check-in ${startDate} selected — pick your Check-out date`
                          : `Check-in: ${startDate} · Check-out: ${endDate} (${stayNights.length} night${stayNights.length === 1 ? "" : "s"})`
                        : `Selected date: ${startDate}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label="Previous calendar month"
                      onClick={() =>
                        setCalendarMonth(
                          (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                        )
                      }
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label="Next calendar month"
                      onClick={() =>
                        setCalendarMonth(
                          (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                        )
                      }
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#5C7065]">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {monthCells.map((cell, idx) => {
                    if (!cell.iso || !cell.dayNum) {
                      return <div key={`blank-${idx}`} className="min-h-[54px]" />;
                    }
                    const iso = cell.iso;
                    const info = dayMap.get(iso);
                    const isPastOrOutOfWindow = iso < todayIso || iso > windowMaxIso;
                    const isNightSelected = isAccommodation
                      ? iso >= startDate && iso < endDate
                      : iso === startDate;
                    const isCheckoutBoundary = isAccommodation && iso === endDate;
                    const isSoldOutOrBlocked = Boolean(info && !info.is_available);
                    // Allow clicking checkout date even if checkout day itself has 0 overnight inventory
                    const canClickCheckout =
                      isAccommodation && selectingCheckout && iso > startDate && !isPastOrOutOfWindow;
                    const disabled = isPastOrOutOfWindow || (isSoldOutOrBlocked && !canClickCheckout);

                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleCalendarDateSelect(iso)}
                        aria-label={`${iso}${info?.unit_price_paise ? `, ${formatPaiseToInr(info.unit_price_paise)}` : ""}`}
                        className={`flex min-h-[56px] flex-col justify-between rounded-xl border p-1.5 text-left transition ${
                          isPastOrOutOfWindow
                            ? "cursor-not-allowed border-transparent bg-white/40 text-slate-300"
                            : isNightSelected || isCheckoutBoundary
                              ? "border-[#064E3B] bg-[#064E3B] text-white"
                              : isSoldOutOrBlocked
                                ? "border-rose-200 bg-rose-50/70 text-rose-400"
                                : "border-[#E4DEC9] bg-white text-[#172B24] hover:border-[#126B45]"
                        }`}
                      >
                        <span className="text-[11px] font-bold">{cell.dayNum}</span>
                        {!isPastOrOutOfWindow && (
                          <span
                            className={`truncate text-[9px] font-semibold ${
                              isNightSelected || isCheckoutBoundary
                                ? "text-[#F5B700]"
                                : isSoldOutOrBlocked
                                  ? "text-rose-500"
                                  : "text-[#126B45]"
                            }`}
                          >
                            {isCheckoutBoundary
                              ? "Out"
                              : isSoldOutOrBlocked
                                ? info?.is_blocked
                                  ? "Closed"
                                  : "Full"
                                : info?.unit_price_paise
                                  ? `₹${Math.round(info.unit_price_paise / 100)}`
                                  : "Open"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Category-Specific Form Fields */}
            {isAccommodation ? (
              <div className="space-y-3">
                <StepperField
                  id="bk-rooms"
                  label="Rooms"
                  hint={`${maxAllowedUnits} room(s) available for stay`}
                  value={roomsCount}
                  min={1}
                  max={maxAllowedUnits}
                  onChange={setRoomsCount}
                />
                <StepperField
                  id="bk-adults"
                  label="Adults"
                  hint={`Max ${maxTotalGuests} total guests (${maxGuestsPerRoom}/room)`}
                  value={adults}
                  min={1}
                  max={Math.max(1, maxTotalGuests - children)}
                  onChange={setAdults}
                />
                <StepperField
                  id="bk-children"
                  label="Children"
                  hint="Ages 0–12 staying with adults"
                  value={children}
                  min={0}
                  max={Math.max(0, maxTotalGuests - adults)}
                  onChange={setChildren}
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    id="bk-guest-name"
                    label="Primary Guest Name"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Full name"
                  />
                  <Input
                    id="bk-guest-phone"
                    label="Contact Phone"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit mobile"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bk-requests">Special Requests (Optional)</Label>
                  <Textarea
                    id="bk-requests"
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Arrival timing, dietary preferences..."
                  />
                </div>
              </div>
            ) : isCrafts ? (
              <div className="space-y-3">
                <StepperField
                  id="bk-craft-qty"
                  label="Quantity"
                  hint={`${maxAllowedUnits} available in workshop stock`}
                  value={participantCount}
                  min={1}
                  max={maxAllowedUnits}
                  onChange={setParticipantCount}
                />
                <div className="space-y-1">
                  <Label htmlFor="bk-fulfill">Fulfilment Option</Label>
                  <select
                    id="bk-fulfill"
                    value={fulfillmentMethod}
                    onChange={(e) =>
                      setFulfillmentMethod(e.target.value as "pickup" | "local_delivery")
                    }
                    className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-xs text-[#172B24]"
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
              </div>
            ) : (
              <div className="space-y-3">
                <StepperField
                  id="bk-qty"
                  label={service.category_slug === "transportation" ? "Passengers" : "Participants / Guests"}
                  hint={`Max ${maxTotalGuests} per booking`}
                  value={participantCount}
                  min={1}
                  max={Math.max(1, maxTotalGuests)}
                  onChange={setParticipantCount}
                />

                {service.category_slug === "transportation" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      id="bk-pickup"
                      label="Pickup Location"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                    />
                    <Input
                      id="bk-dropoff"
                      label="Drop-off Location"
                      value={dropoffLocation}
                      onChange={(e) => setDropoffLocation(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label htmlFor="bk-slot">Available Session / Time Slot</Label>
                    {liveSlots.length > 0 ? (
                      <select
                        id="bk-slot"
                        value={timeSlot}
                        onChange={(e) => setTimeSlot(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-xs text-[#172B24]"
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
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      id="bk-dur"
                      label="Duration (Hours)"
                      type="number"
                      min={1}
                      max={24}
                      value={String(durationHours)}
                      onChange={(e) => setDurationHours(Math.max(1, Number(e.target.value) || 1))}
                    />
                    <Input
                      id="bk-meet"
                      label="Meeting Location"
                      value={meetingLocation}
                      onChange={(e) => setMeetingLocation(e.target.value)}
                    />
                  </div>
                )}

                {service.category_slug === "local-food" && (
                  <div className="space-y-1">
                    <Label htmlFor="bk-meal">Reservation / Meal Option</Label>
                    {mealOptionsList.length > 0 ? (
                      <select
                        id="bk-meal"
                        value={selectedMealOptions}
                        onChange={(e) => setSelectedMealOptions(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-xs text-[#172B24]"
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
                  <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                    <input
                      type="checkbox"
                      checked={safetyAcknowledged}
                      onChange={(e) => setSafetyAcknowledged(e.target.checked)}
                      className="mt-0.5 accent-[#064E3B]"
                    />
                    <span>
                      I confirm participants satisfy age/fitness requirements (
                      {String(catDetails.safety_instructions ?? "Follow certified guide instructions")}).
                    </span>
                  </label>
                )}
              </div>
            )}

            <FormErrorMessage message={errorMsg} />

            {verifyingPayment && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2.5 rounded-xl border border-[#126B45]/30 bg-[#EEF5F1] p-3 text-xs font-medium text-[#064E3B]"
              >
                <ShieldCheck className="size-4 shrink-0 animate-pulse text-[#126B45]" />
                <span>Verifying your payment. Please do not close this page or pay again.</span>
              </div>
            )}

            {pendingOrder && (
              <PaymentStatusMessage
                state={pendingOrder.state}
                message={pendingOrder.message}
                checking={submitting}
                onCheckStatus={() => void handleCheckPendingOrder()}
              />
            )}

            {/* Automatic Live Backend Quote Summary */}
            <div className="space-y-2 rounded-2xl border border-[#126B45]/25 bg-[#F8FAF9] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#172B24]">Live Price Breakdown</span>
                {quoting ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#126B45]">
                    <Loader2 className="size-3 animate-spin" />
                    Updating...
                  </span>
                ) : quote ? (
                  <Badge variant={quote.is_available ? "forest" : "sunset"}>
                    {quote.is_available ? `${quote.remaining_capacity} left` : "Unavailable"}
                  </Badge>
                ) : null}
              </div>

              {quote && (
                <div className="space-y-1.5 border-t border-[#E4DEC9] pt-2">
                  {quote.nightly_breakdown && quote.nightly_breakdown.length > 0 ? (
                    <div className="space-y-1 text-[11px] text-[#5C7065]">
                      {quote.nightly_breakdown.map((nb) => (
                        <div key={nb.date} className="flex justify-between">
                          <span>
                            {nb.date} ({nb.rooms_count} room{nb.rooms_count === 1 ? "" : "s"}
                            {nb.season_name ? ` · ${nb.season_name}` : ""})
                          </span>
                          <span>{formatPaiseToInr(nb.line_total_paise)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex justify-between text-[#35473E]">
                      <span>
                        {quote.pricing_label} ({quote.quantity} × {quote.nights_or_units})
                      </span>
                      <span>{formatPaiseToInr(quote.subtotal_paise)}</span>
                    </div>
                  )}

                  {quote.discount_paise > 0 && (
                    <div className="flex justify-between text-[#126B45]">
                      <span>Partner Discount</span>
                      <span>-{formatPaiseToInr(quote.discount_paise)}</span>
                    </div>
                  )}
                  {quote.tax_paise > 0 && (
                    <div className="flex justify-between text-[#5C7065]">
                      <span>Applicable Taxes &amp; Fees</span>
                      <span>{formatPaiseToInr(quote.tax_paise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#E4DEC9] pt-1.5 text-sm font-bold text-[#064E3B]">
                    <span>Final Payable Amount</span>
                    <span>{formatPaiseToInr(quote.total_paise)}</span>
                  </div>
                </div>
              )}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={!canPay}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CalendarCheck className="size-4" />
              )}
              {accessToken
                ? isCrafts
                  ? "Confirm Order & Pay Now"
                  : "Confirm Booking & Pay Now"
                : "Sign In to Continue Checkout"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
