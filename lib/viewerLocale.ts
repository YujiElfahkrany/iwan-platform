import { routing } from "@/i18n/routing";

export type ViewerLocale = (typeof routing.locales)[number];

/** The ?locale= a notes request asked for; the platform default when missing or unknown. */
export function readViewerLocale(raw: string | null): ViewerLocale {
  return raw !== null && (routing.locales as readonly string[]).includes(raw)
    ? (raw as ViewerLocale)
    : routing.defaultLocale;
}
