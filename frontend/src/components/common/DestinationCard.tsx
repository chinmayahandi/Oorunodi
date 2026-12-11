import { MapPin, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DestinationTemplateData } from "@/types/tourism";

const ACCENT_TOP_BAR = {
  forest: "from-forest to-deep-green",
  gold: "from-gold to-sunset",
  sunset: "from-sunset to-cultural",
  coastal: "from-coastal to-forest",
  cultural: "from-cultural to-sunset",
} as const;

export interface DestinationCardProps {
  destination: DestinationTemplateData;
  className?: string;
}

export function DestinationCard({ destination, className }: DestinationCardProps) {
  return (
    <Card
      className={cn(
        "group flex h-full flex-col overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className
      )}
    >
      <div
        className={cn(
          "relative flex h-36 flex-col justify-between bg-gradient-to-br p-4 text-white",
          ACCENT_TOP_BAR[destination.accentColor]
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/18 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-xs">
            <MapPin className="size-3" />
            {destination.district}
          </span>
          {destination.isPreview && (
            <span className="rounded-full bg-ink/35 px-2.5 py-0.5 text-[11px] font-medium text-white">
              Phase 2 Preview
            </span>
          )}
        </div>
        <div>
          <p className="text-[11px] font-medium tracking-wide text-white/85 uppercase">
            {destination.region}
          </p>
          <p lang="kn" className="font-kannada text-sm font-semibold text-gold">
            {destination.nameKn}
          </p>
        </div>
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-lg">{destination.name}</CardTitle>
          <Badge variant={destination.accentColor}>{destination.category}</Badge>
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        <p className="text-sm leading-relaxed text-secondary-ink">{destination.summary}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {destination.highlights.map((item) => (
            <span
              key={item}
              className="rounded-lg bg-muted px-2 py-0.5 text-xs font-medium text-ink"
            >
              {item}
            </span>
          ))}
        </div>
      </CardContent>

      <CardFooter className="text-xs text-secondary-ink">
        <span className="inline-flex items-center gap-1 font-medium text-forest">
          <Sparkles className="size-3.5" />
          Destination card template
        </span>
        <span>Karnataka</span>
      </CardFooter>
    </Card>
  );
}
