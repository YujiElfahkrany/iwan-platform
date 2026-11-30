"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CODE_LENGTH } from "@/lib/emailVerification.shared";
import { emailToVerify } from "@/lib/pendingVerification";

/** Server answers that have their own wording; anything else is "wrong code". */
const KNOWN_ERRORS = ["wrong", "expired", "locked"] as const;

export default function VerifyEmailPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  // Read once on arrival; empty when the page was opened in a fresh tab.
  const [email, setEmail] = useState(emailToVerify);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setChecking(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      if (res.ok) {
        router.push("/auth/pending");
        return;
      }
      const data = await res.json().catch(() => null);
      const reason = KNOWN_ERRORS.find((known) => known === data?.error) ?? "wrong";
      toast.error(t(`verify_error_${reason}`));
    } catch (err) {
      console.error(err);
      toast.error(t("verify_error_network"));
    } finally {
      setChecking(false);
    }
  }

  async function resend() {
    setResending(true);
    try {
      const res = await fetch("/api/auth/verify-email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) throw new Error(`Resend failed: ${res.status}`);
      toast.success(t("verify_resent"));
    } catch (err) {
      console.error(err);
      toast.error(t("verify_error_network"));
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center pb-2">
          <div className="flex justify-center mb-2">
            <Image src="/logo.png" alt="Iwan Academy" width={72} height={72} unoptimized />
          </div>
          <div className="flex justify-center mb-2">
            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
              <MailCheck className="h-6 w-6 text-primary" />
            </div>
          </div>
          <CardTitle className="text-2xl">{t("verify_title")}</CardTitle>
          <CardDescription>{t("verify_message")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={verify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="verify-email">{t("email")}</Label>
              <Input
                id="verify-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="verify-code">{t("verify_code")}</Label>
              <Input
                id="verify-code"
                dir="ltr"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern={`[0-9]{${CODE_LENGTH}}`}
                maxLength={CODE_LENGTH}
                className="text-center text-lg tracking-[0.4em]"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <Button type="submit" className="w-full" disabled={checking}>
              {checking && <Loader2 className="h-4 w-4 animate-spin me-2" />}
              {t("verify_submit")}
            </Button>
          </form>
          <p className="text-center text-sm text-muted-foreground mt-4">
            {t("verify_no_code")}{" "}
            <button
              type="button"
              disabled={resending || !email}
              onClick={() => void resend()}
              className="text-primary hover:underline font-medium disabled:opacity-50"
            >
              {t("verify_resend")}
            </button>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
