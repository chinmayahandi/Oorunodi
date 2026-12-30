"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const VARIANT_STYLES = {
  default: {
    container: "border-border bg-white text-ink",
    icon: <Info className="size-4 text-coastal shrink-0" />,
  },
  success: {
    container: "border-forest/30 bg-white text-ink",
    icon: <CheckCircle2 className="size-4 text-forest shrink-0" />,
  },
  warning: {
    container: "border-sunset/35 bg-white text-ink",
    icon: <AlertTriangle className="size-4 text-sunset shrink-0" />,
  },
  error: {
    container: "border-cultural/35 bg-white text-ink",
    icon: <XCircle className="size-4 text-cultural shrink-0" />,
  },
} as const;

export function Toaster() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed right-4 bottom-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant ?? "default"];
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              "oon-fade-up flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all duration-200",
              style.container
            )}
          >
            <div className="mt-0.5">{style.icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-xs text-secondary-ink">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-secondary-ink hover:bg-muted hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
