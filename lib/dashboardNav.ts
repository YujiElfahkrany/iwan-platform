// The dashboard menu: a few sections, each holding one or more pages. The side
// menu shows the sections; a section with several pages shows them as tabs.

export type DashboardRole = "student" | "teacher";

export interface NavPage {
  /** Translation key (dashboard namespace) of the tab label. */
  labelKey: string;
  href: string;
}

export interface NavSection {
  /** Translation key (dashboard namespace) of the menu label. */
  labelKey: string;
  /** The first page is where the menu item leads. */
  pages: NavPage[];
}

export const DASHBOARD_SECTIONS: Record<DashboardRole, NavSection[]> = {
  student: [
    { labelKey: "nav_home", pages: [{ labelKey: "nav_home", href: "/dashboard/student" }] },
    {
      labelKey: "nav_classes",
      pages: [
        { labelKey: "nav_classes", href: "/dashboard/student/classes" },
        { labelKey: "exams", href: "/dashboard/student/exams" },
        { labelKey: "assignments", href: "/dashboard/student/progress" },
      ],
    },
    {
      labelKey: "nav_private_lessons",
      pages: [{ labelKey: "nav_private_lessons", href: "/dashboard/student/teachers" }],
    },
    {
      labelKey: "nav_account",
      pages: [
        { labelKey: "my_bookings", href: "/dashboard/student/bookings" },
        { labelKey: "settings", href: "/dashboard/student/settings" },
      ],
    },
  ],
  teacher: [
    { labelKey: "nav_home", pages: [{ labelKey: "nav_home", href: "/dashboard/teacher" }] },
    {
      labelKey: "nav_classes",
      pages: [
        { labelKey: "my_classes", href: "/dashboard/teacher/classes" },
        { labelKey: "assignments", href: "/dashboard/teacher/assignments" },
        { labelKey: "exams", href: "/dashboard/teacher/exams" },
      ],
    },
    {
      labelKey: "nav_schedule",
      pages: [
        { labelKey: "availability", href: "/dashboard/teacher/availability" },
        { labelKey: "my_bookings", href: "/dashboard/teacher/bookings" },
      ],
    },
    { labelKey: "settings", pages: [{ labelKey: "settings", href: "/dashboard/teacher/settings" }] },
  ],
};

/** Whether `pathname` is this page or something beneath it. */
function isWithin(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The page a path belongs to, and its section. The longest matching address
 * wins, so `/dashboard/student/exams/123` is the exams page and not the home
 * page whose address it also starts with. Null for a path outside the menu.
 */
export function locateDashboardPage(
  sections: readonly NavSection[],
  pathname: string,
): { section: NavSection; page: NavPage } | null {
  let best: { section: NavSection; page: NavPage } | null = null;
  for (const section of sections) {
    for (const page of section.pages) {
      if (!isWithin(pathname, page.href)) continue;
      if (!best || page.href.length > best.page.href.length) best = { section, page };
    }
  }
  return best;
}
