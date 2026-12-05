"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClipboardList, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExamBuilder } from "@/components/exam/ExamBuilder";
import { HomeworkForm } from "@/components/homework/HomeworkForm";
import { fetchJson } from "@/components/exam/fetchJson";
import { usePathname, useRouter } from "@/i18n/navigation";

/** The query parameter the video room adds when the teacher ends a class. */
export const WRAP_UP_PARAM = "wrapUp";

type Step = "choose" | "test" | "homework";

/**
 * Opens after the teacher ends a class for everyone: offers a test or
 * homework for that class, built with the same forms as the exams and
 * homework pages. Closing it, or finishing either form, drops the parameter
 * so a reload does not open it again.
 */
export function ClassWrapUpDialog() {
  const t = useTranslations("wrap_up");
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const classId = params.get(WRAP_UP_PARAM);
  const [cls, setCls] = useState<{ _id: string; title: string } | null>(null);
  const [step, setStep] = useState<Step>("choose");

  useEffect(() => {
    if (!classId) return;
    let cancelled = false;
    fetchJson<{ _id: string; title: string }[]>("/api/classes?mine=true")
      .then((classes) => {
        if (cancelled) return;
        const found = classes.find((c) => c._id === classId);
        // A class that is not this teacher's (an edited link) opens nothing.
        if (!found) console.error(`wrap-up: class ${classId} is not among the teacher's classes`);
        setCls(found ?? null);
        setStep("choose");
      })
      .catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, [classId]);

  function close() {
    setCls(null);
    router.replace(pathname);
  }

  const open = Boolean(classId && cls);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className={step === "choose" ? "sm:max-w-md" : "sm:max-w-3xl max-h-[90vh] overflow-y-auto"}>
        <DialogHeader>
          <DialogTitle className="break-words">{t("title", { title: cls?.title ?? "" })}</DialogTitle>
          {step === "choose" && <DialogDescription>{t("hint")}</DialogDescription>}
        </DialogHeader>
        {cls && step === "choose" && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" className="h-auto flex-col gap-2 whitespace-normal py-4" onClick={() => setStep("test")}>
              <ClipboardList className="h-5 w-5" />
              {t("test")}
            </Button>
            <Button variant="outline" className="h-auto flex-col gap-2 whitespace-normal py-4" onClick={() => setStep("homework")}>
              <FileText className="h-5 w-5" />
              {t("homework")}
            </Button>
            <Button variant="ghost" className="sm:col-span-2" onClick={close}>{t("skip")}</Button>
          </div>
        )}
        {cls && step === "test" && (
          <ExamBuilder classes={[cls]} onCreated={close} onCancel={() => setStep("choose")} />
        )}
        {cls && step === "homework" && (
          <HomeworkForm classes={[cls]} onCreated={close} onCancel={() => setStep("choose")} />
        )}
      </DialogContent>
    </Dialog>
  );
}
