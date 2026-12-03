"use client";

import { useEffect, useState } from "react";

/** How long a button that asks "are you sure?" waits for the second press. */
const CONFIRM_WINDOW_MS = 4000;

/**
 * A button for something that cannot be taken back: the first press only asks
 * (the button grows to show the question), a second press within a few seconds
 * does it, and otherwise the button goes back to rest.
 */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  showLabel = false,
  className,
  children,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  /** Show the label next to the icon at rest too, not only as a tooltip. */
  showLabel?: boolean;
  className: string;
  children: React.ReactNode;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), CONFIRM_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [armed]);

  const text = armed ? confirmLabel : showLabel ? label : null;

  return (
    <button
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
      aria-label={armed ? confirmLabel : label}
      title={armed ? confirmLabel : label}
      className={`flex items-center justify-center gap-1.5 rounded-full text-white text-xs font-semibold transition-colors ${
        text ? "px-3" : ""
      } ${armed ? "!bg-red-600" : ""} ${className}`}
    >
      {children}
      {text && <span>{text}</span>}
    </button>
  );
}
