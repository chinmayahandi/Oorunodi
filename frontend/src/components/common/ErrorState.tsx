import { AlertCircle, RefreshCw, WifiOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ErrorStateProps {
  title?: string;
  message: string;
  code?: string | null;
  isConnectionError?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Unable to complete request",
  message,
  code,
  isConnectionError = false,
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-4 rounded-2xl border border-cultural/25 bg-white p-5 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex items-start gap-3.5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cultural/10 text-cultural">
          {isConnectionError ? (
            <WifiOff className="size-5" />
          ) : (
            <AlertCircle className="size-5" />
          )}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-ink">{title}</h3>
            {code && (
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-secondary-ink">
                {code}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-secondary-ink">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw className="size-3.5" />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
