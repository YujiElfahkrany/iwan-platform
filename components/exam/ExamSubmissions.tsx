"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ExamAnswer, ExamQuestion } from "@/lib/exams";
import { QuestionReview } from "./QuestionReview";
import { fetchJson } from "./fetchJson";

interface Sheet {
  id: string;
  studentName: string;
  answers: ExamAnswer[];
  score: number;
  needsReview: boolean;
}

interface ExamDetail {
  total: number;
  questions: ExamQuestion[];
  submissions: Sheet[];
}

/** Every sheet handed in for one exam, with fields to mark the written answers. */
export function ExamSubmissions({ examId, onMarked }: { examId: string; onMarked: () => void }) {
  const t = useTranslations("exams");
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [failed, setFailed] = useState(false);
  // Marks being typed, per sheet and question, before they are saved.
  const [drafts, setDrafts] = useState<Record<string, Record<string, number>>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Bumped to read the sheets again after marks were saved.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchJson<ExamDetail>(`/api/exams/${examId}`)
      .then((data) => {
        if (cancelled) return;
        setExam(data);
        setFailed(false);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [examId, version]);

  async function saveMarks(sheet: Sheet) {
    setSavingId(sheet.id);
    try {
      const res = await fetch(`/api/exams/${examId}/submissions/${sheet.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marks: drafts[sheet.id] ?? {} }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? t("marks_failed"));
        return;
      }
      toast.success(t("marks_saved"));
      // The saved marks now come back with the sheet; the typed copy is done.
      setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([sheetId]) => sheetId !== sheet.id)));
      setVersion((v) => v + 1);
      onMarked();
    } catch (err) {
      console.error(err);
      toast.error(t("marks_failed"));
    } finally {
      setSavingId(null);
    }
  }

  if (failed) return <p className="text-sm text-destructive">{t("load_failed")}</p>;
  if (!exam) return <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" />;
  if (exam.submissions.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("no_submissions")}</p>;
  }

  return (
    <div className="space-y-4">
      {exam.submissions.map((sheet) => {
        const answerOf = new Map(sheet.answers.map((answer) => [answer.questionId, answer]));
        const hasEssay = exam.questions.some((q) => q.type === "essay" && answerOf.get(q.id)?.text);
        return (
          <div key={sheet.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{sheet.studentName}</p>
              <div className="flex items-center gap-2">
                {sheet.needsReview && <Badge variant="destructive">{t("to_mark")}</Badge>}
                <span dir="ltr" className="text-sm font-medium">{sheet.score} / {exam.total}</span>
              </div>
            </div>
            {exam.questions.map((question, index) => {
              const answer = answerOf.get(question.id);
              const fieldId = `mark-${sheet.id}-${question.id}`;
              return (
                <QuestionReview key={question.id} number={index + 1} question={question} answer={answer}>
                  {question.type === "essay" && answer?.text && (
                    <div className="flex items-center gap-2">
                      <Label htmlFor={fieldId} className="text-xs">{t("marks")}</Label>
                      <Input
                        id={fieldId}
                        type="number"
                        min={0}
                        max={question.marks}
                        step={1}
                        className="h-8 w-20"
                        value={drafts[sheet.id]?.[question.id] ?? answer.marks ?? ""}
                        onChange={(e) =>
                          setDrafts((all) => ({
                            ...all,
                            [sheet.id]: { ...all[sheet.id], [question.id]: Number(e.target.value) },
                          }))
                        }
                      />
                    </div>
                  )}
                </QuestionReview>
              );
            })}
            {hasEssay && (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={savingId === sheet.id || !drafts[sheet.id]}
                  onClick={() => void saveMarks(sheet)}
                >
                  {savingId === sheet.id && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("save_marks")}
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
