"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDate } from "@/components/LocalDate";
import { fetchJson } from "@/components/exam/fetchJson";
import { HomeworkForm } from "./HomeworkForm";

interface TeacherHomework {
  id: string;
  title: string;
  classTitle: string;
  maxMarks: number;
  deadline: string;
  studentCount: number;
  submittedCount: number;
}

/**
 * The homework a teacher has set, and the button to set more. Hand-ins are
 * marked further down the assignments page with the curriculum work.
 */
export function TeacherHomeworkList() {
  const t = useTranslations("homework");
  const locale = useLocale();
  const [homework, setHomework] = useState<TeacherHomework[] | null>(null);
  const [classes, setClasses] = useState<{ _id: string; title: string }[]>([]);
  const [failed, setFailed] = useState(false);
  const [building, setBuilding] = useState(false);
  // Bumped to read the list again after homework was set.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchJson<{ homework: TeacherHomework[] }>("/api/homework"),
      fetchJson<{ _id: string; title: string }[]>("/api/classes?mine=true"),
    ])
      .then(([list, classList]) => {
        if (cancelled) return;
        setHomework(list.homework);
        setClasses(classList);
        setFailed(false);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-base">{t("set_title")}</CardTitle>
        {!building && (
          <Button size="sm" onClick={() => setBuilding(true)}>
            <Plus className="h-4 w-4" /> {t("new_homework")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {building && (
          <div className="rounded-lg border p-3">
            <HomeworkForm
              classes={classes}
              onCancel={() => setBuilding(false)}
              onCreated={() => {
                setBuilding(false);
                setVersion((v) => v + 1);
              }}
            />
          </div>
        )}
        {failed ? (
          <p className="text-sm text-destructive">{t("load_failed")}</p>
        ) : homework === null ? (
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        ) : homework.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("none_teacher")}</p>
        ) : (
          homework.map((h) => (
            <div key={h.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <p dir="auto" className="break-words font-medium text-sm">{h.title}</p>
                <p className="break-words text-xs text-muted-foreground">
                  {h.classTitle} · {t("marks_n", { n: h.maxMarks })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("due")}: <LocalDate iso={h.deadline} locale={locale} />
                </p>
              </div>
              <Badge variant="secondary">{t("handed_in_count", { n: h.submittedCount, total: h.studentCount })}</Badge>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
