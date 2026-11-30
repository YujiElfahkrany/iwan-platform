"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_OPTIONS, MAX_QUESTIONS, MAX_QUESTION_MARKS, MIN_OPTIONS, type QuestionType } from "@/lib/exams";

/** A question while the teacher is still typing it. */
interface DraftQuestion {
  key: number;
  type: QuestionType;
  text: string;
  marks: number;
  options: string[];
  correctOption: number;
  correctAnswer: boolean;
}

const FIELD = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

function emptyQuestion(key: number, type: QuestionType): DraftQuestion {
  return { key, type, text: "", marks: 1, options: ["", ""], correctOption: 0, correctAnswer: true };
}

/** The form a teacher fills in to set an exam for one of their classes. */
export function ExamBuilder({
  classes,
  onCreated,
  onCancel,
}: {
  classes: { _id: string; title: string }[];
  onCreated: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("exams");
  const tCommon = useTranslations("common");
  const [classId, setClassId] = useState(classes[0]?._id ?? "");
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>([emptyQuestion(0, "choice")]);
  const [nextKey, setNextKey] = useState(1);
  const [saving, setSaving] = useState(false);

  function addQuestion(type: QuestionType) {
    setQuestions((list) => [...list, emptyQuestion(nextKey, type)]);
    setNextKey((key) => key + 1);
  }

  function patch(key: number, change: Partial<DraftQuestion>) {
    setQuestions((list) => list.map((q) => (q.key === key ? { ...q, ...change } : q)));
  }

  function removeOption(question: DraftQuestion, index: number) {
    const options = question.options.filter((_, i) => i !== index);
    // Keep the tick on the same option; if that one went, fall back to the first.
    const correctOption =
      question.correctOption === index ? 0 : question.correctOption - (question.correctOption > index ? 1 : 0);
    patch(question.key, { options, correctOption });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId,
          title,
          // The field holds the teacher's own clock time; the server gets the instant.
          deadline: deadline ? new Date(deadline).toISOString() : "",
          questions: questions.map((q) =>
            q.type === "choice"
              ? { type: q.type, text: q.text, marks: q.marks, options: q.options, correctOption: q.correctOption }
              : q.type === "true_false"
                ? { type: q.type, text: q.text, marks: q.marks, correctAnswer: q.correctAnswer }
                : { type: q.type, text: q.text, marks: q.marks }
          ),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? t("create_failed"));
        return;
      }
      toast.success(t("created"));
      onCreated();
    } catch (err) {
      console.error(err);
      toast.error(t("create_failed"));
    } finally {
      setSaving(false);
    }
  }

  if (classes.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("no_classes")}</p>;
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="exam-class">{t("class")}</Label>
          <select id="exam-class" className={FIELD} value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.map((cls) => (
              <option key={cls._id} value={cls._id}>{cls.title}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="exam-title">{t("title_field")}</Label>
          <Input id="exam-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="exam-deadline">{t("deadline")}</Label>
          <Input
            id="exam-deadline"
            type="datetime-local"
            required
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>
      </div>

      {questions.map((question, index) => (
        <div key={question.key} className="rounded-lg border p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {index + 1}. {t(`type_${question.type}`)}
            </p>
            {questions.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t("remove_question")}
                onClick={() => setQuestions((list) => list.filter((q) => q.key !== question.key))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
            <div className="space-y-1">
              <Label htmlFor={`q-text-${question.key}`}>{t("question_text")}</Label>
              <Textarea
                id={`q-text-${question.key}`}
                required
                rows={2}
                value={question.text}
                onChange={(e) => patch(question.key, { text: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`q-marks-${question.key}`}>{t("marks")}</Label>
              <Input
                id={`q-marks-${question.key}`}
                type="number"
                min={1}
                max={MAX_QUESTION_MARKS}
                step={1}
                required
                value={question.marks}
                onChange={(e) => patch(question.key, { marks: Number(e.target.value) })}
              />
            </div>
          </div>

          {question.type === "choice" && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{t("mark_right_option")}</p>
              {question.options.map((option, optionIndex) => (
                <div key={optionIndex} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`q-right-${question.key}`}
                    aria-label={t("right_answer")}
                    checked={question.correctOption === optionIndex}
                    onChange={() => patch(question.key, { correctOption: optionIndex })}
                  />
                  <Input
                    required
                    aria-label={t("option_n", { n: optionIndex + 1 })}
                    placeholder={t("option_n", { n: optionIndex + 1 })}
                    value={option}
                    onChange={(e) =>
                      patch(question.key, {
                        options: question.options.map((o, i) => (i === optionIndex ? e.target.value : o)),
                      })
                    }
                  />
                  {question.options.length > MIN_OPTIONS && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={t("remove_option")}
                      onClick={() => removeOption(question, optionIndex)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {question.options.length < MAX_OPTIONS && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => patch(question.key, { options: [...question.options, ""] })}
                >
                  <Plus className="h-4 w-4" /> {t("add_option")}
                </Button>
              )}
            </div>
          )}

          {question.type === "true_false" && (
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="text-xs text-muted-foreground">{t("right_answer")}:</span>
              {[true, false].map((value) => (
                <label key={String(value)} className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name={`q-right-${question.key}`}
                    checked={question.correctAnswer === value}
                    onChange={() => patch(question.key, { correctAnswer: value })}
                  />
                  {value ? t("true") : t("false")}
                </label>
              ))}
            </div>
          )}

          {question.type === "essay" && <p className="text-xs text-muted-foreground">{t("essay_hint")}</p>}
        </div>
      ))}

      {questions.length < MAX_QUESTIONS && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("add_question")}</span>
          {(["choice", "true_false", "essay"] as const).map((type) => (
            <Button key={type} type="button" variant="outline" size="sm" onClick={() => addQuestion(type)}>
              <Plus className="h-4 w-4" /> {t(`type_${type}`)}
            </Button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
        <Button type="button" variant="outline" onClick={onCancel}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("publish")}
        </Button>
      </div>
    </form>
  );
}
