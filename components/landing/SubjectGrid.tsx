import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { ButtonLink } from "@/components/ui/button-link";
import { SectionHead } from "./SectionHead";

const SUBJECTS = ["quran", "tajweed", "fiqh", "aqeedah", "seerah", "hadith", "arabic", "tafseer"] as const;

export function SubjectGrid() {
  const t = useTranslations("subjects");

  return (
    <section className="py-[72px]">
      <div className="mx-auto max-w-[1220px] px-6">
        <SectionHead title={t("title")} subtitle={t("subtitle")} centered />
        {/* Eight lodges sharing their walls: the grid draws the top and start rules, each lodge its end and bottom. */}
        <div className="grid border-s border-t border-rule sm:grid-cols-2 lg:grid-cols-4">
          {SUBJECTS.map((key) => (
            <Link
              key={key}
              href={`/teachers?subject=${key}`}
              className="flex flex-col gap-1.5 border-e border-b border-rule px-5.5 pt-6 pb-6.5 transition-colors duration-200 hover:bg-paper focus-visible:bg-paper"
            >
              <h3 className="text-[19px] font-semibold">{t(key)}</h3>
              <p className="text-sm leading-normal text-ink-soft">{t(`${key}_desc`)}</p>
            </Link>
          ))}
        </div>
        <div className="mt-7 text-center">
          <ButtonLink href="/teachers" variant="outline" size="lg">
            {t("browse_btn")}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
