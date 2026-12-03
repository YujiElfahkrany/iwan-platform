import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ALERT_SHARE, LIMITS, formatLimitAmount, usedShare, type LimitReading } from "@/lib/limits/rules";

/** The admin's view of every free-tier limit: how much is used, and of what. */
export async function LimitsCard({ readings }: { readings: LimitReading[] }) {
  const t = await getTranslations("admin");

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{t("limits_title")}</CardTitle>
        <p className="text-sm text-muted-foreground break-words">
          {t("limits_hint", { share: ALERT_SHARE * 100 })}
        </p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-rule">
          {readings.map((r) => {
            const spec = LIMITS[r.key];
            const amount = (n: number) =>
              spec.unit === "bytes" ? formatLimitAmount(spec.unit, n) : `${formatLimitAmount(spec.unit, n)} ${t(`limit_unit_${spec.unit}`)}`;
            const share = r.status === "ok" ? usedShare(r) : 0;
            const near = share >= ALERT_SHARE;
            return (
              <li key={r.key} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium">
                    {t(`limit_${r.key}`)}
                    <span className="ms-2 text-xs font-normal text-muted-foreground">
                      {t(spec.period === "day" ? "limit_per_day" : "limit_per_month")}
                      {spec.estimate && ` · ${t("limit_estimate")}`}
                    </span>
                  </span>
                  {r.status === "ok" && (
                    // Each amount isolated, so "362 دقيقة" keeps its own order
                    // inside a right-to-left line.
                    <span className={near ? "font-semibold text-burgundy dark:text-gilt" : "text-muted-foreground"}>
                      <bdi>{amount(r.used)}</bdi> / <bdi>{amount(spec.cap)}</bdi> · <bdi>{Math.round(share * 100)}%</bdi>
                    </span>
                  )}
                  {r.status === "not_configured" && (
                    <span className="text-muted-foreground">{t("limit_not_configured")}</span>
                  )}
                  {r.status === "error" && (
                    <span className="text-red-600 dark:text-red-400">{t("limit_error")}</span>
                  )}
                </div>
                {r.status === "ok" && (
                  <div
                    className="h-2 overflow-hidden rounded-full bg-rule/60"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(share * 100)}
                    aria-label={t(`limit_${r.key}`)}
                  >
                    <div
                      className={`h-full rounded-full ${near ? "bg-burgundy" : "bg-gilt"}`}
                      style={{ width: `${Math.min(100, share * 100)}%` }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
