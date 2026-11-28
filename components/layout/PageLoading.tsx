import Image from "next/image";
import { useTranslations } from "next-intl";

/** Shown in place of a whole page while the server prepares it. */
export function PageLoading() {
  const t = useTranslations("common");
  return (
    <div role="status" className="flex min-h-[70vh] flex-col items-center justify-center gap-4">
      <Image src="/logo.png" alt="" width={72} height={72} className="animate-pulse motion-reduce:animate-none" unoptimized />
      <p className="font-heading text-sm text-ink-soft">{t("loading")}</p>
    </div>
  );
}

const BLOCK = "animate-pulse rounded-sm bg-ink/10 motion-reduce:animate-none";

/** Shown in a dashboard's content area while its page is prepared: the menu
 *  stays in place and the outline of a page (title, figures, a list) fills in. */
export function DashboardLoading() {
  const t = useTranslations("common");
  return (
    <div role="status" aria-label={t("loading")} className="max-w-5xl space-y-6">
      <div className={`${BLOCK} h-8 w-56`} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${BLOCK} h-24`} />
        ))}
      </div>
      <div className="space-y-3 border border-rule bg-paper p-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${BLOCK} h-10`} />
        ))}
      </div>
    </div>
  );
}
