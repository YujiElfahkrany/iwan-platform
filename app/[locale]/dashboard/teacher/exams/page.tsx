"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDate } from "@/components/LocalDate";
import { ExamBuilder } from "@/components/exam/ExamBuilder";
import { ExamSubmissions } from "@/components/exam/ExamSubmissions";
import { fetchJson } from "@/components/exam/fetchJson";

interface TeacherExam {
  id: string;
  title: string;
  classTitle: string;
  deadline: string;
  total: number;
  questionCount: number;
  studentCount: number;
  submittedCount: number;
  toReviewCount: number;
}

export default function TeacherExamsPage() {
  const t = useTranslations("exams");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [exams, setExams] = useState<TeacherExam[] | null>(null);
  const [classes, setClasses] = useState<{ _id: string; title: string }[]>([]);
  const [failed, setFailed] = useState(false);
  const [building, setBuilding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // Deleting takes the students' answers with it, so it asks first.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Bumped to read the list again after an exam was added, marked or deleted.
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchJson<{ exams: TeacherExam[] }>("/api/exams"),
      fetchJson<{ _id: string; title: string }[]>("/api/classes?mine=true"),
    ])
      .then(([examList, classList]) => {
        if (cancelled) return;
        setExams(examList.exams);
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

  async function deleteExam(id: string) {
    try {
      const res = await fetch(`/api/exams/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Exam delete failed: ${res.status}`);
      setConfirmDeleteId(null);
      reload();
    } catch (err) {
      console.error(err);
      toast.error(t("delete_failed"));
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("page_title")}</h1>
        {!building && (
          <Button onClick={() => setBuilding(true)}>
            <Plus className="h-4 w-4" /> {t("new_exam")}
          </Button>
        )}
      </div>

      {building && (
        <Card>
          <CardHeader><CardTitle>{t("new_exam")}</CardTitle></CardHeader>
          <CardContent>
            <ExamBuilder
              classes={classes}
              onCancel={() => setBuilding(false)}
              onCreated={() => {
                setBuilding(false);
                reload();
              }}
            />
          </CardContent>
        </Card>
      )}

      {failed ? (
        <p className="text-sm text-destructive">{t("load_failed")}</p>
      ) : exams === null ? (
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      ) : exams.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("none_teacher")}</p>
      ) : (
        exams.map((exam) => (
          <Card key={exam.id}>
            <CardContent className="space-y-3 pt-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p dir="auto" className="break-words font-semibold">{exam.title}</p>
                  <p className="break-words text-sm text-muted-foreground">
                    {exam.classTitle} · {t("questions_marks", { questions: exam.questionCount, marks: exam.total })}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("due")}: <LocalDate iso={exam.deadline} locale={locale} />
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {exam.toReviewCount > 0 && (
                    <Badge variant="destructive">{t("to_mark_count", { n: exam.toReviewCount })}</Badge>
                  )}
                  <Badge variant="secondary">
                    {t("handed_in_count", { n: exam.submittedCount, total: exam.studentCount })}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={openId === exam.id}
                  onClick={() => setOpenId(openId === exam.id ? null : exam.id)}
                >
                  {t("submissions")}
                  <ChevronDown className={`h-4 w-4 transition-transform ${openId === exam.id ? "rotate-180" : ""}`} />
                </Button>
                {confirmDeleteId === exam.id ? (
                  <>
                    <span className="text-sm text-destructive">{t("delete_confirm")}</span>
                    <Button variant="destructive" size="sm" onClick={() => void deleteExam(exam.id)}>
                      {tCommon("delete")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                      {tCommon("cancel")}
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" size="sm" aria-label={tCommon("delete")} onClick={() => setConfirmDeleteId(exam.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {openId === exam.id && <ExamSubmissions examId={exam.id} onMarked={reload} />}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
