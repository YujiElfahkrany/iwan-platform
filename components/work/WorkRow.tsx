"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle, Clock, Loader2, Upload, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface WorkHandIn {
  status: "pending" | "approved" | "rejected";
  mark?: number | null;
  feedback?: string;
}

function StatusIcon({ status }: { status: WorkHandIn["status"] | undefined }) {
  if (status === "approved") return <CheckCircle className="h-4 w-4 text-green-600" />;
  if (status === "rejected") return <XCircle className="h-4 w-4 text-red-500" />;
  if (status === "pending") return <Clock className="h-4 w-4 text-amber-500" />;
  return <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/30" />;
}

/**
 * One piece of work a student hands in as a file (curriculum work or set
 * homework): its state, its mark, and the upload button while it is open.
 */
export function WorkRow({
  title,
  details,
  maxMarks,
  handIn,
  isUploading,
  closed = false,
  onUpload,
}: {
  title: string;
  /** The line under the title (session, class, due date…). */
  details: React.ReactNode;
  maxMarks: number;
  handIn: WorkHandIn | undefined;
  isUploading: boolean;
  /** The deadline has passed: nothing more can be handed in. */
  closed?: boolean;
  onUpload: (file: File) => void;
}) {
  const t = useTranslations("progress");
  const fileRef = useRef<HTMLInputElement>(null);
  const canUpload = !closed && (handIn?.status === "rejected" || !handIn);

  return (
    <div className="flex items-center gap-3 py-2.5 border-b last:border-0">
      <StatusIcon status={handIn?.status} />
      <div className="flex-1 min-w-0">
        <p dir="auto" className="text-sm font-medium truncate">{title}</p>
        <p className="text-xs text-muted-foreground">{details}</p>
        {handIn?.feedback && (
          <p className="text-xs text-muted-foreground italic mt-0.5">&ldquo;{handIn.feedback}&rdquo;</p>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {handIn?.status === "approved" && handIn.mark != null && (
          <span className="text-sm font-bold text-green-700">{handIn.mark}/{maxMarks}</span>
        )}
        {handIn?.status === "pending" && (
          <Badge variant="secondary" className="text-xs">{t("status_pending")}</Badge>
        )}
        {closed && !handIn && <Badge variant="outline" className="text-xs">{t("closed")}</Badge>}
        {canUpload && (
          <>
            <Button size="sm" variant="outline" disabled={isUploading} onClick={() => fileRef.current?.click()}>
              {isUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 me-1" />}
              {handIn?.status === "rejected" ? t("resubmit_btn") : t("upload_btn")}
            </Button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUpload(file);
                if (fileRef.current) fileRef.current.value = "";
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** Sends a hand-in; resolves on success, throws with the server's message otherwise. */
export async function uploadHandIn(fields: Record<string, string>, file: File): Promise<void> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append("file", file);
  const res = await fetch("/api/assignments", { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
}
