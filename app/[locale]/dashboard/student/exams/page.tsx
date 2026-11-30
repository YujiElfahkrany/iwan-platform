"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";
import { LocalDate } from "@/components/LocalDate";
import { fetchJson } from "@/components/exam/fetchJson";

interface StudentExam {
  id: string;
  title: string;
  classTitle: string;
  deadline: string;
  total: number;
  questionCount: number;
  submission: { score: number; needsReview: boolean } | null;
}

export default function StudentExamsPage() {
  const t = useTranslations("exams");
  const locale = useLocale();
  const [exams, setExams] = useState<StudentExam[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Read once on arrival: "is it still open" needs the clock, which rendering
  // must not read on its own.
  const [loadedAt, setLoadedAt] = useState(0);

  useEffect(() => {
    fetchJson<{ exams: StudentExam[] }>("/api/exams")
      .then((data) => {
        setExams(data.exams);
        setLoadedAt(Date.now());
      })
      .catch((err) => {
        console.error(err);
        setFailed(true);
      });
  }, []);

  if (failed) return <p className="text-sm text-destructive">{t("load_failed")}</p>;
  if (exams === null) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />;

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-2xl font-bold">{t("page_title")}</h1>
      {exams.length === 0 && <p className="text-sm text-muted-foreground">{t("none_student")}</p>}
      {exams.map((exam) => {
        const open = new Date(exam.deadline).getTime() > loadedAt;
        const todo = !exam.submission && open;
        return (
          <Card key={exam.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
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
                {exam.submission ? (
                  <Badge variant="secondary">
                    {exam.submission.needsReview
                      ? t("waiting_for_marks")
                      : t("score", { score: exam.submission.score, total: exam.total })}
                  </Badge>
                ) : open ? (
                  <Badge variant="destructive">{t("to_do")}</Badge>
                ) : (
                  <Badge variant="outline">{t("missed")}</Badge>
                )}
                <ButtonLink href={`/dashboard/student/exams/${exam.id}`} size="sm" variant={todo ? "default" : "outline"}>
                  {todo ? t("start") : t("view")}
                </ButtonLink>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
