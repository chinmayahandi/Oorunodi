"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Loader2,
  MailCheck,
  MapPin,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { formatPaiseToInr } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { BookingDetailOut } from "@/types/api";

export type ConfirmationViewState = "verifying" | "confirmed" | "pending" | "failed";

export interface BookingConfirmationExperienceProps {
  state: ConfirmationViewState;
  booking?: BookingDetailOut | null;
  celebrateOnce?: boolean;
  canRetryPayment?: boolean;
  busy?: boolean;
  statusMessage?: string | null;
  onCheckStatus?: () => void;
  onRetryPayment?: () => void;
  onViewTrip?: () => void;
  onDownloadVoucher?: () => void;
  onDownloadReceipt?: () => void;
  onContinueExploring?: () => void;
  className?: string;
}

const CONFETTI_SPECS: ReadonlyArray<{
  left: string;
  tx: string;
  ty: string;
  rot: string;
  color: string;
  shape: "rect" | "dot";
}> = [
  { left: "16%", tx: "-48px", ty: "92px", rot: "210deg", color: "#126B45", shape: "rect" },
  { left: "22%", tx: "-34px", ty: "110px", rot: "-170deg", color: "#F5B700", shape: "dot" },
  { left: "28%", tx: "-22px", ty: "88px", rot: "145deg", color: "#064E3B", shape: "rect" },
  { left: "34%", tx: "-18px", ty: "120px", rot: "280deg", color: "#F5B700", shape: "rect" },
  { left: "40%", tx: "-10px", ty: "96px", rot: "-220deg", color: "#126B45", shape: "dot" },
  { left: "46%", tx: "-6px", ty: "114px", rot: "190deg", color: "#F5B700", shape: "rect" },
  { left: "50%", tx: "4px", ty: "102px", rot: "-140deg", color: "#064E3B", shape: "dot" },
  { left: "54%", tx: "12px", ty: "118px", rot: "250deg", color: "#126B45", shape: "rect" },
  { left: "60%", tx: "18px", ty: "94px", rot: "-260deg", color: "#F5B700", shape: "rect" },
  { left: "66%", tx: "26px", ty: "112px", rot: "175deg", color: "#064E3B", shape: "dot" },
  { left: "72%", tx: "34px", ty: "90px", rot: "-195deg", color: "#126B45", shape: "rect" },
  { left: "78%", tx: "44px", ty: "108px", rot: "235deg", color: "#F5B700", shape: "dot" },
  { left: "84%", tx: "52px", ty: "96px", rot: "-155deg", color: "#064E3B", shape: "rect" },
  { left: "32%", tx: "-40px", ty: "76px", rot: "125deg", color: "#126B45", shape: "dot" },
  { left: "52%", tx: "-16px", ty: "82px", rot: "-115deg", color: "#F5B700", shape: "rect" },
  { left: "68%", tx: "38px", ty: "80px", rot: "160deg", color: "#F5B700", shape: "rect" },
];

function formatScheduleLabel(booking: BookingDetailOut): string {
  const start = booking.service_start_date;
  const end = booking.service_end_date;
  const slot = booking.service_time_slot;
  const datePart =
    start && end && start !== end ? `${start} to ${end}` : start || "Scheduled on arrival";
  return slot ? `${datePart} · ${slot}` : datePart;
}

function formatPaymentStatusLabel(snapshot: string): string {
  if (snapshot === "captured") return "Paid & Verified";
  if (snapshot === "pending" || snapshot === "created") return "Verification Pending";
  if (snapshot === "refunded" || snapshot === "partially_refunded") return "Refunded";
  return snapshot.replace(/_/g, " ");
}

function formatBookingStatusLabel(status: string): string {
  if (status === "confirmed") return "Confirmed";
  if (status === "in_progress") return "In Progress";
  if (status === "completed") return "Completed";
  return status.replace(/_/g, " ");
}

export function BookingConfirmationExperience({
  state,
  booking,
  celebrateOnce = false,
  canRetryPayment = false,
  busy = false,
  statusMessage,
  onCheckStatus,
  onRetryPayment,
  onViewTrip,
  onDownloadVoucher,
  onDownloadReceipt,
  onContinueExploring,
  className,
}: BookingConfirmationExperienceProps) {
  const [animateCelebrate, setAnimateCelebrate] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    if (state !== "confirmed" || !booking?.id) return;

    const playedKey = `oorunodi_celebrated_${booking.id}`;
    const triggerKey = `oorunodi_celebrate_${booking.id}`;
    let alreadyPlayed = false;
    let hasPendingTrigger = false;

    try {
      alreadyPlayed = window.sessionStorage.getItem(playedKey) === "1";
      hasPendingTrigger = window.sessionStorage.getItem(triggerKey) === "1";
    } catch {
      alreadyPlayed = false;
      hasPendingTrigger = false;
    }

    if ((celebrateOnce || hasPendingTrigger) && !alreadyPlayed) {
      try {
        window.sessionStorage.setItem(playedKey, "1");
        window.sessionStorage.removeItem(triggerKey);
      } catch {
        // Storage may be unavailable in restricted contexts
      }

      const reducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      setAnimateCelebrate(!reducedMotion);
      setShowConfetti(!reducedMotion);

      if (!reducedMotion) {
        const timer = window.setTimeout(() => {
          setShowConfetti(false);
        }, 2400);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
  }, [state, booking?.id, celebrateOnce]);

  if (state === "verifying") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "oon-fade-up mx-auto w-full max-w-xl rounded-2xl border border-[#126B45]/20 bg-white p-6 text-center shadow-lg sm:p-8",
          className
        )}
      >
        <div className="mb-4 flex justify-center">
          <OoruNodiBrand size="sm" href="/" />
        </div>
        <div className="relative mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-[#126B45]/10 text-[#126B45]">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-[#126B45]/25 border-t-[#126B45] animate-spin"
          />
          <Loader2 className="size-6 animate-spin text-[#126B45]" />
        </div>
        <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">
          Confirming with Cashfree
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
          Verifying your payment. Please do not close this page or pay again.
        </p>
      </div>
    );
  }

  if (state === "pending") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "oon-fade-up mx-auto w-full max-w-xl rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-lg sm:p-8",
          className
        )}
      >
        <div className="mb-4 flex justify-center">
          <OoruNodiBrand size="sm" href="/" />
        </div>
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <Clock className="size-7" />
        </div>
        <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">
          Payment Verification Pending
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
          We&apos;re verifying your payment. Please do not pay again.
        </p>
        {statusMessage && (
          <p className="mt-2 text-xs text-amber-800">{statusMessage}</p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {onCheckStatus && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={onCheckStatus}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Check Payment Status
            </Button>
          )}
          {onViewTrip && (
            <Button type="button" variant="secondary" size="sm" onClick={onViewTrip}>
              View My Trip
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (state === "failed" || !booking) {
    return (
      <div
        role="alert"
        className={cn(
          "oon-fade-up mx-auto w-full max-w-xl rounded-2xl border border-red-200 bg-white p-6 text-center shadow-lg sm:p-8",
          className
        )}
      >
        <div className="mb-4 flex justify-center">
          <OoruNodiBrand size="sm" href="/" />
        </div>
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-red-100 text-red-600">
          <ShieldAlert className="size-7" />
        </div>
        <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">
          Payment Not Completed
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
          Your payment could not be completed.
        </p>
        {statusMessage && (
          <p className="mt-2 text-xs text-red-700">{statusMessage}</p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {canRetryPayment && onRetryPayment && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={onRetryPayment}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Retry Payment
            </Button>
          )}
          {onCheckStatus && !canRetryPayment && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={onCheckStatus}
            >
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />
              Check Payment Status
            </Button>
          )}
          {onViewTrip && (
            <Button type="button" variant="secondary" size="sm" onClick={onViewTrip}>
              View My Trip
            </Button>
          )}
        </div>
      </div>
    );
  }

  const serviceImgUrl = booking.service_image_url
    ? optimizeCloudinaryUrl(booking.service_image_url, 640) ?? booking.service_image_url
    : null;
  const hasQr = Boolean(booking.ticket?.qr_svg);
  const canDownloadVoucher =
    Boolean(onDownloadVoucher) &&
    (booking.status === "confirmed" || booking.status === "in_progress") &&
    hasQr;
  const canDownloadReceipt =
    Boolean(onDownloadReceipt) &&
    (booking.payment_status_snapshot === "captured" ||
      booking.payments.some((p) => p.status === "captured"));

  return (
    <div
      data-testid="booking-confirmation-experience"
      className={cn("relative mx-auto w-full max-w-2xl space-y-5 overflow-hidden", className)}
    >
      {/* Celebration Header */}
      <div className="relative rounded-2xl border border-[#126B45]/20 bg-gradient-to-b from-[#F4FAF6] via-white to-white px-5 pt-6 pb-5 text-center shadow-sm sm:px-8 sm:pt-7">
        {/* Confetti burst layer (green & heritage gold only, bounded 2.4s) */}
        {showConfetti && (
          <div
            aria-hidden="true"
            data-testid="confirmation-confetti"
            className="pointer-events-none absolute inset-x-0 top-10 h-44 overflow-hidden"
          >
            {CONFETTI_SPECS.map((piece, idx) => (
              <span
                key={`cf-${idx}`}
                className={cn(
                  "oon-confetti-piece absolute top-0",
                  piece.shape === "dot" ? "size-2 rounded-full" : "h-2.5 w-1.5 rounded-[2px]"
                )}
                style={
                  {
                    left: piece.left,
                    backgroundColor: piece.color,
                    "--oon-tx": piece.tx,
                    "--oon-ty": piece.ty,
                    "--oon-rot": piece.rot,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        <div className="mb-4 flex items-center justify-between gap-2">
          <OoruNodiBrand size="sm" href="/" />
          {booking.is_test_mode && (
            <Badge variant="gold" className="text-[10px]">
              SANDBOX TEST PASS
            </Badge>
          )}
        </div>

        {/* Animated Success Checkmark & Rings */}
        <div className="relative mx-auto mb-4 flex size-20 items-center justify-center">
          {animateCelebrate && (
            <>
              <span
                aria-hidden="true"
                className="oon-ring-expand absolute inset-0 rounded-full border-2 border-[#126B45]/45"
              />
              <span
                aria-hidden="true"
                className="oon-ring-expand-gold absolute -inset-1 rounded-full border-2 border-[#F5B700]/55"
              />
            </>
          )}
          <div
            className={cn(
              "relative flex size-16 items-center justify-center rounded-full bg-[#126B45] text-white shadow-md ring-4 ring-[#126B45]/15",
              animateCelebrate && "oon-circle-pop"
            )}
          >
            <svg
              viewBox="0 0 32 32"
              className="size-8"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8.5 16.5L13.5 21.5L23.5 11.5"
                stroke="#FFFFFF"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={animateCelebrate ? "oon-check-draw" : undefined}
              />
            </svg>
          </div>
        </div>

        {/* Staggered Status Reveal */}
        <div className="space-y-1">
          <p
            className={cn(
              "text-xs font-semibold tracking-wider text-[#126B45] uppercase",
              animateCelebrate && "oon-fade-up"
            )}
          >
            Payment Successful
          </p>
          <p
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full bg-[#EEF5F1] px-3 py-0.5 text-xs font-semibold text-[#064E3B]",
              animateCelebrate && "oon-fade-up-delay-1"
            )}
          >
            <CheckCircle2 className="size-3.5 text-[#126B45]" />
            Booking Confirmed
          </p>
          <h2
            className={cn(
              "pt-1 text-2xl font-bold tracking-tight text-[#172B24] sm:text-[28px]",
              animateCelebrate && "oon-fade-up-delay-2"
            )}
          >
            You&apos;re going places!
          </h2>
          {booking.confirmation_email_sent === true && (
            <p
              data-testid="confirmation-email-notice"
              className={cn(
                "mx-auto inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-[#064E3B]",
                animateCelebrate && "oon-fade-up-delay-2"
              )}
            >
              <MailCheck className="size-3.5 text-[#126B45]" />
              Confirmation email sent to{" "}
              <span className="font-semibold">{booking.tourist_email || "your inbox"}</span>.
            </p>
          )}
        </div>
      </div>

      {/* Perforated Booking Confirmation Ticket */}
      <article
        aria-label={`Confirmed ticket ${booking.booking_ref}`}
        className={cn(
          "relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_12px_32px_rgba(6,78,59,0.08)]",
          animateCelebrate && "oon-fade-up-delay-3"
        )}
      >
        {/* Top Forest Accent Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#064E3B] px-5 py-3 text-white">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-white/75 uppercase">Booking Ref</span>
            <span className="font-mono text-sm font-bold tracking-wide text-[#F5B700]">
              {booking.booking_ref}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="forest" className="border-white/20 bg-white/15 text-white">
              {formatBookingStatusLabel(booking.status)}
            </Badge>
            <Badge variant="gold" className="text-[11px]">
              {formatPaymentStatusLabel(booking.payment_status_snapshot)}
            </Badge>
          </div>
        </div>

        {/* Service Details Section */}
        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-[#EEF5F1] sm:h-28 sm:w-36 sm:aspect-auto">
              {serviceImgUrl ? (
                <Image
                  src={serviceImgUrl}
                  alt={booking.service_title || "Confirmed OoruNodi experience"}
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 100vw, 144px"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#064E3B] to-[#126B45] p-3 text-center text-xs font-semibold text-white">
                  {booking.service_title || "OoruNodi Pass"}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold tracking-wide text-[#126B45] uppercase">
                {booking.business_name || "Verified Karnataka Partner"}
              </p>
              <h3 className="text-lg font-bold leading-snug text-[#172B24]">
                {booking.service_title || "Karnataka Experience"}
              </h3>
              <p className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                <MapPin className="size-3.5 shrink-0 text-[#126B45]" />
                <span>{booking.destination_label || "Karnataka, India"}</span>
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[#F8FAF9] p-3.5 text-xs sm:grid-cols-3">
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                <Calendar className="size-3 text-[#126B45]" />
                Date &amp; Time
              </span>
              <p className="font-semibold text-[#172B24]">{formatScheduleLabel(booking)}</p>
            </div>
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                <Users className="size-3 text-[#126B45]" />
                Guests &amp; Units
              </span>
              <p className="font-semibold text-[#172B24]">
                {booking.guest_count} Guest{booking.guest_count === 1 ? "" : "s"} · Qty{" "}
                {booking.quantity}
              </p>
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] font-medium text-[#64748B]">Total Paid</span>
              <p className="text-base font-bold text-[#126B45]">
                {formatPaiseToInr(booking.total_paise)}
              </p>
            </div>
          </div>
        </div>

        {/* Perforated Boarding-Pass Divider */}
        <div className="relative flex items-center" aria-hidden="true">
          <span className=" -ml-3 size-6 shrink-0 rounded-full border border-[#E2E8F0] bg-[#F8FAF9]" />
          <div className="w-full border-t border-dashed border-[#CBD5E1]" />
          <span className=" -mr-3 size-6 shrink-0 rounded-full border border-[#E2E8F0] bg-[#F8FAF9]" />
        </div>

        {/* QR Code & Actions Footer */}
        <div className="space-y-4 p-5 sm:p-6">
          {booking.ticket?.qr_svg ? (
            <div className="flex flex-col items-center gap-4 rounded-xl border border-[#126B45]/20 bg-[#F8FAF9] p-4 sm:flex-row sm:items-center">
              <div
                className="w-32 shrink-0 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-2xs"
                dangerouslySetInnerHTML={{ __html: booking.ticket.qr_svg }}
              />
              <div className="min-w-0 flex-1 space-y-1 text-center sm:text-left">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B]">
                  <QrCode className="size-4 text-[#126B45]" />
                  Check-in QR Pass Ready
                </p>
                <p className="font-mono text-xs font-semibold text-[#172B24]">
                  {booking.ticket.ticket_code}
                </p>
                <p className="text-xs text-[#64748B]">
                  Show this QR pass to the partner at check-in to verify your visit.
                </p>
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-[#F8FAF9] p-3 text-center text-xs text-[#64748B]">
              Check-in QR pass is available in your trip details.
            </p>
          )}

          {/* 4 Functional Action Buttons */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {onViewTrip ? (
              <Button type="button" variant="primary" size="md" onClick={onViewTrip}>
                <ExternalLink className="size-4" />
                View My Trip
              </Button>
            ) : (
              <Button variant="primary" size="md" asChild>
                <Link href={`/tourist/bookings?booking=${booking.id}`}>
                  <ExternalLink className="size-4" />
                  View My Trip
                </Link>
              </Button>
            )}

            {onContinueExploring ? (
              <Button type="button" variant="secondary" size="md" onClick={onContinueExploring}>
                <Compass className="size-4" />
                Continue Exploring
              </Button>
            ) : (
              <Button variant="secondary" size="md" asChild>
                <Link href="/explore">
                  <Compass className="size-4" />
                  Continue Exploring
                </Link>
              </Button>
            )}

            {canDownloadVoucher && (
              <Button type="button" variant="outline" size="md" onClick={onDownloadVoucher}>
                <Download className="size-4" />
                Download Booking Voucher
              </Button>
            )}

            {canDownloadReceipt && (
              <Button type="button" variant="outline" size="md" onClick={onDownloadReceipt}>
                <Receipt className="size-4" />
                Download Payment Receipt
              </Button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
