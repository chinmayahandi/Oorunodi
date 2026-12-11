import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight transition-colors",
  {
    variants: {
      variant: {
        forest: "border-forest/20 bg-forest/10 text-deep-green",
        gold: "border-gold/40 bg-gold/20 text-ink",
        sunset: "border-sunset/25 bg-sunset/12 text-[#b44b08]",
        coastal: "border-coastal/25 bg-coastal/12 text-[#0369a1]",
        cultural: "border-cultural/25 bg-cultural/10 text-cultural",
        neutral: "border-border bg-muted text-secondary-ink",
      },
    },
    defaultVariants: {
      variant: "forest",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
