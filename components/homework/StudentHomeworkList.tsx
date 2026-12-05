"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDate } from "@/components/LocalDate";
import { fetchJson } from "@/components/exam/fetchJson";
import { WorkRow, uploadHandIn, type WorkHandIn } from "@/components/work/WorkRow";

interface StudentHomework {
  id: string;
  title: string;
  instructions: string;
  maxMarks: number;
  classTitle: string;
  deadline: string;
  submission: WorkHandIn | null;
}

/**
 * The homework set in the student's classes, with an upload button for each
 * while it is open. The homework email links here (#homework).
 */
export function StudentHomeworkList() {
  const t = useTranslations("homework");
  const locale = useLocale();
  const [homework, setHomework] = useState<StudentHomework[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  // When the list was read: "closed" holds for that moment, and the server checks again on upload.
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(() => {
    fetchJson<{ homework: StudentHomework[] }>("/api/homework")
      .then((list) => {
        setHomework(list.homework);
        setLoadedAt(Date.now());
        setFailed(false);
      })
      .catch((err) => {
        console.error(err);
        setFailed(true);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(homeworkId: string, file: File) {
    setUploading(homeworkId);
    try {
      await uploadHandIn({ homeworkId }, file);
      toast.success(t("submitted"));
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("submit_failed"));
    } finally {
      setUploading(null);
    }
  }

  if (homework !== null && homework.length === 0 && !failed) return null;

  return (
    <Card id="homework">
      <CardHeader><CardTitle className="text-base">{t("student_title")}</CardTitle></CardHeader>
      <CardContent className="pt-0">
        {failed ? (
          <p className="text-sm text-destructive">{t("load_failed")}</p>
        ) : homework === null ? (
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        ) : (
          homework.map((h) => (
            <WorkRow
              key={h.id}
              title={h.title}
              details={
                <>
                  {h.classTitle} · {t("marks_n", { n: h.maxMarks })} · {t("due")}: <LocalDate iso={h.deadline} locale={locale} />
                  {h.instructions && <span dir="auto" className="block whitespace-pre-line">{h.instructions}</span>}
                </>
              }
              maxMarks={h.maxMarks}
              handIn={h.submission ?? undefined}
              isUploading={uploading === h.id}
              closed={new Date(h.deadline).getTime() <= loadedAt}
              onUpload={(file) => upload(h.id, file)}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}
