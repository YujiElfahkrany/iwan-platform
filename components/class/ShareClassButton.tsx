"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Share2 } from "lucide-react";
import { toast } from "sonner";
import { classSharePath } from "@/lib/classArt";

interface Props {
  classId: string;
  title: string;
  /** Extra classes for the icon button, so each card can size it its own way. */
  className?: string;
  /** A private class's invite code, added to the link so it opens for the person it is sent to. */
  inviteCode?: string | null;
}

/**
 * Shares the class's public page — the one carrying the link-preview tags that
 * WhatsApp and Telegram read.
 *
 * Phones open their own share sheet; on a desktop browser, which has no share
 * sheet, the link is copied instead and the icon confirms it for a moment.
 */
export function ShareClassButton({ classId, title, className = "", inviteCode = null }: Props) {
  const t = useTranslations("browse");
  const locale = useLocale();
  const [copied, setCopied] = useState(false);

  async function share(e: React.MouseEvent) {
    // The button sits inside cards that are themselves links.
    e.preventDefault();
    e.stopPropagation();

    const invite = inviteCode ? `?invite=${encodeURIComponent(inviteCode)}` : "";
    const url = `${window.location.origin}${classSharePath(locale, classId)}${invite}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        // The user closing the share sheet is not a failure worth reporting.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(t("link_copied"));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("share_failed"));
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label={t("share_class")}
      title={t("share_class")}
      className={`inline-flex items-center justify-center rounded-full p-1.5 text-[#574e45] hover:text-[#7a2e3f] hover:bg-[#7a2e3f]/10 transition-colors ${className}`}
    >
      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
    </button>
  );
}
