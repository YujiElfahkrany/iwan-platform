"use client";

import { useCallback, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, FileText, Loader2, Users, X } from "lucide-react";
import { toast } from "sonner";

interface SessionNoteItem {
  dateKey: string;
  /** null on a day that has pictures but no written note. */
  status: "pending" | "done" | "failed" | null;
  /** The summary already picked for the viewer's language by the API. */
  note: string | null;
  /** Pictures of the teacher's shared screen taken that day. */
  screenshots: { id: string; takenByName: string }[];
  /** Names of the students who came, alphabetical. */
  attendees: string[];
}

/** Same locale → BCP 47 mapping the platform uses elsewhere for dates. */
const DATE_FORMAT_LOCALES: Record<string, string> = {
  ar: "ar-EG",
  ru: "ru-RU",
  en: "en-GB",
};

/**
 * A dateKey is a bare calendar day (already resolved in the platform timezone),
 * so it must be formatted at UTC: reading it in the viewer's timezone would
 * shift the day for anyone west of Cairo.
 */
function formatDateKey(dateKey: string, locale: string): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString(
    DATE_FORMAT_LOCALES[locale] ?? "en-GB",
    { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }
  );
}

/**
 * Collapsible list of AI session notes for one group class, with the screen
 * pictures taken in each session. The notes are model-generated from what
 * participants said, so the text is rendered as plain React nodes only — never
 * as HTML.
 */
export function ClassSessionNotes({
  classId,
  canDeleteScreenshots = false,
}: {
  classId: string;
  /** The class's teacher may take pictures back out of the notes. */
  canDeleteScreenshots?: boolean;
}) {
  const t = useTranslations("notes");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState<SessionNoteItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failedToLoad, setFailedToLoad] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailedToLoad(false);
    try {
      const res = await fetch(`/api/classes/${classId}/notes?locale=${locale}`);
      if (!res.ok) throw new Error(`Session notes request failed: ${res.status}`);
      const data = await res.json();
      setSessions(data.sessions);
    } catch (err) {
      console.error(err);
      setFailedToLoad(true);
    } finally {
      setLoading(false);
    }
  }, [classId, locale]);

  async function deleteScreenshot(dateKey: string, id: string) {
    try {
      const res = await fetch(`/api/classes/${classId}/screenshots/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Screenshot delete failed: ${res.status}`);
      setSessions(
        (current) =>
          current?.map((s) =>
            s.dateKey === dateKey ? { ...s, screenshots: s.screenshots.filter((shot) => shot.id !== id) } : s
          ) ?? null
      );
    } catch (err) {
      console.error(err);
      toast.error(t("screenshot_delete_failed"));
    }
  }

  // Fetched on first expand only: a class list renders many of these cards.
  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && sessions === null && !loading) load();
  }

  return (
    <div className="border-t pt-3">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-start gap-2 text-start text-sm font-medium text-foreground transition-colors hover:text-primary"
      >
        <FileText className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 break-words leading-relaxed">{t("title")}</span>
        <ChevronDown
          className={`mt-0.5 h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="mt-3 space-y-2">
          {loading ? (
            <div className="flex justify-center py-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          ) : failedToLoad ? (
            <p className="break-words text-sm leading-relaxed text-destructive">{t("load_error")}</p>
          ) : sessions?.length === 0 ? (
            <p className="break-words text-sm leading-relaxed text-muted-foreground">{t("none")}</p>
          ) : (
            sessions?.map((s) => (
              <div key={s.dateKey} className="rounded-lg border bg-muted/30 p-3">
                <p className="break-words text-xs font-medium leading-relaxed text-muted-foreground">
                  {t("generated_on", { date: formatDateKey(s.dateKey, locale) })}
                </p>
                {s.attendees.length > 0 && (
                  <p className="mt-1.5 flex items-start gap-1.5 break-words text-xs leading-relaxed text-foreground">
                    <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0">
                      {t("attended", {
                        count: s.attendees.length,
                        names: new Intl.ListFormat(locale, { type: "conjunction" }).format(s.attendees),
                      })}
                    </span>
                  </p>
                )}
                {s.status === "done" && s.note ? (
                  <div
                    dir="auto"
                    className="mt-1.5 space-y-1.5 break-words text-sm leading-relaxed text-foreground"
                  >
                    {s.note
                      .split("\n")
                      .filter((line) => line.trim() !== "")
                      .map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                  </div>
                ) : s.status !== null ? (
                  <p className="mt-1.5 break-words text-sm leading-relaxed text-muted-foreground">
                    {s.status === "pending" ? t("pending") : t("failed")}
                  </p>
                ) : null}
                {s.screenshots.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {s.screenshots.map((shot) => {
                      const src = `/api/classes/${classId}/screenshots/${shot.id}`;
                      const caption = t("screenshot_by", { name: shot.takenByName });
                      return (
                        <div key={shot.id} className="relative">
                          <a href={src} target="_blank" rel="noreferrer" title={caption}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own guarded route, which the image optimizer cannot sign in to */}
                            <img
                              src={src}
                              alt={caption}
                              loading="lazy"
                              className="aspect-video w-full rounded-md border bg-muted object-contain"
                            />
                          </a>
                          {canDeleteScreenshots && (
                            <button
                              type="button"
                              onClick={() => void deleteScreenshot(s.dateKey, shot.id)}
                              aria-label={t("screenshot_delete")}
                              title={t("screenshot_delete")}
                              className="absolute top-1 end-1 rounded-full bg-background/90 p-1 text-foreground hover:bg-destructive hover:text-white transition-colors"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
