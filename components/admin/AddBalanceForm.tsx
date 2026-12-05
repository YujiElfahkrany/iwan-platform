"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { parseBalanceAdjustment } from "@/lib/balanceAdjustment";

interface AddBalanceFormProps {
  userId: string;
  userName: string;
  currentBalance: number;
  onSuccess: (newBalance: number) => void;
}

export function AddBalanceForm({ userId, userName, currentBalance, onSuccess }: AddBalanceFormProps) {
  const t = useTranslations("admin");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = parseBalanceAdjustment(Number(amount));
    if (n === null) { toast.error(t("invalid_amount")); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, amount: n }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      toast.success(n > 0 ? t("added_toast", { n, name: userName }) : t("deducted_toast", { n: -n, name: userName }));
      onSuccess(data.balance);
      setAmount("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      {/* Left-to-right so a minus sign stays in front of the number in Arabic. */}
      <span dir="ltr" className={`text-sm font-medium tabular-nums min-w-[80px] ${currentBalance < 0 ? "text-red-600" : ""}`}>
        {currentBalance.toLocaleString()} LE
      </span>
      <Input
        type="number"
        step="any"
        placeholder={t("amount_placeholder")}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="w-24 h-8 text-sm"
      />
      <Button type="submit" size="sm" className="h-8" disabled={loading}>
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
        {t("add_btn")}
      </Button>
    </form>
  );
}
