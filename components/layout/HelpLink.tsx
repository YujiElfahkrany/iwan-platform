"use client";

import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { MessageCircle } from "lucide-react";
import { supportWhatsAppUrl } from "@/lib/support";

/**
 * "Need help?" link to the support WhatsApp, for signed-in users only. It sits
 * in the page's own menus (top bar, dashboard sidebar) so it never covers content.
 */
export function HelpLink({ className, onClick }: { className?: string; onClick?: () => void }) {
  const t = useTranslations("common");
  const { data: session } = useSession();
  if (!session?.user) return null;

  return (
    <a
      href={supportWhatsAppUrl(session.user.gender)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className={className}
    >
      <MessageCircle className="h-4 w-4 shrink-0" />
      {t("need_help")}
    </a>
  );
}
