"use client";

import { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  CalendarDays,
  BookOpen,
  Users,
  LogOut,
  GraduationCap,
  ShieldCheck,
  Wallet,
  Menu,
  X,
  Home,
  Settings,
  Video,
  HandHeart,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { TopUpDialog } from "@/components/student/TopUpDialog";
import { HelpLink } from "@/components/layout/HelpLink";
import { DASHBOARD_SECTIONS, locateDashboardPage, type NavSection } from "@/lib/dashboardNav";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  /** A count shown beside the label when it is above zero. */
  badge?: number;
  /** Set when the caller knows better than the address whether this is the
   *  current item: a section stays lit on any of its pages. */
  active?: boolean;
}

const SECTION_ICONS: Record<string, React.ReactNode> = {
  nav_home: <LayoutDashboard className="h-4 w-4" />,
  nav_classes: <GraduationCap className="h-4 w-4" />,
  nav_private_lessons: <Users className="h-4 w-4" />,
  nav_schedule: <CalendarDays className="h-4 w-4" />,
  nav_account: <Settings className="h-4 w-4" />,
  settings: <Settings className="h-4 w-4" />,
};

interface DashboardSidebarProps {
  role: "teacher" | "student" | "admin";
  userName: string;
  balance?: number;
  /** Admin only: top-up requests waiting for review. */
  pendingTopUps?: number;
  pendingAid?: number;
}

function SidebarContent({
  links,
  userName,
  roleLabel,
  balance,
  onLinkClick,
}: {
  links: NavItem[];
  userName: string;
  roleLabel: string;
  balance?: number;
  onLinkClick?: () => void;
}) {
  const pathname = usePathname();
  const locale = useLocale();
  const tNav = useTranslations("nav");
  const td = useTranslations("dashboard");
  const role = links[0]?.href.split("/")[2] as string;

  // The way back to the home page sits at the top of the menu, where it is
  // seen first, and again at the foot next to logging out.
  const homeLink = (
    <Link
      href="/"
      onClick={onLinkClick}
      className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors w-full"
    >
      <Home className="h-4 w-4" />
      {tNav("home")}
    </Link>
  );

  return (
    <>
      {/* Room at the end for the drawer's close button on phones. */}
      <div className="px-4 pt-3 pe-12 md:pe-4">{homeLink}</div>
      <div className="px-6 pt-3 pb-6 border-b border-sidebar-border">
        <p className="text-xs text-sidebar-foreground/60 mb-1">{roleLabel}</p>
        <p className="font-semibold truncate">{userName}</p>
      </div>
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {links.map((item) => {
          const active =
            item.active ??
            (pathname === item.href ||
              (item.href !== `/dashboard/${role}` && pathname.startsWith(item.href + "/")));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onLinkClick}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-sidebar-foreground/80"
              )}
            >
              {item.icon}
              {item.label}
              {!!item.badge && (
                <span className="ms-auto min-w-5 rounded-full bg-red-600 px-1.5 text-center text-xs font-semibold leading-5 text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {balance !== undefined && (
        <div className="px-4 py-3 border-t border-sidebar-border">
          <div className="bg-[#c9a961]/10 border border-[#c9a961]/25 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-2">
              <Wallet className="h-3.5 w-3.5 text-[#c9a961]" />
              <span className="text-xs text-sidebar-foreground/60">{td("my_balance")}</span>
            </div>
            <TopUpDialog balance={balance} />
          </div>
        </div>
      )}
      <div className="p-4 border-t border-sidebar-border space-y-1">
        <HelpLink
          onClick={onLinkClick}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors w-full"
        />
        {homeLink}
        <Button
          variant="ghost"
          className="w-full justify-start gap-3 text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
          onClick={() => signOut({ callbackUrl: `/${locale}` })}
        >
          <LogOut className="h-4 w-4" />
          {tNav("logout")}
        </Button>
      </div>
    </>
  );
}

export function DashboardSidebar({ role, userName, balance, pendingTopUps, pendingAid }: DashboardSidebarProps) {
  const t = useTranslations("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);

  const pathname = usePathname();
  // Students and teachers get a short menu of sections; a section's other
  // pages are reached through the tabs above the page (see DashboardTabs).
  const sectionLinks = (sections: NavSection[]): NavItem[] => {
    const current = locateDashboardPage(sections, pathname);
    return sections.map((section) => ({
      href: section.pages[0].href,
      label: t(section.labelKey),
      icon: SECTION_ICONS[section.labelKey],
      active: current?.section === section,
    }));
  };

  const adminLinks: NavItem[] = [
    { href: `/dashboard/admin`, label: t("admin_overview"), icon: <ShieldCheck className="h-4 w-4" /> },
    { href: `/dashboard/admin/students`, label: t("admin_students"), icon: <GraduationCap className="h-4 w-4" /> },
    { href: `/dashboard/admin/teachers`, label: t("admin_teachers"), icon: <Users className="h-4 w-4" /> },
    { href: `/dashboard/admin/classes`, label: t("admin_classes"), icon: <BookOpen className="h-4 w-4" /> },
    { href: `/dashboard/admin/meetings`, label: t("admin_meetings"), icon: <Video className="h-4 w-4" /> },
    { href: `/dashboard/admin/topup`, label: t("admin_topup"), icon: <Wallet className="h-4 w-4" />, badge: pendingTopUps },
    { href: `/dashboard/admin/financial-aid`, label: t("admin_financial_aid"), icon: <HandHeart className="h-4 w-4" />, badge: pendingAid },
  ];

  const links = role === "admin" ? adminLinks : sectionLinks(DASHBOARD_SECTIONS[role]);
  const tNav = useTranslations("nav");
  const roleLabel = role === "admin" ? tNav("role_admin") : role === "teacher" ? tNav("role_teacher") : tNav("role_student");

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 min-h-screen bg-sidebar text-sidebar-foreground flex-col shrink-0">
        <SidebarContent links={links} userName={userName} roleLabel={roleLabel} balance={balance} />
      </aside>

      {/* Mobile hamburger button */}
      <button
        className="md:hidden fixed top-4 start-4 z-40 p-2 rounded-lg bg-sidebar text-sidebar-foreground shadow-md"
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile drawer */}
      {mobileOpen && (
        <>
          <div
            className="md:hidden fixed inset-0 z-40 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="md:hidden fixed inset-y-0 start-0 z-50 w-72 bg-sidebar text-sidebar-foreground flex flex-col shadow-2xl">
            <div className="absolute top-3 end-3">
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg hover:bg-sidebar-accent text-sidebar-foreground/60 hover:text-sidebar-foreground"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent
              links={links}
              userName={userName}
              roleLabel={roleLabel}
              balance={balance}
              onLinkClick={() => setMobileOpen(false)}
            />
          </aside>
        </>
      )}
    </>
  );
}
