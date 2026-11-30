import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";

export interface TodoItem {
  text: string;
  href: string;
}

/**
 * The things waiting for the person, first on their home page, each a link to
 * where it is dealt with. Draws nothing when nothing waits.
 */
export function TodoList({ title, openLabel, items }: { title: string; openLabel: string; items: TodoItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="rounded-xl border border-[#7a2e3f]/30 bg-[#7a2e3f]/5 p-4">
      <h2 className="mb-2 text-sm font-semibold text-[#7a2e3f]">{title}</h2>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item.href + item.text}>
            <Link href={item.href} className="flex items-center justify-between gap-3 text-sm font-medium hover:underline">
              <span className="min-w-0 break-words">{item.text}</span>
              <span className="flex shrink-0 items-center gap-1 text-[#7a2e3f]">
                {openLabel} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
