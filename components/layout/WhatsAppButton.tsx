"use client";

import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { usePathname } from "@/i18n/navigation";
import { isClassroomPath, supportWhatsAppUrl } from "@/lib/support";

export function WhatsAppButton() {
  const t = useTranslations("common");
  const { data: session } = useSession();

  const pathname = usePathname();

  // In the classroom it would sit on top of the hang-up button.
  if (!session?.user || isClassroomPath(pathname)) return null;

  const label = t("need_help");
  const waUrl = supportWhatsAppUrl(session.user.gender);

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      // Sits at the inline end, so it stays on the opposite side from the
      // dashboard sidebar in both reading directions. z-30 keeps it under every
      // overlay surface (mobile menu drawer, sheets, dialogs are z-40/z-50) —
      // otherwise it paints over the drawer's bottom links on narrow screens.
      className="fixed bottom-6 end-6 z-30 flex flex-col items-center gap-1.5 group hover:scale-105 transition-all duration-200"
    >
      {/* Label above */}
      <span className="text-xs font-semibold text-[#241e1a] bg-[#f5f1e8]/95 border border-[#7a2e3f]/40 px-3 py-1.5 rounded-full shadow-md whitespace-nowrap">
        {label}
      </span>

      {/* Logo circle */}
      <div className="w-16 h-16 rounded-full bg-[#f5f1e8] border-2 border-[#7a2e3f]/50 shadow-lg flex items-center justify-center shrink-0">
        <Image
          src="/logo.png"
          alt="Iwan"
          width={48}
          height={48}
          className="rounded-full"
          unoptimized
        />
      </div>
    </a>
  );
}
