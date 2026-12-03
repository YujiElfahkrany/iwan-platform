"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * The teacher's review of one session's notes: edit them in their own
 * language, then approve, which translates them and emails the students.
 * Students do not see the notes until then.
 */
export function NoteReview({
  noteId,
  draft,
  onApproved,
}: {
  noteId: string;
  /** The notes as written for the session, in the teacher's language. */
  draft: string;
  /** Called with the approved text once the server accepted it. */
  onApproved: (text: string) => void;
}) {
  const t = useTranslations("notes");
  const locale = useLocale();
  const [text, setText] = useState(draft);
  const [saving, setSaving] = useState(false);

  async function approve() {
    setSaving(true);
    try {
      const res = await fetch(`/api/session-notes/${noteId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error === "translation_failed" ? t("translation_failed") : t("approve_failed"));
        return;
      }
      if (data.emailed) toast.success(t("approved_toast"));
      else toast.warning(t("approved_no_email"));
      onApproved(text.trim());
    } catch (err) {
      console.error(err);
      toast.error(t("approve_failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      <p className="break-words text-xs leading-relaxed text-burgundy dark:text-gilt">{t("awaiting_review")}</p>
      <Textarea
        dir="auto"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(12, Math.max(4, text.split("\n").length + 1))}
        aria-label={t("edit_label")}
        className="text-sm"
      />
      <Button size="sm" onClick={() => void approve()} disabled={saving || text.trim() === ""}>
        {saving && <Loader2 className="h-3.5 w-3.5 me-1.5 animate-spin" />}
        {t("approve")}
      </Button>
    </div>
  );
}
