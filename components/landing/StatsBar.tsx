import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";

interface Stats {
  teachers: number;
  students: number;
  classes: number;
  subjects: number;
}

export function StatsBar({ stats }: { stats: Stats }) {
  const t = useTranslations("stats");

  const items = [
    { value: stats.teachers, label: t("teachers") },
    { value: stats.students, label: t("students") },
    { value: stats.classes, label: t("classes") },
    { value: stats.subjects ?? 0, label: t("subjects") },
  ];

  return (
    <section className="pt-[62px] pb-[72px]">
      <div className="mx-auto max-w-[1220px] px-6">
        {/* One band cut into four: every cell draws its own end and bottom rule, the band clips the outer ones. */}
        <div className="overflow-hidden border-y border-rule bg-ground-2">
          <div className="-me-px -mb-px grid grid-cols-2 md:grid-cols-4">
            {items.map((item) => (
              <div key={item.label} className="border-e border-b border-rule px-5 py-7 text-center">
                <b className="block font-heading text-[clamp(30px,4.3vw,46px)] leading-none font-semibold text-burgundy tabular-nums">
                  {item.value.toLocaleString()}+
                </b>
                <span className="mt-2 block text-sm text-ink-soft">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-7 text-center">
          <ButtonLink href="/auth/register/student" size="lg">
            {t("register_now")}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
