"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";

/**
 * The nudge towards the classes: a line of text and a bouncing arrow, floating
 * at the foot of the screen.
 *
 * It stays in sight only while the classes are still below the fold: it fades
 * away when they come into view, and does not return once they are behind the
 * reader. It is a button rather than an anchor so the page keeps its URL;
 * nothing here is worth a history entry. If there are no classes to point at,
 * it never shows at all.
 */
export function ScrollCue({ targetId }: { targetId: string }) {
  const t = useTranslations("featured");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;

    const observer = new IntersectionObserver(
      // A quarter of the carousel on screen counts as "they have seen it". Once
      // it has gone by overhead — its top above the viewport — the cue stays
      // away too, rather than coming back to point at something behind them.
      ([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.top > 0),
      { threshold: 0.25 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  return (
    <div
      className={`fixed inset-x-0 bottom-6 z-30 flex justify-center transition-opacity duration-500 ${
        visible ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <button
        type="button"
        onClick={() => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        aria-hidden={!visible}
        tabIndex={visible ? 0 : -1}
        className="group flex items-center gap-2.5 rounded-full border border-rule bg-paper/90 py-2 ps-5 pe-2 text-ink-soft shadow-lg backdrop-blur-sm transition-colors hover:text-burgundy"
      >
        <span className="font-heading text-sm">{t("browse_cue")}</span>
        <span className="rounded-full bg-burgundy p-1.5 text-paper animate-bounce motion-reduce:animate-none">
          <ChevronDown className="h-4 w-4" />
        </span>
      </button>
    </div>
  );
}
