"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { usePathname } from "@/i18n/navigation";
import { isClassroomPath, supportWhatsAppUrl } from "@/lib/support";
import {
  clampOffset,
  movedBeyondTolerance,
  parseStoredOffset,
  LONG_PRESS_MS,
  OFFSET_STORAGE_KEY,
  type Box,
  type Offset,
} from "@/lib/helpButtonDrag";

interface Press {
  pointerX: number;
  pointerY: number;
  startOffset: Offset;
  home: Box;
  timer: ReturnType<typeof setTimeout>;
}

const ZERO: Offset = { x: 0, y: 0 };

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

export function WhatsAppButton() {
  const t = useTranslations("common");
  const { data: session } = useSession();
  const pathname = usePathname();

  const linkRef = useRef<HTMLAnchorElement>(null);
  const press = useRef<Press | null>(null);
  // Set when a drag ends, so the click the browser fires on release does not open WhatsApp.
  const swallowClick = useRef(false);
  const [offset, setOffset] = useState<Offset>(ZERO);
  const [dragging, setDragging] = useState(false);

  /** The button's box at its usual corner, measured by taking the current offset back out. */
  const homeBox = useCallback((current: Offset): Box | null => {
    const rect = linkRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { left: rect.left - current.x, top: rect.top - current.y, width: rect.width, height: rect.height };
  }, []);

  const visible = Boolean(session?.user) && !isClassroomPath(pathname);

  // Restore the spot the user left it in, and keep it on screen when the window shrinks or rotates.
  useEffect(() => {
    if (!visible) return;
    const fit = (wanted: Offset) => {
      const home = homeBox(ZERO);
      if (home) setOffset(clampOffset(wanted, home, viewport()));
    };
    try {
      const saved = parseStoredOffset(window.localStorage.getItem(OFFSET_STORAGE_KEY));
      if (saved) fit(saved);
    } catch {
      // Storage blocked (private window): the button simply starts at its corner.
    }
    const onResize = () => setOffset((current) => {
      const home = homeBox(current);
      return home ? clampOffset(current, home, viewport()) : current;
    });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [visible, homeBox]);

  // Once a drag starts, the finger must move the button, not the page. Scrolling
  // can only be stopped from a native listener that is allowed to block it.
  useEffect(() => {
    const el = linkRef.current;
    if (!dragging || !el) return;
    const blockScroll = (e: TouchEvent) => e.preventDefault();
    el.addEventListener("touchmove", blockScroll, { passive: false });
    return () => el.removeEventListener("touchmove", blockScroll);
  }, [dragging]);

  // In the classroom it would sit on top of the hang-up button.
  if (!visible || !session?.user) return null;

  const endPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };

  const onPointerDown = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.button !== 0) return;
    const home = homeBox(offset);
    if (!home) return;
    endPress();
    swallowClick.current = false;
    const pointerId = e.pointerId;
    const target = e.currentTarget;
    press.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startOffset: offset,
      home,
      timer: setTimeout(() => {
        setDragging(true);
        target.setPointerCapture(pointerId);
      }, LONG_PRESS_MS),
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLAnchorElement>) => {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.pointerX;
    const dy = e.clientY - p.pointerY;
    if (!dragging) {
      // Moving before the hold completes is a scroll or a sloppy tap, not a drag.
      if (movedBeyondTolerance(dx, dy)) endPress();
      return;
    }
    setOffset(clampOffset({ x: p.startOffset.x + dx, y: p.startOffset.y + dy }, p.home, viewport()));
  };

  const onPointerUp = () => {
    endPress();
    if (!dragging) return;
    setDragging(false);
    swallowClick.current = true;
    try {
      window.localStorage.setItem(OFFSET_STORAGE_KEY, JSON.stringify(offset));
    } catch {
      // Storage blocked: the new spot lasts until the page is reloaded.
    }
  };

  const onPointerCancel = () => {
    endPress();
    setDragging(false);
  };

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    e.preventDefault();
  };

  const label = t("need_help");
  const waUrl = supportWhatsAppUrl(session.user.gender);

  return (
    <a
      ref={linkRef}
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      draggable={false}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClick={onClick}
      // A long press would otherwise open the phone's link menu instead of starting the drag.
      onContextMenu={(e) => e.preventDefault()}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)`, WebkitTouchCallout: "none" }}
      // Sits at the inline end, so it stays on the opposite side from the
      // dashboard sidebar in both reading directions. z-30 keeps it under every
      // overlay surface (mobile menu drawer, sheets, dialogs are z-40/z-50) —
      // otherwise it paints over the drawer's bottom links on narrow screens.
      // Holding it for a second lets the user drag it off whatever it covers.
      className={`fixed bottom-6 end-6 z-30 flex flex-col items-center gap-1.5 group select-none ${
        dragging ? "cursor-grabbing" : "transition-[scale] duration-200 hover:scale-105"
      }`}
    >
      {/* Label above */}
      <span className="text-xs font-semibold text-[#241e1a] bg-[#f5f1e8]/95 border border-[#7a2e3f]/40 px-3 py-1.5 rounded-full shadow-md whitespace-nowrap">
        {label}
      </span>

      {/* Logo circle */}
      <div
        className={`w-16 h-16 rounded-full bg-[#f5f1e8] border-2 shadow-lg flex items-center justify-center shrink-0 ${
          dragging ? "border-[#7a2e3f] scale-110 shadow-2xl" : "border-[#7a2e3f]/50"
        }`}
      >
        <Image
          src="/logo.png"
          alt="Iwan"
          width={48}
          height={48}
          className="rounded-full"
          draggable={false}
          unoptimized
        />
      </div>
    </a>
  );
}
