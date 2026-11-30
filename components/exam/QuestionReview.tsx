"use client";

import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import type { ExamAnswer, ExamQuestion } from "@/lib/exams";

/**
 * One question with the answer given to it, read-only. The right answer is
 * marked whenever the question carries it: always for the teacher, for a
 * student only once the server sends it (after the deadline).
 */
export function QuestionReview({
  number,
  question,
  answer,
  children,
}: {
  number: number;
  question: ExamQuestion;
  answer: ExamAnswer | undefined;
  /** Extra controls under the answer, e.g. the teacher's mark field. */
  children?: React.ReactNode;
}) {
  const t = useTranslations("exams");
  const unanswered =
    answer === undefined || (answer.option === undefined && answer.value === undefined && !answer.text);

  const choices: { label: string; picked: boolean; right: boolean | null }[] =
    question.type === "choice"
      ? (question.options ?? []).map((label, index) => ({
          label,
          picked: answer?.option === index,
          right: question.correctOption === undefined ? null : question.correctOption === index,
        }))
      : question.type === "true_false"
        ? [true, false].map((value) => ({
            label: value ? t("true") : t("false"),
            picked: answer?.value === value,
            right: question.correctAnswer === undefined ? null : question.correctAnswer === value,
          }))
        : [];

  return (
    <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <p dir="auto" className="min-w-0 break-words text-sm font-medium">
          {number}. {question.text}
        </p>
        <span dir="ltr" className="shrink-0 text-xs text-muted-foreground">
          {answer?.marks ?? "–"} / {question.marks}
        </span>
      </div>

      {choices.length > 0 && (
        <ul className="space-y-1">
          {choices.map((choice, index) => (
            <li
              key={index}
              className={`flex items-center gap-2 rounded-md border px-2 py-1 text-sm ${
                choice.picked ? "border-primary bg-primary/5 font-medium" : "border-transparent"
              }`}
            >
              {choice.right === true ? (
                <Check className="h-4 w-4 shrink-0 text-green-600" aria-label={t("right_answer")} />
              ) : choice.picked && choice.right === false ? (
                <X className="h-4 w-4 shrink-0 text-red-600" aria-label={t("wrong_answer")} />
              ) : (
                <span className="h-4 w-4 shrink-0" />
              )}
              <span dir="auto" className="min-w-0 break-words">{choice.label}</span>
            </li>
          ))}
        </ul>
      )}

      {question.type === "essay" && answer?.text && (
        <p dir="auto" className="whitespace-pre-wrap break-words rounded-md bg-background p-2 text-sm">
          {answer.text}
        </p>
      )}

      {unanswered && <p className="text-xs text-muted-foreground">{t("not_answered")}</p>}
      {children}
    </div>
  );
}
