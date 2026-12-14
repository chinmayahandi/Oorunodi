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
      {eyebrow && (
        <span className="w-fit text-xs font-semibold tracking-wider text-[#126B45] uppercase">
          {eyebrow}
        </span>
      )}
      <h2 className="text-xl font-bold tracking-tight text-[#172B24] sm:text-[28px]">
        {title}
      </h2>
      {description && (
        <p className="hidden text-sm leading-relaxed text-[#64748B] sm:block sm:text-base">
          {description}
        </p>
      )}
    </div>
  );
}
