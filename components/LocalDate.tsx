"use client";

import { useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import { PLATFORM_TIMEZONE, zonedTimeText } from "@/lib/datetime";

const subscribe = () => () => {};
const viewerZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const platformZone = () => PLATFORM_TIMEZONE;

/**
 * A lesson time as the platform states it, named ("10:00 Egypt Time"), with
 * the viewer's own clock in brackets when theirs reads differently
 * ("(08:00 United Kingdom Time)"). The server renders the Egypt time alone, so
 * its output does not depend on where the server runs; the bracket appears
 * once the browser knows its own timezone.
 *
 * `end` turns it into a span ("10:00–11:00"); variant "time" leaves the date
 * out, for a time listed under a date that is already shown.
 */
export function LocalDate({
  iso,
  end,
  locale: localeProp,
  variant = "datetime",
}: {
  iso: string | Date;
  end?: string | Date | null;
  /** Defaults to the page's language. */
  locale?: string;
  variant?: "datetime" | "time";
}) {
  const pageLocale = useLocale();
  const locale = localeProp ?? pageLocale;
  const timeZone = useSyncExternalStore(subscribe, viewerZone, platformZone);
  const start = new Date(iso);
  const { main, local } = zonedTimeText({
    start,
    end: end ? new Date(end) : null,
    locale,
    viewerTimeZone: timeZone,
    variant,
  });

  return (
    <time dateTime={start.toISOString()}>
      {main}
      {local && <span className="opacity-70"> ({local})</span>}
    </time>
  );
}
