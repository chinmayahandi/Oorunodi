"use client";

import { Check, Circle } from "lucide-react";

import { evaluatePasswordStrength } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";

const BAR_COLORS = [
  "bg-cultural",
  "bg-sunset",
  "bg-gold",
  "bg-coastal",
  "bg-forest",
] as const;

export function PasswordStrengthMeter({ password }: { password: string }) {
  const result = evaluatePasswordStrength(password);
  if (!password) return null;

  const rules = [
    { label: "8+ characters", passed: result.hasMinLength },
    { label: "Uppercase", passed: result.hasUppercase },
    { label: "Lowercase", passed: result.hasLowercase },
    { label: "Number", passed: result.hasDigit },
    { label: "Symbol", passed: result.hasSpecial },
  ];

  return (
    <div className="space-y-2 rounded-xl border border-border bg-cream/70 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-secondary-ink">Password strength</span>
        <span className="font-bold text-ink">{result.label}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((index) => (
          <div
            key={index}
            className={cn(
              "h-1.5 rounded-full transition-colors",
              index <= result.score ? BAR_COLORS[result.score] : "bg-border"
            )}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-3">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={cn(
              "inline-flex items-center gap-1",
              rule.passed ? "font-semibold text-forest" : "text-secondary-ink"
            )}
          >
            {rule.passed ? <Check className="size-3" /> : <Circle className="size-2.5" />}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
