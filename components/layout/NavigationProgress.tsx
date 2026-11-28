"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** A navigation that has not arrived after this long is taken to have failed
 *  or been cancelled; the bar must not run forever. */
const GIVE_UP_MS = 15000;

/** The page a link leads to, or null when following it does not load a page of
 *  this site in this tab (another site, a new tab, a download, the same page). */
function destinationOf(link: HTMLAnchorElement, event: MouseEvent): string | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  if (link.target && link.target !== "_self") return null;
  if (link.hasAttribute("download")) return null;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  const destination = url.pathname + url.search;
  // Same page: at most the #part changes, and nothing loads.
  return destination === window.location.pathname + window.location.search ? null : destination;
}

/**
 * A thin moving bar across the top of the window from the moment a link is
 * pressed until its page is on screen, so a press never looks ignored while
 * the server is still preparing the page.
 */
export function NavigationProgress() {
  const here = `${usePathname()}?${useSearchParams().toString()}`;
  // The page we were on when a link was pressed. The bar shows for as long as
  // we are still on that page, so arriving anywhere hides it without an effect.
  const [leaving, setLeaving] = useState<string | null>(null);
  const hereRef = useRef(here);
  useEffect(() => {
    hereRef.current = here;
  }, [here]);

  useEffect(() => {
    let giveUp: ReturnType<typeof setTimeout> | null = null;
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || destinationOf(link, event) === null) return;
      setLeaving(hereRef.current);
      if (giveUp) clearTimeout(giveUp);
      giveUp = setTimeout(() => setLeaving(null), GIVE_UP_MS);
    }
    // Heard on the way down to the link, before the link's own handler: that
    // handler cancels the browser's page load to navigate inside the app, so
    // on the way back up every in-app link looks "cancelled".
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (giveUp) clearTimeout(giveUp);
    };
  }, []);

  const active = leaving !== null && leaving === here;
  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden transition-opacity duration-200 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    >
      <div className={`h-full w-1/3 bg-gilt ${active ? "nav-progress-run" : ""}`} />
    </div>
  );
}
