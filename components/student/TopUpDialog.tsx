"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wallet, Upload, X, Clock, CheckCircle, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { resizeImageToBase64 } from "@/lib/image";
import { CardPaymentConverter } from "./CardPaymentConverter";

// Long side of the uploaded receipt: enough to read every line of a transfer
// screenshot, and a few hundred KB as a JPEG.
const RECEIPT_MAX_SIDE_PX = 1600;
const RECEIPT_JPEG_QUALITY = 0.85;

interface TopUpRequest {
  id: string;
  amount: number;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

interface TopUpDialogProps {
  balance: number;
  /** Start open: the payment reminder email links here to pay at once. */
  initiallyOpen?: boolean;
}

export function TopUpDialog({ balance: initialBalance, initiallyOpen = false }: TopUpDialogProps) {
  const t = useTranslations("topup");
  const td = useTranslations("dashboard");
  const [open, setOpen] = useState(initiallyOpen);
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [requests, setRequests] = useState<TopUpRequest[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) fetchRequests();
  }, [open]);

  async function fetchRequests() {
    try {
      const res = await fetch("/api/topup");
      if (res.ok) setRequests(await res.json());
    } catch {}
  }

  // Phone photos of a receipt are often 3-8 MB, above what the server accepts.
  // Every picture is therefore shrunk in the browser first, so a large photo is
  // sent small instead of being turned away.
  async function handleFile(f: File | null) {
    if (!f) return;
    try {
      const dataUrl = await resizeImageToBase64(f, RECEIPT_MAX_SIDE_PX, RECEIPT_JPEG_QUALITY);
      const blob = await (await fetch(dataUrl)).blob();
      setFile(new File([blob], "receipt.jpg", { type: "image/jpeg" }));
      setPreview(dataUrl);
    } catch (err) {
      console.error("top-up: could not read the receipt picture", err);
      setFile(null);
      setPreview(null);
      toast.error(t("image_unreadable"));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || !file) return;
    setLoading(true);
    try {
      const form = new FormData();
      form.append("amount", amount);
      form.append("receipt", file);
      const res = await fetch("/api/topup", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success(t("success"));
      setAmount("");
      setFile(null);
      setPreview(null);
      await fetchRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  const statusIcon = (s: string) =>
    s === "approved" ? <CheckCircle className="h-3.5 w-3.5 text-[#7a2e3f]" /> :
    s === "rejected" ? <XCircle className="h-3.5 w-3.5 text-destructive" /> :
    <Clock className="h-3.5 w-3.5 text-[#7a2e3f]" />;

  const statusLabel = (s: string) =>
    s === "approved" ? t("approved") : s === "rejected" ? t("rejected") : t("pending");

  return (
    <>
      {/* Balance card content */}
      <p className="text-3xl font-bold text-[#7a2e3f]">
        {/* Left-to-right so a minus sign stays in front of the number in Arabic. */}
        <span dir="ltr" className={initialBalance < 0 ? "text-red-600" : undefined}>
          {initialBalance.toLocaleString()} LE
        </span>
      </p>
      <Button
        size="sm"
        className="w-full bg-gradient-to-b from-[#7a2e3f] to-[#5b1f2d] hover:from-[#7a2e3f] hover:to-[#5b1f2d] text-white gap-2 mt-3 border-0 shadow-sm shadow-[#7a2e3f]/30"
        onClick={() => setOpen(true)}
      >
        <Wallet className="h-3.5 w-3.5" />
        {td("top_up")}
      </Button>

      {/* Dialog overlay */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="bg-card text-foreground rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b">
              <h2 className="font-semibold text-lg text-[#241e1a] dark:text-foreground">{t("title")}</h2>
              <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <p className="text-sm text-[#574e45] dark:text-muted-foreground leading-relaxed">{t("instapay_note")}</p>

              {/* InstaPay number */}
              <div className="flex items-center justify-between bg-[#7a2e3f]/10 border border-[#7a2e3f]/30 rounded-lg px-4 py-3">
                <span className="text-xs text-[#5b1f2d] font-medium">InstaPay</span>
                <span className="text-xl font-bold tracking-widest text-[#5b1f2d] font-mono" dir="ltr">
                  {t("instapay_number")}
                </span>
              </div>

              <CardPaymentConverter walletAmount={amount} />

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>{t("amount")}</Label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    placeholder={t("amount_placeholder")}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{t("receipt")}</Label>
                  <p className="text-xs text-muted-foreground">{t("receipt_note")}</p>
                  {preview ? (
                    <div className="relative rounded-lg overflow-hidden border border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={preview} alt="receipt" className="w-full object-contain max-h-52" />
                      <button
                        type="button"
                        onClick={() => { setFile(null); setPreview(null); }}
                        className="absolute top-2 right-2 bg-black/50 text-white rounded-full p-1"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full border-2 border-dashed border-[#7a2e3f]/30 rounded-lg py-8 flex flex-col items-center gap-2 text-[#574e45] hover:border-[#7a2e3f] hover:text-[#5b1f2d] transition-colors"
                    >
                      <Upload className="h-6 w-6" />
                      <span className="text-sm">Click to upload</span>
                    </button>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full bg-gradient-to-b from-[#7a2e3f] to-[#5b1f2d] hover:from-[#7a2e3f] hover:to-[#5b1f2d] text-white border-0 shadow-sm shadow-[#7a2e3f]/30"
                  disabled={loading || !amount || !file}
                >
                  {loading ? t("submitting") : t("submit")}
                </Button>
              </form>

              {/* Request history */}
              <div className="border-t pt-4 space-y-2">
                <p className="text-sm font-medium text-[#241e1a] dark:text-foreground">{t("history")}</p>
                {requests.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("no_requests")}</p>
                ) : (
                  <div className="space-y-2">
                    {requests.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
                        <span className="font-medium text-[#241e1a] dark:text-foreground">{r.amount.toLocaleString()} LE</span>
                        <span className="text-muted-foreground text-xs">
                          {format(new Date(r.createdAt), "dd/MM/yyyy")}
                        </span>
                        <Badge
                          variant="secondary"
                          className={`gap-1 text-xs ${
                            r.status === "approved" ? "text-[#7a2e3f]" :
                            r.status === "rejected" ? "text-destructive" : "text-[#5b1f2d]"
                          }`}
                        >
                          {statusIcon(r.status)}
                          {statusLabel(r.status)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
