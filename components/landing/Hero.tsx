"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { usePortalHrefs } from "./usePortalHrefs";

const FEATURES = [
  { title: "feat1_title", desc: "feat1_desc" },
  { title: "feat2_title", desc: "feat2_desc" },
  { title: "feat3_title", desc: "feat3_desc" },
] as const;

/** `live`: a lesson is running on the platform right now; the badge shows only then. */
export function Hero({ live }: { live: boolean }) {
  const t = useTranslations("hero");
  const { studentHref, teacherHref } = usePortalHrefs();

  return (
    <>
      <section className="relative isolate flex min-h-[clamp(560px,88vh,920px)] items-center bg-[#18120e]">
        {/* The photograph is upright, so stretched across a wide screen it would
            show only a thin close-up band. On wide screens it fills the side
            away from the text instead, and fades into the dark ground under the
            text. It is decoration: the heading carries the meaning. */}
        <div className="absolute inset-y-0 end-0 -z-20 w-full md:w-[64%] md:[mask-image:linear-gradient(to_right,transparent,black_42%)] md:rtl:[mask-image:linear-gradient(to_left,transparent,black_42%)]">
          <Image
            src="/azhar-arcade.jpg"
            alt=""
            fill
            priority
            sizes="(min-width: 768px) 64vw, 100vw"
            className="object-cover object-[50%_32%]"
          />
        </div>
        <div className="hero-scrim absolute inset-0 -z-10" />

        <div className="mx-auto w-full max-w-[1220px] px-6 pt-14 pb-32">
          <div className="max-w-xl">
            <Image
              src="/logo.png"
              alt=""
              width={104}
              height={104}
              className="mb-5 h-auto w-[clamp(80px,8.5vw,116px)] drop-shadow-[0_0_22px_rgba(255,236,200,0.38)]"
              unoptimized
            />
            {live && (
              <span className="mb-4 flex items-center gap-2.5 font-heading text-[0.85rem] tracking-wide text-[#e6dccb]">
                <span className="relative flex size-[7px] shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-gilt opacity-75 motion-reduce:animate-none" />
                  <i className="relative block size-[7px] rounded-full bg-gilt shadow-[0_0_0_4px_rgba(168,134,58,0.26)]" />
                </span>
                {t("live_now")}
              </span>
            )}
            <h1 className="mb-5 text-[clamp(36px,5.8vw,70px)] leading-[1.12] font-semibold rtl:leading-[1.4] text-[#fff9ee] [text-shadow:0_2px_24px_rgba(0,0,0,0.4)]">
              {t("title")}
            </h1>
            <p className="max-w-[30rem] text-[clamp(1.05rem,1.75vw,1.3rem)] leading-relaxed text-[#ece2d1]">
              {t("subtitle")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href={studentHref} variant="gilt" size="lg">
                {t("cta_student")}
              </ButtonLink>
              <ButtonLink href={teacherHref} variant="onphoto" size="lg">
                {t("cta_teacher")}
              </ButtonLink>
            </div>
          </div>
        </div>

        <p className="absolute end-4 bottom-16 font-heading text-[10.5px] text-white/60 max-md:bottom-10" dir="ltr">
          al-Azhar, Cairo · Francisco Anzola,{" "}
          <a href="https://creativecommons.org/licenses/by/2.0/" className="underline" target="_blank" rel="noopener noreferrer">
            CC BY 2.0
          </a>
        </p>
      </section>

      {/* The shelf the photograph sits down onto */}
      <div className="relative z-[3] -mt-8 md:-mt-[54px]">
        <div className="mx-auto max-w-[1220px] px-6">
          <div className="grid border border-rule bg-paper shadow-[0_18px_50px_rgba(30,24,18,0.17)] md:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="border-rule px-7 pt-6 pb-7 max-md:border-b max-md:last:border-b-0 md:border-e md:last:border-e-0">
                <h3 className="mb-1.5 text-lg font-semibold">{t(f.title)}</h3>
                <p className="text-[0.9rem] leading-normal text-ink-soft">{t(f.desc)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
