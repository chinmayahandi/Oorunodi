import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  titleKn?: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  titleKn,
  description,
  align = "left",
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5",
        align === "center" ? "mx-auto max-w-2xl text-center items-center" : "max-w-2xl",
        className
      )}
    >
      {eyebrow && <Badge variant="forest">{eyebrow}</Badge>}
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {title}
        </h2>
        {titleKn && (
          <p lang="kn" className="font-kannada text-sm font-semibold text-forest sm:text-base">
            {titleKn}
          </p>
        )}
      </div>
      {description && (
        <p className="text-sm leading-relaxed text-secondary-ink sm:text-base">{description}</p>
      )}
    </div>
  );
}
