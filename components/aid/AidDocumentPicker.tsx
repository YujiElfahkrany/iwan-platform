"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AID_CONTENT_TYPES, MAX_AID_DOC_BYTES, MAX_DOCS_PER_KIND, type AidDocKind, type AidDocument } from "@/lib/financialAid";

/** Uploads one file straight to storage through a signed link; the document
 *  to attach, or an error message to show. */
async function uploadAidDocument(kind: AidDocKind, file: File): Promise<AidDocument> {
  const facts = { kind, name: file.name, contentType: file.type, size: file.size };
  const res = await fetch("/api/financial-aid/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(facts),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `upload link failed: ${res.status}`);
  const put = await fetch(data.url, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!put.ok) throw new Error(`upload failed: ${put.status}`);
  return { ...facts, key: data.key };
}

/** One kind of document (study certificates or income proof): pick, upload, remove. */
export function AidDocumentPicker({
  kind,
  label,
  hint,
  documents,
  onChange,
}: {
  kind: AidDocKind;
  label: string;
  hint: string;
  documents: AidDocument[];
  onChange: (next: AidDocument[]) => void;
}) {
  const t = useTranslations("financial_aid");
  const [uploading, setUploading] = useState(false);
  const full = documents.length >= MAX_DOCS_PER_KIND;

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!(file.type in AID_CONTENT_TYPES)) return void toast.error(t("wrong_type"));
    if (file.size > MAX_AID_DOC_BYTES) return void toast.error(t("too_large", { mb: MAX_AID_DOC_BYTES / (1024 * 1024) }));
    setUploading(true);
    try {
      onChange([...documents, await uploadAidDocument(kind, file)]);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : t("upload_failed"));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {documents.length > 0 && (
        <ul className="space-y-1">
          {documents.map((doc) => (
            <li key={doc.key} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
              <FileText className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{doc.name}</span>
              <Button type="button" size="sm" variant="ghost" aria-label={t("remove_file")} onClick={() => onChange(documents.filter((d) => d.key !== doc.key))}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm hover:bg-muted">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {t("add_file")}
          <input type="file" className="sr-only" accept={Object.keys(AID_CONTENT_TYPES).join(",")} disabled={uploading} onChange={(e) => void pick(e)} />
        </label>
      )}
    </div>
  );
}
