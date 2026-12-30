"use client";

import { CheckCircle2, Clock, RefreshCw, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { STANDARD_ERROR_MESSAGES } from "@/lib/error-handler";
import { cn } from "@/lib/utils";

export type PaymentMessageState = "pending_verification" | "failed" | "captured";

export function PaymentStatusMessage({
  state,
  message,
  checking = false,
  onCheckStatus,
  onRetryPayment,
  className,
}: {
  state: PaymentMessageState;
  message?: string | null;
  checking?: boolean;
  onCheckStatus?: () => void;
  onRetryPayment?: () => void;
  className?: string;
}) {
  const defaultMsg =
    state === "pending_verification"
      ? STANDARD_ERROR_MESSAGES.paymentPending
      : state === "captured"
        ? "Payment confirmed. Your booking is verified."
        : STANDARD_ERROR_MESSAGES.paymentFailed;

  const tone =
    state === "pending_verification"
      ? "border-amber-200 bg-amber-50 text-amber-950"
      : state === "captured"
        ? "border-emerald-200 bg-emerald-50 text-[#064E3B]"
        : "border-red-200 bg-red-50 text-red-900";

  return (
    <div
      role={state === "failed" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between",
        tone,
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        {state === "pending_verification" ? (
          <Clock className="mt-0.5 size-4 shrink-0 text-amber-700" />
        ) : state === "captured" ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
        ) : (
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
        )}
        <div className="space-y-0.5">
          <p className="font-semibold">
            {state === "pending_verification"
              ? "Payment verification in progress"
              : state === "captured"
                ? "Payment Verified"
                : "Payment Not Completed"}
          </p>
          <p>{message || defaultMsg}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        {state === "pending_verification" && onCheckStatus && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={checking}
            onClick={onCheckStatus}
          >
            <RefreshCw className={cn("size-3.5", checking && "animate-spin")} />
            {checking ? "Checking..." : "Check Payment Status"}
          </Button>
        )}
        {state === "failed" && onRetryPayment && (
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={checking}
            onClick={onRetryPayment}
          >
            Try Again
          </Button>
        )}
      </div>
    </div>
  );
}
