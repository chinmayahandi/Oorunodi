import { AlertCircle, Clock, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { classifyAppError, type ErrorContextHint } from "@/lib/error-handler";
import { cn } from "@/lib/utils";

export interface RetryButtonProps {
  onRetry: () => void;
  loading?: boolean;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

export function RetryButton({
  onRetry,
  loading = false,
  label = "Try Again",
  size = "sm",
  className,
}: RetryButtonProps) {
  return (
    <Button
      type="button"
      variant="secondary"
      size={size}
      disabled={loading}
      onClick={onRetry}
      className={cn("shrink-0", className)}
    >
      <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
      {loading ? "Retrying..." : label}
    </Button>
  );
}

export interface ErrorStateProps {
  title?: string;
  message?: string;
  error?: unknown;
  context?: ErrorContextHint;
  code?: string | null;
  isConnectionError?: boolean;
  onRetry?: () => void;
  retrying?: boolean;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title,
  message,
  error,
  context = "data",
  code,
  isConnectionError,
  onRetry,
  retrying = false,
  retryLabel = "Try Again",
  className,
}: ErrorStateProps) {
  const classified = error !== undefined ? classifyAppError(error, context) : null;
  const resolvedTitle = title ?? classified?.title ?? "Unable to complete request";
  const resolvedMessage = message ?? classified?.message ?? "Something went wrong. Please try again.";
  const resolvedCode = code ?? classified?.code ?? null;
  const connectionFlag = isConnectionError ?? classified?.isConnectionError ?? false;
  const isTimeout = classified?.category === "timeout";
  const isPermission = classified?.category === "authorization";

  return (
    <div
      role="alert"
      className={cn(
        "oon-fade-up flex flex-col items-start gap-4 rounded-2xl border border-cultural/25 bg-white p-5 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex items-start gap-3.5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cultural/10 text-cultural">
          {isTimeout ? (
            <Clock className="size-5" />
          ) : connectionFlag ? (
            <WifiOff className="size-5" />
          ) : isPermission ? (
            <ShieldAlert className="size-5" />
          ) : (
            <AlertCircle className="size-5" />
          )}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-ink">{resolvedTitle}</h3>
            {resolvedCode && (
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-secondary-ink">
                {resolvedCode}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-secondary-ink">{resolvedMessage}</p>
        </div>
      </div>
      {onRetry && <RetryButton onRetry={onRetry} loading={retrying} label={retryLabel} />}
    </div>
  );
}
