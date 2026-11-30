"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

interface Student {
  id: string;
  name: string;
}

interface Props {
  classId: string;
  classTitle: string;
  /** What the button that opens the list says, e.g. "3/8 students". */
  label: string;
  /**
   * Given by the class's own teacher: called after a student was removed, so
   * the card's numbers can be reloaded. Without it the list is read-only (the
   * admin's view), with no remove buttons.
   */
  onChanged?: () => void;
}

/**
 * Who is enrolled in a class. The class's teacher also gets a button to take a
 * student out. Removing asks once more first: it cancels the
 * student's place and returns their payment, and cannot be undone from here.
 */
export function ClassRosterDialog({ classId, classTitle, label, onChanged }: Props) {
  const t = useTranslations("teacher");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch(`/api/classes/${classId}/students`);
      if (!res.ok) throw new Error(`roster request returned ${res.status}`);
      setStudents(await res.json());
    } catch (err) {
      console.error(err);
      setFailed(true);
    }
  }, [classId]);

  // The list is read each time the dialog opens, so it is never a stale copy.
  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setStudents(null);
      void load();
    }
  }

  async function remove(student: Student) {
    setRemovingId(student.id);
    try {
      const res = await fetch(`/api/classes/${classId}/students?studentId=${student.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`remove request returned ${res.status}`);
      const { refund }: { refund: number } = await res.json();
      toast.success(
        refund > 0
          ? t("roster_removed_refund", { name: student.name, amount: refund })
          : t("roster_removed", { name: student.name })
      );
      onChanged?.();
    } catch (err) {
      console.error(err);
      toast.error(t("roster_remove_failed"));
    } finally {
      setRemovingId(null);
      setConfirmingId(null);
      // Reload either way: after a failure the list may be out of date too.
      void load();
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger className="inline-flex items-center gap-2 underline underline-offset-2 hover:text-foreground">
        <Users className="h-4 w-4 shrink-0" />
        {label}
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="break-words">{t("roster_title", { title: classTitle })}</DialogTitle>
        </DialogHeader>
        {failed ? (
          <p className="py-6 text-center text-sm text-destructive">{t("roster_load_failed")}</p>
        ) : students === null ? (
          <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : students.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("roster_empty")}</p>
        ) : (
          <ul className="divide-y">
            {students.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-0 break-words font-medium">{s.name}</span>
                {!onChanged ? null : confirmingId === s.id ? (
                  <span className="flex items-center gap-1">
                    <Button size="sm" variant="destructive" disabled={removingId !== null} onClick={() => void remove(s)}>
                      {removingId === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("roster_confirm")}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={removingId !== null} onClick={() => setConfirmingId(null)}>
                      {tCommon("cancel")}
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={removingId !== null}
                    onClick={() => setConfirmingId(s.id)}
                  >
                    <UserMinus className="h-3.5 w-3.5 me-1.5" />{t("roster_remove")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {onChanged && <p className="text-xs text-muted-foreground">{t("roster_note")}</p>}
      </DialogContent>
    </Dialog>
  );
}
