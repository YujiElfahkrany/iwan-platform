"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SetWorkFields } from "@/components/work/SetWorkFields";
import { MAX_HOMEWORK_MARKS, MAX_INSTRUCTIONS_LENGTH } from "@/lib/homework";

/** The form a teacher fills in to set homework for one of their classes. Given
 *  a single class (the end of a session), it sets the homework for that class. */
export function HomeworkForm({
  classes,
  onCreated,
  onCancel,
}: {
  classes: { _id: string; title: string }[];
  onCreated: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("homework");
  const tCommon = useTranslations("common");
  const [classId, setClassId] = useState(classes[0]?._id ?? "");
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState("");
  const [instructions, setInstructions] = useState("");
  const [maxMarks, setMaxMarks] = useState(10);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/homework", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId,
          title,
          instructions,
          maxMarks,
          // The field holds the teacher's own clock time; the server gets the instant.
          deadline: deadline ? new Date(deadline).toISOString() : "",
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
      <SetWorkFields
        idPrefix="homework"
        classes={classes}
        classId={classId}
        onClassId={setClassId}
        title={title}
        onTitle={setTitle}
        deadline={deadline}
        onDeadline={setDeadline}
        labels={{ class: t("class"), title: t("title_field"), deadline: t("deadline") }}
      />
      <div className="space-y-1">
        <Label htmlFor="homework-instructions">{t("instructions")}</Label>
        <Textarea
          id="homework-instructions"
          rows={4}
          maxLength={MAX_INSTRUCTIONS_LENGTH}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </div>
      <div className="space-y-1 max-w-40">
        <Label htmlFor="homework-marks">{t("max_marks")}</Label>
        <Input
          id="homework-marks"
          type="number"
          min={1}
          max={MAX_HOMEWORK_MARKS}
          required
          value={maxMarks}
          onChange={(e) => setMaxMarks(parseInt(e.target.value, 10) || 0)}
        />
      </div>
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
