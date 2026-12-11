"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";

import { cn } from "@/lib/utils";

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  helperText?: string;
  errorText?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, id, label, helperText, errorText, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex w-full flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-sm font-semibold text-ink">
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={visible ? "text" : "password"}
            aria-invalid={Boolean(errorText) || undefined}
            className={cn(
              "flex h-10 w-full rounded-xl border bg-white py-2 pr-10 pl-3.5 text-sm text-ink placeholder:text-secondary-ink/75 transition-colors disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
              errorText ? "border-cultural" : "border-input hover:border-forest/50",
              className
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-xl text-secondary-ink hover:text-ink"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {errorText ? (
          <p className="text-xs font-medium text-cultural">{errorText}</p>
        ) : helperText ? (
          <p className="text-xs text-secondary-ink">{helperText}</p>
        ) : null}
      </div>
    );
  }
);
PasswordInput.displayName = "PasswordInput";
