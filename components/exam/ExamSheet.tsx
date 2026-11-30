"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { LocalDate } from "@/components/LocalDate";
import { MAX_ESSAY_LENGTH, type ExamAnswer, type ExamQuestion } from "@/lib/exams";
import { QuestionReview } from "./QuestionReview";
import { fetchJson } from "./fetchJson";

interface ExamDetail {
  title: string;
  classTitle: string;
  deadline: string;
  open: boolean;
  total: number;
  questions: ExamQuestion[];
  submission: { answers: ExamAnswer[]; score: number; needsReview: boolean } | null;
}

/** What the student has filled in so far, by question. */
type Draft = Record<string, { option?: number; value?: boolean; text?: string }>;

/**
 * One exam as its student sees it: the questions to answer while it is open and
 * not yet handed in, otherwise their answers and marks.
 */
export function ExamSheet({ examId }: { examId: string }) {
  const t = useTranslations("exams");
  const locale = useLocale();
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [sending, setSending] = useState(false);
  // Handing in is final, so the button asks once more before it sends.
  const [confirming, setConfirming] = useState(false);

  // Bumped to read the exam again once it was handed in.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchJson<ExamDetail>(`/api/exams/${examId}`)
      .then((data) => {
        if (!cancelled) setExam(data);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [examId, version]);

  function answer(questionId: string, change: Draft[string]) {
    setDraft((all) => ({ ...all, [questionId]: { ...all[questionId], ...change } }));
  }

  async function handIn() {
    setSending(true);
    try {
      const res = await fetch(`/api/exams/${examId}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: Object.entries(draft).map(([questionId, given]) => ({ questionId, ...given })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? t("hand_in_failed"));
        return;
      }
      toast.success(t("handed_in"));
      setVersion((v) => v + 1);
    } catch (err) {
      console.error(err);
      toast.error(t("hand_in_failed"));
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  if (failed) return <p className="text-sm text-destructive">{t("load_failed")}</p>;
  if (!exam) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />;

  const answering = exam.open && !exam.submission;
  const answerOf = new Map(exam.submission?.answers.map((given) => [given.questionId, given]));

  return (
    <div className="space-y-5 max-w-3xl">
      <Link href="/dashboard/student/exams" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t("page_title")}
      </Link>
      <div>
        <h1 dir="auto" className="break-words text-2xl font-bold">{exam.title}</h1>
        <p className="break-words text-sm text-muted-foreground">{exam.classTitle}</p>
        <p className="text-sm text-muted-foreground">
          {t("due")}: <LocalDate iso={exam.deadline} locale={locale} />
        </p>
      </div>

      {exam.submission && (
        <p className="rounded-lg border bg-card p-3 text-sm font-medium">
          {exam.submission.needsReview
            ? t("result_waiting", { score: exam.submission.score, total: exam.total })
            : t("score", { score: exam.submission.score, total: exam.total })}
          {exam.open && <span className="block font-normal text-muted-foreground">{t("answers_after_deadline")}</span>}
        </p>
      )}
      {!exam.submission && !exam.open && (
        <p className="rounded-lg border bg-card p-3 text-sm text-destructive">{t("deadline_passed")}</p>
      )}

      {answering
        ? exam.questions.map((question, index) => (
            <fieldset key={question.id} className="rounded-lg border bg-card p-3 space-y-2">
              <legend className="sr-only">{t("question_n", { n: index + 1 })}</legend>
              <div className="flex items-start justify-between gap-3">
                <p dir="auto" className="min-w-0 break-words text-sm font-medium">
                  {index + 1}. {question.text}
                </p>
                <span className="shrink-0 text-xs text-muted-foreground">{t("marks_n", { n: question.marks })}</span>
              </div>
              {question.type === "choice" &&
                (question.options ?? []).map((option, optionIndex) => (
                  <label key={optionIndex} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={question.id}
                      checked={draft[question.id]?.option === optionIndex}
                      onChange={() => answer(question.id, { option: optionIndex })}
                    />
                    <span dir="auto" className="min-w-0 break-words">{option}</span>
                  </label>
                ))}
              {question.type === "true_false" &&
                [true, false].map((value) => (
                  <label key={String(value)} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={question.id}
                      checked={draft[question.id]?.value === value}
                      onChange={() => answer(question.id, { value })}
                    />
                    {value ? t("true") : t("false")}
                  </label>
                ))}
              {question.type === "essay" && (
                <Textarea
                  dir="auto"
                  rows={5}
                  maxLength={MAX_ESSAY_LENGTH}
                  aria-label={t("your_answer")}
                  placeholder={t("your_answer")}
                  value={draft[question.id]?.text ?? ""}
                  onChange={(e) => answer(question.id, { text: e.target.value })}
                />
              )}
            </fieldset>
          ))
        : exam.questions.map((question, index) => (
            <QuestionReview key={question.id} number={index + 1} question={question} answer={answerOf.get(question.id)} />
          ))}

      {answering && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {confirming && <span className="text-sm text-muted-foreground">{t("hand_in_confirm")}</span>}
          {confirming && (
            <Button variant="outline" onClick={() => setConfirming(false)}>{t("keep_writing")}</Button>
          )}
          <Button disabled={sending} onClick={() => (confirming ? void handIn() : setConfirming(true))}>
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("hand_in")}
          </Button>
        </div>
      )}
    </div>
  );
}
