"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { SectionHead } from "./SectionHead";

export function FAQSection() {
  const t = useTranslations("faq");
  const [open, setOpen] = useState<number | null>(null);

  const items = [
    { q: t("q1"), a: t("a1") },
    { q: t("q2"), a: t("a2") },
    { q: t("q3"), a: t("a3") },
    { q: t("q4"), a: t("a4") },
  ];

  return (
    <section className="py-[72px]">
      <div className="mx-auto max-w-[1220px] px-6">
        <SectionHead title={t("title")} centered />
        <div className="mx-auto max-w-[780px] border-t border-rule">
          {items.map((item, i) => (
            <div key={i} className="border-b border-rule">
              <button
                className="flex w-full items-center justify-between gap-4 py-5 text-start font-heading text-[17.5px] hover:text-burgundy"
                aria-expanded={open === i}
                onClick={() => setOpen(open === i ? null : i)}
              >
                <span className="flex-1">{item.q}</span>
                <ChevronDown
                  className={cn("h-4 w-4 shrink-0 text-burgundy transition-transform duration-200", open === i && "rotate-180")}
                />
              </button>
              {open === i && <p className="max-w-[64ch] pb-5 text-[0.97rem] text-ink-soft">{item.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
