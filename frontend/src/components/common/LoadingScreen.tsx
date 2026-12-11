import { Loader2 } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface LoadingScreenProps {
  label?: string;
  fullHeight?: boolean;
  className?: string;
}

export function LoadingScreen({
  label = "Loading OoruNodi...",
  fullHeight = false,
  className,
}: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-4 py-12 text-center",
        fullHeight && "min-h-[60vh]",
        className
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-2xl bg-forest/10 text-forest">
        <Loader2 className="size-6 animate-spin" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-ink">{label}</p>
        <p lang="kn" className="font-kannada text-xs text-secondary-ink">
          ದಯವಿಟ್ಟು ನಿರೀಕ್ಷಿಸಿ — ಕರ್ನಾಟಕ ಪ್ರವಾಸಿ ಪೋರ್ಟಲ್ ಸಿದ್ಧವಾಗುತ್ತಿದೆ
        </p>
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-border bg-white p-5 ooru-card-shadow"
        >
          <Skeleton className="h-36 w-full" />
          <Skeleton className="mt-4 h-5 w-2/3" />
          <Skeleton className="mt-2 h-4 w-full" />
          <Skeleton className="mt-1.5 h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}
