import {
  BedDouble,
  Car,
  Compass,
  Mountain,
  Palette,
  Theater,
  Trees,
  UtensilsCrossed,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ServiceCategory } from "@/types/navigation";

const ICON_MAP = {
  BedDouble,
  Compass,
  Theater,
  UtensilsCrossed,
  Mountain,
  Car,
  Palette,
  Trees,
} as const;

const ACCENT_BG = {
  forest: "bg-forest/10 text-forest",
  gold: "bg-gold/20 text-[#946c00]",
  sunset: "bg-sunset/12 text-sunset",
  coastal: "bg-coastal/12 text-coastal",
  cultural: "bg-cultural/10 text-cultural",
} as const;

export interface ServiceCategoryCardProps {
  category: ServiceCategory;
  showKannada?: boolean;
  className?: string;
}

export function ServiceCategoryCard({
  category,
  showKannada = true,
  className,
}: ServiceCategoryCardProps) {
  const Icon = ICON_MAP[category.iconName];

  return (
    <Card
      className={cn(
        "flex h-full flex-col justify-between transition-all duration-150 hover:border-forest/35 hover:shadow-md",
        className
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-xl",
              ACCENT_BG[category.accentToken]
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
          </div>
          {category.upcoming && <Badge variant="neutral">Phase 2+</Badge>}
        </div>

        <h3 className="mt-4 text-base font-bold text-ink">{category.name}</h3>
        {showKannada && (
          <p lang="kn" className="font-kannada mt-0.5 text-xs font-semibold text-forest">
            {category.nameKn}
          </p>
        )}
        <p className="mt-2 text-sm leading-relaxed text-secondary-ink">{category.description}</p>
      </CardContent>
    </Card>
  );
}
