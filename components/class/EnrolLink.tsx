import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

interface EnrolLinkProps {
  href: ComponentProps<typeof Link>["href"];
  /** A full class keeps its place on the page but cannot be enrolled in. */
  isFull: boolean;
  label: string;
  fullLabel: string;
  /** Size and layout, shared by both states. */
  className: string;
  /** Colours of the working button; the greyed one brings its own. */
  activeClassName: string;
}

/** The way into enrolling: a link while seats remain, a greyed label once full. */
export function EnrolLink({ href, isFull, label, fullLabel, className, activeClassName }: EnrolLinkProps) {
  if (isFull) {
    return (
      <span aria-disabled="true" className={`${className} bg-muted text-muted-foreground cursor-not-allowed`}>
        {fullLabel}
      </span>
    );
  }
  return (
    <Link href={href} className={`${className} ${activeClassName} transition-colors`}>
      {label}
    </Link>
  );
}
