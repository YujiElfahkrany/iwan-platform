"use client";

import { useTranslations, useLocale } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Menu, Globe } from "lucide-react";
import { useState } from "react";
import Image from "next/image";
import { ButtonLink } from "@/components/ui/button-link";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { HelpLink } from "@/components/layout/HelpLink";

// Language names are always shown in their own language, so they live here
// rather than in the translation catalogs.
const LANGUAGES = [
  { code: "ar", label: "العربية" },
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
] as const;

export function Navbar() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);

  function switchLocale(target: string) {
    router.push(pathname, { locale: target });
  }

  const navLinks = [
    { href: "/", label: t("home") },
    { href: "/teachers", label: t("teachers") },
    { href: "/classes", label: t("classes") },
    { href: "/financial-aid", label: t("financial_aid") },
  ];

  const languageMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex cursor-pointer items-center gap-1.5 text-sm text-ink-soft outline-none transition-colors hover:text-burgundy">
        <Globe className="h-4 w-4" />
        {LANGUAGES.find((l) => l.code === locale)?.label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGUAGES.map((l) => (
          <DropdownMenuItem key={l.code} disabled={l.code === locale} onClick={() => switchLocale(l.code)}>
            {l.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <header className="sticky top-0 z-50 w-full border-b border-rule bg-ground/92 backdrop-blur-md">
      <nav className="mx-auto flex min-h-[74px] max-w-[1220px] items-center gap-4 px-6 lg:gap-6">
        {/* Brand, at the start of the line: right in Arabic, left in English and Russian */}
        <Link href="/" className="me-auto flex items-center gap-3 transition-opacity hover:opacity-80">
          <Image src="/logo.png" alt="إيوان" width={46} height={46} className="shrink-0" unoptimized />
          <span className="hidden font-heading text-[19px] leading-tight font-semibold sm:inline">{t("brand")}</span>
        </Link>

        {/* Desktop page links */}
        <div className="hidden items-center gap-6 lg:flex">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="border-b-[1.5px] border-transparent py-1 font-heading text-[0.95rem] text-ink-soft transition-colors hover:border-burgundy hover:text-burgundy"
            >
              {l.label}
            </Link>
          ))}
        </div>

        <HelpLink className="hidden items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-burgundy md:flex" />

        {languageMenu}

        {/* Portals for visitors, dashboard and account menu once signed in */}
        {session?.user ? (
          <>
            <ButtonLink href={`/dashboard/${session.user.role}`} variant="outline">
              {t("dashboard")}
            </ButtonLink>
            <div className="hidden md:block">
              <DropdownMenu>
                <DropdownMenuTrigger className="relative h-8 w-8 cursor-pointer rounded-full outline-none">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={session.user.image ?? ""} />
                    <AvatarFallback className="bg-burgundy text-xs text-paper">
                      {session.user.name?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem>
                    <Link href={`/dashboard/${session.user.role}`} className="w-full">{t("dashboard")}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => signOut({ callbackUrl: `/${locale}` })} className="text-destructive">
                    {t("logout")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        ) : (
          <div className="hidden gap-2.5 sm:flex">
            <ButtonLink href="/auth/login?role=student" variant="outline">
              {t("student_portal")}
            </ButtonLink>
            <ButtonLink href="/auth/login?role=teacher">
              {t("teacher_portal")}
            </ButtonLink>
          </div>
        )}

        {/* Phone and tablet menu */}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className="rounded-sm p-2 text-ink transition-colors hover:bg-burgundy/10 lg:hidden">
            <Menu className="h-5 w-5" />
          </SheetTrigger>
          <SheetContent side={locale === "ar" ? "right" : "left"} className="border-rule bg-paper px-8">
            <div className="mt-8 flex flex-col gap-5">
              {navLinks.map((l) => (
                <Link key={l.href} href={l.href} className="font-heading text-lg text-ink hover:text-burgundy" onClick={() => setOpen(false)}>
                  {l.label}
                </Link>
              ))}
              <hr className="border-rule" />
              {session?.user ? (
                <>
                  <Link href={`/dashboard/${session.user.role}`} className="font-heading text-lg text-burgundy" onClick={() => setOpen(false)}>
                    {t("dashboard")}
                  </Link>
                  <HelpLink
                    className="flex items-center gap-2 font-heading text-lg text-ink-soft hover:text-burgundy"
                    onClick={() => setOpen(false)}
                  />
                  <button onClick={() => signOut({ callbackUrl: `/${locale}` })} className="text-start font-heading text-lg text-red-600">
                    {t("logout")}
                  </button>
                </>
              ) : (
                <>
                  <Link href="/auth/login?role=student" className="flex items-center gap-2 font-heading text-lg text-ink-soft hover:text-burgundy" onClick={() => setOpen(false)}>
                    <Image src="/student-login.png" alt="" width={24} height={30} className="object-contain" unoptimized />
                    {t("student_portal")}
                  </Link>
                  <Link href="/auth/login?role=teacher" className="flex items-center gap-2 font-heading text-lg text-ink-soft hover:text-burgundy" onClick={() => setOpen(false)}>
                    <Image src="/teacher-login.png" alt="" width={24} height={30} className="object-contain" unoptimized />
                    {t("teacher_portal")}
                  </Link>
                </>
              )}
              <div className="flex gap-5">
                {LANGUAGES.filter((l) => l.code !== locale).map((l) => (
                  <button
                    key={l.code}
                    onClick={() => {
                      switchLocale(l.code);
                      setOpen(false);
                    }}
                    className="text-start text-sm text-ink-soft hover:text-burgundy"
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
