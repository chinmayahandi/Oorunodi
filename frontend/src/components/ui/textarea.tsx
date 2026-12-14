import * as React from "react";

import { cn } from "@/lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  errorText?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, errorText, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        aria-invalid={Boolean(errorText) || undefined}
        className={cn(
          "flex w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-secondary-ink/75 transition-colors disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 focus-visible:outline-forest",
          errorText ? "border-cultural" : "border-input hover:border-forest/50",
          className
        )}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";
