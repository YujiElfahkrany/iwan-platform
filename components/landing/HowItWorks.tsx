import Image from "next/image";
import { useTranslations } from "next-intl";
import { SectionHead } from "./SectionHead";

const STEPS = [
  { num: "01", titleKey: "step1_title", descKey: "step1_desc", details: ["step1_detail1", "step1_detail2", "step1_detail3"] },
  { num: "02", titleKey: "step2_title", descKey: "step2_desc", details: ["step2_detail1", "step2_detail2", "step2_detail3"] },
  { num: "03", titleKey: "step3_title", descKey: "step3_desc", details: ["step3_detail1", "step3_detail2", "step3_detail3"] },
] as const;

export function HowItWorks() {
  const t = useTranslations("howItWorks");

  return (
    <section className="relative isolate py-[72px] text-[#f2e9da]">
      {/* The colonnade of Ibn Tulun, darkened so the steps read on top of it. */}
      <Image src="/ibn-tulun-colonnade.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover" />
      <div className="absolute inset-0 -z-10 bg-linear-to-b from-[rgba(16,12,9,0.84)] to-[rgba(16,12,9,0.72)]" />

      <div className="mx-auto max-w-[1220px] px-6">
        <SectionHead title={t("title")} subtitle={t("subtitle")} onPhoto />
        <div className="grid gap-7 md:grid-cols-3">
          {STEPS.map((step) => (
            <div key={step.num} className="border-t-2 border-gilt pt-5">
              <span className="mb-2 block font-heading text-[13px] tracking-[0.09em] text-gilt-light">{step.num}</span>
              <h3 className="mb-2 text-xl font-semibold text-[#fff9ee]">{t(step.titleKey)}</h3>
              <p className="mb-3 text-[0.97rem] text-[#dcd0bb]">{t(step.descKey)}</p>
              <ul className="flex flex-col gap-2.5">
                {step.details.map((key) => (
                  <li
                    key={key}
                    className="relative ps-4 text-[0.9rem] leading-normal text-[#c8bca7] before:absolute before:start-0 before:top-[0.62em] before:size-1.5 before:rotate-45 before:bg-gilt"
                  >
                    {t(key)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
