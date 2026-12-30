import { AlertCircle } from "lucide-react";

import { cn } from "@/lib/utils";

export function FormErrorMessage({
  message,
  className,
}: {
  message?: string | null;
  className?: string;
}) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800",
        className
      )}
    >
      <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-red-600" />
      <span>{message}</span>
    </div>
  );
}
