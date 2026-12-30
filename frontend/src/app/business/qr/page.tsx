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
  const [detectorSupported, setDetectorSupported] = useState(true);
  const [scanStatus, setScanStatus] = useState<string>("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const verifyInFlightRef = useRef(false);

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
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanStatus("");
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleVerify = useCallback(
    async (tokenOverride?: string, refOverride?: string) => {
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
    },
    [accessToken, loadRecent, manualRefInput, qrTokenInput, toast]
  );

  // Attach MediaStream to <video> and run QR scanner ONLY AFTER cameraActive mounts the <video> element
  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;

    let cancelled = false;
    const videoEl = videoRef.current;
    videoEl.srcObject = streamRef.current;

    const startPlaybackAndScan = async () => {
      try {
        await videoEl.play();
      } catch {
        // Autoplay restriction handled gracefully since video is muted & playsInline
      }
      if (cancelled) return;

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setDetectorSupported(false);
        setScanStatus("Camera active — browser does not support automatic QR decoding; use the fields below.");
        return;
      }

      setDetectorSupported(true);
      setScanStatus("Point camera at the guest's OoruNodi QR code...");
      const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
      let lastDetectAt = 0;

      const tick = async (now: number) => {
        if (cancelled || !streamRef.current || !videoRef.current) return;
        if (
          now - lastDetectAt >= 200 &&
          videoEl.readyState >= 2 &&
          videoEl.videoWidth > 0 &&
          !verifyInFlightRef.current
        ) {
          lastDetectAt = now;
          try {
            const codes = await detector.detect(videoEl);
            const raw = codes[0]?.rawValue?.trim();
            if (raw) {
              verifyInFlightRef.current = true;
              setQrTokenInput(raw);
              stopCamera();
              await handleVerify(raw, undefined).finally(() => {
                verifyInFlightRef.current = false;
              });
              return;
            }
          } catch {
            // Skip transient frame read errors
          }
        }
        if (!cancelled && streamRef.current) {
          rafRef.current = requestAnimationFrame((ts) => void tick(ts));
        }
      };

      rafRef.current = requestAnimationFrame((ts) => void tick(ts));
    };

    void startPlaybackAndScan();

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive, handleVerify, stopCamera]);

  const handleStartCamera = async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        "Camera scanning requires HTTPS or localhost with camera support. Enter QR token or reference below."
      );
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        // Fallback for laptop/USB webcams that reject environment constraint
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access in your browser site settings or paste the Booking Reference below."
          : "Could not access camera. Ensure no other app is using it, or enter the Booking Reference below.";
      setErrorMsg(msg);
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
              <div className="space-y-2">
                <div className="relative overflow-hidden rounded-2xl border border-[#E4DEC9] bg-black">
                  <video
                    ref={videoRef}
                    className="aspect-video max-h-72 w-full object-cover"
                    muted
                    playsInline
                    autoPlay
                  />
                  {detectorSupported && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="size-40 rounded-2xl border-2 border-[#F5B700]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                    </div>
                  )}
                </div>
                {scanStatus && (
                  <p className="text-xs font-medium text-[#126B45]">{scanStatus}</p>
                )}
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
