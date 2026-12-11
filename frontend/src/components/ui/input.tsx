import * as React from "react";

import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  errorText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, id, label, helperText, errorText, type = "text", ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex w-full flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-sm font-semibold text-ink">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          type={type}
          aria-invalid={Boolean(errorText) || undefined}
          aria-describedby={
            errorText ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined
          }
          className={cn(
            "flex h-10 w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-ink placeholder:text-secondary-ink/75 transition-colors disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
            errorText
              ? "border-cultural focus-visible:outline-cultural"
              : "border-input hover:border-forest/50",
            className
          )}
          {...props}
        />
        {errorText ? (
          <p id={`${inputId}-error`} className="text-xs font-medium text-cultural">
            {errorText}
          </p>
        ) : helperText ? (
          <p id={`${inputId}-help`} className="text-xs text-secondary-ink">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = "Input";
