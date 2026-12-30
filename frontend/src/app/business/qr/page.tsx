"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Loader2,
  QrCode,
  ScanLine,
  ShieldCheck,
} from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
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
  fetchOwnerBookings,
  verifyBookingQrOrRef,
} from "@/services/booking.service";
import type { BookingDetailOut } from "@/types/api";

function BusinessQrContent({ accessToken }: BusinessSessionContextValue) {
  const { toast } = useToast();
  const [qrTokenInput, setQrTokenInput] = useState("");
  const [manualRefInput, setManualRefInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [verifiedBooking, setVerifiedBooking] = useState<BookingDetailOut | null>(null);
  const [recentVerified, setRecentVerified] = useState<BookingDetailOut[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const loadRecent = useCallback(async () => {
    try {
      const [inProgRes, compRes] = await Promise.all([
        fetchOwnerBookings(accessToken, { status: "in_progress", page: 1, page_size: 10 }),
        fetchOwnerBookings(accessToken, { status: "completed", page: 1, page_size: 10 }),
      ]);
      const combined = [...inProgRes.data.items, ...compRes.data.items].sort((a, b) =>
        (b.started_at ?? b.updated_at).localeCompare(a.started_at ?? a.updated_at)
      );
      setRecentVerified(combined.slice(0, 8));
    } catch {
      // ignore non-fatal recent log fetch
    }
  }, [accessToken]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleVerify = async (tokenOverride?: string, refOverride?: string) => {
    const token = (tokenOverride ?? qrTokenInput).trim();
    const ref = (refOverride ?? manualRefInput).trim();
    if (!token && !ref) {
      setErrorMsg("Enter or scan a Booking QR token or Booking Reference (e.g., ON-BK-...).");
      return;
    }
    setVerifying(true);
    setErrorMsg(null);
    try {
      const res = await verifyBookingQrOrRef(accessToken, {
        verification_token: token || undefined,
        booking_ref: ref || undefined,
      });
      setVerifiedBooking(res.data);
      setQrTokenInput("");
      setManualRefInput("");
      toast({
        title: `Ticket verified — ${res.data.booking_ref}`,
        description: "Guest check-in confirmed. Booking marked In Progress.",
        variant: "success",
      });
      await loadRecent();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not verify booking QR.");
    } finally {
      setVerifying(false);
    }
  };

  const handleStartCamera = async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Camera scanning is unavailable in this browser. Enter QR token or reference below.");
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
        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              setQrTokenInput(codes[0].rawValue);
              stopCamera();
              await handleVerify(codes[0].rawValue, undefined);
              return;
            }
          } catch {
            // retry next frame
          }
          if (streamRef.current) {
            requestAnimationFrame(() => void tick());
          }
        };
        requestAnimationFrame(() => void tick());
      }
    } catch {
      setErrorMsg("Could not access camera. Paste the Booking Reference or QR token below.");
    }
  };

  const handleMarkCompleted = async () => {
    if (!verifiedBooking) return;
    setCompleting(true);
    setErrorMsg(null);
    try {
      const res = await completeOwnerBooking(accessToken, verifiedBooking.id);
      setVerifiedBooking(res.data);
      toast({
        title: `Completed ${res.data.booking_ref}`,
        description: "Settlement marked eligible in your Earnings ledger.",
        variant: "success",
      });
      await loadRecent();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete booking.");
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="QR Verification & Check-In"
        description="Verify confirmed bookings belonging exclusively to your approved businesses. Duplicate redemptions and unpaid tickets are rejected automatically."
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/business/bookings">All Bookings &amp; Orders</Link>
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#DCE5DE] bg-[#EEF5F1] px-4 py-3 text-xs text-[#064E3B]">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
        <span>
          Only <strong>confirmed, Cashfree-verified bookings</strong> for your own services can be
          checked in. Each QR ticket can be redeemed once and records an immutable timestamp.
        </span>
      </div>

      {errorMsg && <ErrorState title="Verification Error" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <DashboardPanel
          className="lg:col-span-7"
          title="Scan or Enter Ticket"
          description="Use device camera or enter the booking QR token / reference code"
          actions={
            !cameraActive ? (
              <Button type="button" size="sm" variant="secondary" onClick={handleStartCamera}>
                <Camera className="size-3.5" />
                Start Camera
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
              <div className="overflow-hidden rounded-2xl border border-[#E4DEC9] bg-black">
                <video ref={videoRef} className="max-h-60 w-full object-cover" muted playsInline />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="qr-page-token" className="text-xs font-semibold">
                  QR Token
                </Label>
                <Input
                  id="qr-page-token"
                  value={qrTokenInput}
                  onChange={(e) => setQrTokenInput(e.target.value)}
                  placeholder="ONQR1.ON-BK-..."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qr-page-ref" className="text-xs font-semibold">
                  Or Booking Reference
                </Label>
                <Input
                  id="qr-page-ref"
                  value={manualRefInput}
                  onChange={(e) => setManualRefInput(e.target.value)}
                  placeholder="ON-BK-2026-000001"
                />
              </div>
            </div>

            <Button type="button" disabled={verifying} onClick={() => void handleVerify()}>
              {verifying ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}
              Verify Check-In Ticket
            </Button>

            {verifiedBooking && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#064E3B]">
                    <CheckCircle2 className="size-4 text-[#126B45]" />
                    Verified: <span className="font-mono">{verifiedBooking.booking_ref}</span>
                  </span>
                  <Badge variant="forest">{verifiedBooking.status.replace(/_/g, " ")}</Badge>
                </div>
                <p className="mt-2 font-semibold text-[#172B24]">
                  {verifiedBooking.service_title} · {verifiedBooking.tourist_name || "Guest"}
                </p>
                <p className="mt-0.5 text-[#35473E]">
                  Date: {verifiedBooking.service_start_date} · Guests: {verifiedBooking.guest_count} ·
                  Paid: {formatPaiseToInr(verifiedBooking.total_paise)}
                </p>
                {verifiedBooking.started_at && (
                  <p className="mt-1 text-[11px] text-[#5C7065]">
                    Checked in at: {new Date(verifiedBooking.started_at).toLocaleString("en-IN")}
                  </p>
                )}
                {verifiedBooking.status === "in_progress" && (
                  <div className="mt-3">
                    <Button
                      type="button"
                      size="sm"
                      disabled={completing}
                      onClick={handleMarkCompleted}
                    >
                      {completing ? <Loader2 className="size-3.5 animate-spin" /> : <QrCode className="size-3.5" />}
                      Mark Service Completed
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </DashboardPanel>

        <DashboardPanel
          className="lg:col-span-5"
          title="Recent Check-In Activity"
          description="Immutable ticket verification timestamps"
          contentClassName="p-0"
        >
          {recentVerified.length === 0 ? (
            <div className="p-6 text-xs text-[#5C7065]">
              No checked-in or completed tickets recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#EDE8D8]">
              {recentVerified.map((bk) => (
                <div key={bk.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#064E3B]">{bk.booking_ref}</p>
                    <p className="truncate text-[#172B24]">
                      {bk.service_title} · {bk.tourist_name || "Guest"}
                    </p>
                    <p className="text-[11px] text-[#5C7065]">
                      {bk.ticket?.used_at
                        ? `Verified ${new Date(bk.ticket.used_at).toLocaleString("en-IN")}`
                        : `Updated ${new Date(bk.updated_at).toLocaleString("en-IN")}`}
                    </p>
                  </div>
                  <Badge variant={bk.status === "completed" ? "neutral" : "forest"}>
                    {bk.status.replace(/_/g, " ")}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </DashboardPanel>
      </div>
    </div>
  );
}

export default function BusinessQrPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Dashboard", href: "/business" },
        { label: "QR Verification" },
      ]}
    >
      {(ctx) => <BusinessQrContent {...ctx} />}
    </BusinessGuardShell>
  );
}
