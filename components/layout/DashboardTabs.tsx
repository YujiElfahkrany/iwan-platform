"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { DASHBOARD_SECTIONS, locateDashboardPage, type DashboardRole } from "@/lib/dashboardNav";

/**
 * The pages of the current menu section, as tabs above the page. Nothing is
 * drawn for a section that has a single page.
 */
export function DashboardTabs({ role }: { role: DashboardRole }) {
  const t = useTranslations("dashboard");
  const pathname = usePathname();
  const current = locateDashboardPage(DASHBOARD_SECTIONS[role], pathname);
  if (!current || current.section.pages.length < 2) return null;

  return (
    <nav aria-label={t(current.section.labelKey)} className="mb-6 flex flex-wrap gap-1 border-b border-[#cec6b2]">
      {current.section.pages.map((page) => {
        const active = page.href === current.page.href;
        return (
          <Link
            key={page.href}
            href={page.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              active
                ? "border-[#7a2e3f] text-[#7a2e3f]"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t(page.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
