import { cn } from "@/lib/utils";

/** A home page section's heading and optional sub-line. */
export function SectionHead({
  title,
  subtitle,
  centered = false,
  onPhoto = false,
}: {
  title: string;
  subtitle?: string;
  centered?: boolean;
  /** Light text, for a section laid over a darkened photograph. */
  onPhoto?: boolean;
}) {
  return (
    <div className={cn("mb-9 max-w-[46ch]", centered && "mx-auto text-center")}>
      <h2 className={cn("text-[clamp(26px,3.5vw,40px)] leading-tight font-semibold", onPhoto && "text-[#fff9ee]")}>
        {title}
      </h2>
      {subtitle && <p className={cn("mt-2.5 text-[1.06rem]", onPhoto ? "text-[#d8cbb6]" : "text-ink-soft")}>{subtitle}</p>}
    </div>
  );
}
