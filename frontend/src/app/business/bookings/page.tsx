"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Loader2,
  QrCode,
  ScanLine,
  Search,
} from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  completeOwnerBooking,
  fetchOwnerBookingAvailability,
  fetchOwnerBookings,
  verifyBookingQrOrRef,
} from "@/services/booking.service";
import { fetchMyBusinesses } from "@/services/business.service";
import type {
  BookingDetailOut,
  BusinessSummary,
  OwnerServiceCalendarItemOut,
} from "@/types/api";

const STATUS_FILTERS = [
  { value: "all", label: "All Bookings" },
  { value: "confirmed", label: "Confirmed & Upcoming" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled / Refunded" },
  { value: "awaiting_payment", label: "Checkout Hold" },
];

function BusinessBookingsContent({ accessToken }: BusinessSessionContextValue) {
  const { toast } = useToast();
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [businessId, setBusinessId] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [items, setItems] = useState<BookingDetailOut[]>([]);
  const [calendarItems, setCalendarItems] = useState<OwnerServiceCalendarItemOut[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // QR Scanner / Manual Verification
  const [qrTokenInput, setQrTokenInput] = useState("");
  const [manualRefInput, setManualRefInput] = useState("");
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [lastVerifiedBookingRef, setLastVerifiedBookingRef] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [bizRes, bkRes, calRes] = await Promise.all([
        fetchMyBusinesses(accessToken),
        fetchOwnerBookings(accessToken, { business_id: businessId, status: statusFilter }),
        fetchOwnerBookingAvailability(accessToken, businessId),
      ]);
      setBusinesses(bizRes.data);
      setItems(bkRes.data.items);
      setStatusCounts(bkRes.data.status_counts ?? {});
      setCalendarItems(calRes.data.services);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load booking management data.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, businessId, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleStartCameraScan = async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Camera access is not available in this browser. Paste the QR token or Booking Ref below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;
      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
        const scanTick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              setQrTokenInput(codes[0].rawValue);
              stopCamera();
              await handleVerifyQr(codes[0].rawValue, undefined);
              return;
            }
          } catch {
            // ignore transient frame error
          }
          if (streamRef.current) {
            requestAnimationFrame(() => void scanTick());
          }
        };
        requestAnimationFrame(() => void scanTick());
      }
    } catch {
      setErrorMsg("Could not start camera. Enter the Booking Reference or QR token manually.");
    }
  };

  const handleVerifyQr = async (tokenOverride?: string, refOverride?: string) => {
    const token = (tokenOverride ?? qrTokenInput).trim();
    const ref = (refOverride ?? manualRefInput).trim();
    if (!token && !ref) {
      setErrorMsg("Enter a scanned QR token or Booking Reference (ON-BK-...).");
      return;
    }
    setVerifyingQr(true);
    setErrorMsg(null);
    try {
      const res = await verifyBookingQrOrRef(accessToken, {
        verification_token: token || undefined,
        booking_ref: ref || undefined,
      });
      setQrTokenInput("");
      setManualRefInput("");
      setLastVerifiedBookingRef(res.data.booking_ref);
      toast({
        title: `Verified ${res.data.booking_ref}`,
        description: "Check-in succeeded. Booking marked In Progress.",
        variant: "success",
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "QR verification failed.");
    } finally {
      setVerifyingQr(false);
    }
  };

  const handleComplete = async (bk: BookingDetailOut) => {
    setBusyId(bk.id);
    setErrorMsg(null);
    try {
      await completeOwnerBooking(accessToken, bk.id);
      toast({
        title: `Completed ${bk.booking_ref}`,
        description: "Simulated settlement is now marked Eligible in your Earnings ledger.",
        variant: "success",
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete booking.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Booking Management & QR Check-In"
        description="Automatic instant bookings, upcoming customer calendar, remaining inventory, and QR verification."
        meta={<Badge variant="gold">TEST MODE · INSTANT BOOKING</Badge>}
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/business/availability">Manage Availability & Blocks</Link>
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Booking Management Error" message={errorMsg} />}

      {/* Booking Calendar & Remaining Availability */}
      <DashboardPanel
        title="Booking Calendar & Remaining Availability"
        description="Live 10-day capacity, blocked dates, and confirmed customer bookings across published services"
        actions={
          <Link href="/business/earnings" className="text-xs font-medium text-[#126B45] hover:underline">
            View Earnings & Settlements
          </Link>
        }
      >
        {calendarItems.length === 0 ? (
          <p className="text-xs text-slate-500">
            No published active services found. Publish a service to track live daily capacity here.
          </p>
        ) : (
          <div className="space-y-4">
            {calendarItems.map((svc) => (
              <div key={svc.service_id} className="space-y-2 rounded-lg border border-slate-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="size-3.5 text-[#126B45]" />
                    <span className="font-semibold text-slate-900">{svc.service_title}</span>
                    <span className="text-slate-500">({svc.business_name})</span>
                  </div>
                  <Badge variant={svc.is_temporarily_unavailable ? "sunset" : "forest"}>
                    {svc.is_temporarily_unavailable
                      ? "Temporarily Paused"
                      : `Default Cap: ${svc.default_capacity}`}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 lg:grid-cols-10">
                  {svc.upcoming_days.map((d) => (
                    <div
                      key={d.date}
                      className={`rounded-md border px-2 py-1.5 text-[11px] ${d.is_blocked || !d.is_available
                        ? "border-slate-200 bg-slate-100 text-slate-500"
                        : "border-emerald-200 bg-emerald-50/60 text-slate-800"
                        }`}
                    >
                      <p className="font-semibold">
                        {d.weekday} {d.date.slice(8)}
                      </p>
                      <p className="text-[10px]">
                        {d.is_blocked ? "Blocked" : `${d.remaining_capacity}/${d.total_capacity} left`}
                      </p>
                      {d.confirmed_bookings_count > 0 && (
                        <p className="text-[10px] font-medium text-[#126B45]">
                          {d.confirmed_bookings_count} booked
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </DashboardPanel>

      {/* QR Scanner & Manual Check-In Panel */}
      <DashboardPanel
        title="QR Verification & Manual Check-In"
        description="Verify confirmed customer tickets on scheduled dates without duplicate redemption"
        actions={
          !cameraActive ? (
            <Button type="button" size="sm" variant="secondary" onClick={handleStartCameraScan}>
              <Camera className="size-3.5" />
              Scan with Camera
            </Button>
          ) : (
            <Button type="button" size="sm" variant="destructive" onClick={stopCamera}>
              Stop Camera
            </Button>
          )
        }
      >
        <div className="space-y-4">
          {cameraActive && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-black">
              <video ref={videoRef} className="max-h-56 w-full object-cover" muted playsInline />
            </div>
          )}
          {lastVerifiedBookingRef && (
            <div
              role="status"
              className="oon-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-[#064E3B]"
            >
              <CheckCircle2 className="oon-pop-subtle size-4 shrink-0 text-[#126B45]" />
              <span>
                Check-in verified for{" "}
                <span className="font-mono font-bold">{lastVerifiedBookingRef}</span>. Booking marked
                In Progress.
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="space-y-1 md:col-span-5">
              <Label htmlFor="qr-token-input">Scanned QR Token</Label>
              <Input
                id="qr-token-input"
                value={qrTokenInput}
                onChange={(e) => setQrTokenInput(e.target.value)}
                placeholder="ONQR1.ON-BK-..."
              />
            </div>
            <div className="space-y-1 md:col-span-4">
              <Label htmlFor="manual-bk-ref">Or Manual Booking Reference</Label>
              <Input
                id="manual-bk-ref"
                value={manualRefInput}
                onChange={(e) => setManualRefInput(e.target.value)}
                placeholder="ON-BK-2026-000001"
              />
            </div>
            <div className="flex items-end md:col-span-3">
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="w-full"
                disabled={verifyingQr}
                onClick={() => void handleVerifyQr()}
              >
                {verifyingQr ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <ScanLine className="size-3.5" />
                )}
                Verify Check-In
              </Button>
            </div>
          </div>
        </div>
      </DashboardPanel>

      {/* Filters */}
      <DashboardPanel contentClassName="p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[#5C7065]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref, guest, or service..."
              aria-label="Search bookings"
              className="h-9 w-full rounded-xl border border-[#DCE5DE] bg-[#FAF7F0] pr-3 pl-8 text-xs text-[#172B24] placeholder:text-[#7B8982] focus:border-[#064E3B] focus:bg-white focus:outline-none"
            />
          </div>
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by booking date"
            className="h-9 text-xs"
          />
          {businesses.length > 1 ? (
            <select
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
              aria-label="Filter by business"
              className="h-9 rounded-xl border border-[#DCE5DE] bg-white px-3 text-xs text-[#172B24]"
            >
              <option value="all">All Owned Businesses</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.business_name}
                </option>
              ))}
            </select>
          ) : (
            <div />
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => {
            const cnt = f.value === "all" ? undefined : statusCounts[f.value] ?? 0;
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#064E3B] bg-[#064E3B] text-white"
                    : "border-[#E4DEC9] bg-white text-[#35473E] hover:bg-[#FAF7F0]"
                }`}
              >
                {f.label}
                {cnt !== undefined ? ` (${cnt})` : ""}
              </button>
            );
          })}
        </div>
      </DashboardPanel>

      {(() => {
        const q = searchQuery.trim().toLowerCase();
        const visibleItems = items.filter((bk) => {
          if (dateFilter && bk.service_start_date !== dateFilter) return false;
          if (!q) return true;
          const hay = [
            bk.booking_ref,
            bk.tourist_name ?? "",
            bk.tourist_phone ?? "",
            bk.tourist_email ?? "",
            bk.service_title ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });

        if (loading) {
          return (
            <div className="flex items-center gap-2 rounded-2xl border border-[#E4DEC9] bg-white p-6 text-xs text-[#5C7065]">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading bookings...
            </div>
          );
        }

        if (visibleItems.length === 0) {
          return (
            <EmptyState
              title="No bookings match this filter"
              description="Confirmed instant customer bookings appear automatically after Cashfree payment verification."
              icon={<QrCode className="size-6" />}
            />
          );
        }

        return (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-2xl border border-[#E4DEC9] bg-white lg:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EDE8D8] bg-[#FAF7F0] text-[11px] font-semibold text-[#5C7065] uppercase">
                  <tr>
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Dates &amp; Guests</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Total / Comm / Net</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8D8]">
                  {visibleItems.map((bk) => (
                    <tr key={bk.id} className="hover:bg-[#FAF7F0]/50">
                      <td className="px-4 py-3 font-mono font-semibold text-[#064E3B] whitespace-nowrap">
                        {bk.booking_ref}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {bk.service_image_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={bk.service_image_url}
                              alt={bk.service_title ?? "Service"}
                              className="size-10 shrink-0 rounded-lg border border-[#E4DEC9] object-cover"
                            />
                          ) : (
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#EEF5F1] text-[10px] font-bold text-[#064E3B]">
                              ON
                            </div>
                          )}
                          <span className="max-w-[180px] truncate font-semibold text-[#172B24]">
                            {bk.service_title ?? "Service"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#172B24]">{bk.tourist_name ?? "Traveler"}</p>
                        <p className="text-[11px] text-[#5C7065]">
                          {bk.tourist_phone || bk.tourist_email || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-[#172B24]">
                          {bk.service_start_date}
                          {bk.service_end_date && bk.service_end_date !== bk.service_start_date
                            ? ` → ${bk.service_end_date}`
                            : ""}
                        </p>
                        <p className="text-[11px] text-[#5C7065]">
                          {bk.quantity} unit · {bk.guest_count} guest(s)
                          {bk.service_time_slot ? ` · ${bk.service_time_slot}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge
                            variant={
                              bk.status === "confirmed" ||
                              bk.status === "completed" ||
                              bk.status === "in_progress"
                                ? "forest"
                                : bk.status === "awaiting_payment"
                                  ? "gold"
                                  : "sunset"
                            }
                            className="capitalize"
                          >
                            {bk.status.replace(/_/g, " ")}
                          </Badge>
                          <span className="text-[10px] text-[#5C7065] capitalize">
                            Pay: {bk.payment_status_snapshot}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-[#172B24]">
                          {formatPaiseToInr(bk.total_paise)}
                        </p>
                        <p className="text-[11px] text-[#5C7065]">
                          Comm {formatPaiseToInr(bk.platform_commission_paise)} ·{" "}
                          <strong className="text-[#064E3B]">
                            Net {formatPaiseToInr(bk.business_earnings_paise)}
                          </strong>
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {bk.status === "confirmed" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={verifyingQr}
                              onClick={() => void handleVerifyQr(undefined, bk.booking_ref)}
                            >
                              <ScanLine className="size-3.5" />
                              Check In
                            </Button>
                          )}
                          {(bk.status === "confirmed" || bk.status === "in_progress") && (
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={busyId === bk.id}
                              onClick={() => void handleComplete(bk)}
                            >
                              {busyId === bk.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-3.5" />
                              )}
                              Complete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-3 lg:hidden">
              {visibleItems.map((bk) => (
                <DashboardPanel
                  key={bk.id}
                  title={`${bk.booking_ref} — ${bk.service_title ?? "Service"}`}
                  description={`${bk.tourist_name ?? "Traveler"} (${bk.tourist_phone ?? bk.tourist_email ?? ""}) · ${bk.service_start_date ?? ""}`}
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          bk.status === "confirmed" ||
                          bk.status === "completed" ||
                          bk.status === "in_progress"
                            ? "forest"
                            : bk.status === "awaiting_payment"
                              ? "gold"
                              : "sunset"
                        }
                        className="capitalize"
                      >
                        {bk.status.replace(/_/g, " ")}
                      </Badge>
                      <Badge variant="neutral" className="capitalize">
                        Pay: {bk.payment_status_snapshot}
                      </Badge>
                    </div>
                  }
                >
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#EDE8D8] bg-[#FAF7F0] p-3">
                      <div>
                        <p className="text-[11px] text-[#5C7065]">Total Paid</p>
                        <p className="font-bold text-[#172B24]">{formatPaiseToInr(bk.total_paise)}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#5C7065]">Net Earnings</p>
                        <p className="font-bold text-[#064E3B]">
                          {formatPaiseToInr(bk.business_earnings_paise)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#5C7065]">Commission</p>
                        <p className="font-medium text-[#35473E]">
                          {formatPaiseToInr(bk.platform_commission_paise)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#5C7065]">Units / Guests</p>
                        <p className="font-medium text-[#35473E]">
                          {bk.quantity} unit · {bk.guest_count} guest(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {bk.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={verifyingQr}
                          onClick={() => void handleVerifyQr(undefined, bk.booking_ref)}
                        >
                          <ScanLine className="size-3.5" />
                          Check In (Ref)
                        </Button>
                      )}
                      {(bk.status === "confirmed" || bk.status === "in_progress") && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busyId === bk.id}
                          onClick={() => void handleComplete(bk)}
                        >
                          {busyId === bk.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="size-3.5" />
                          )}
                          Mark Completed
                        </Button>
                      )}
                    </div>
                  </div>
                </DashboardPanel>
              ))}
            </div>
          </>
        );
      })()}
    </div>
  );
}

export default function BusinessBookingsPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Booking Management" },
      ]}
    >
      {(ctx) => <BusinessBookingsContent {...ctx} />}
    </BusinessGuardShell>
  );
}
