"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { usePortalHrefs } from "./usePortalHrefs";

/** The student and teacher doors: the academy's own cartouches, each with its register link. */
export function WaysIn() {
  const t = useTranslations("hero");
  const { studentHref, teacherHref } = usePortalHrefs();

  const ways = [
    { href: studentHref, image: "/student-login.png", alt: "الطالب", label: t("cta_student"), registerHref: "/auth/register/student", register: t("login_student") },
    { href: teacherHref, image: "/teacher-login.png", alt: "المعلم", label: t("cta_teacher"), registerHref: "/auth/register/teacher", register: t("login_teacher") },
  ];

  return (
    <section className="sahn-pattern relative isolate border-y border-rule bg-ground-2 py-[72px]">
      <div className="mx-auto grid max-w-[928px] gap-6 px-6 sm:grid-cols-2">
        {ways.map((w) => (
          <div
            key={w.registerHref}
            className="flex flex-col items-center gap-3 border border-rule bg-paper px-6 pt-7 pb-6 text-center transition duration-200 hover:-translate-y-[3px] hover:border-burgundy motion-reduce:transition-none"
          >
            <Link href={w.href} className="flex flex-col items-center gap-3">
              <Image src={w.image} alt={w.alt} width={186} height={248} className="h-auto w-full max-w-[186px]" unoptimized />
              <b className="font-heading text-[19px] font-semibold">{w.label}</b>
            </Link>
            <Link href={w.registerHref} className="text-[0.9rem] text-ink-soft hover:text-burgundy hover:underline">
              {w.register}
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
