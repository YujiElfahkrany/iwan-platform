"use client";

import { useCallback, useState } from "react";
import { applyDraw, type AnnotationState, type DrawMessage } from "@/lib/annotations";

/** The pen drawings on every shared screen in the room. */
export function useAnnotations(uid: string) {
  const [strokes, setStrokes] = useState<AnnotationState>({});

  /** A drawing message from somebody else. */
  const ingest = useCallback((senderId: string, msg: DrawMessage) => {
    setStrokes((state) => applyDraw(state, senderId, msg));
  }, []);

  /** Our own drawing, shown at once without waiting for the network. */
  const apply = useCallback(
    (msg: DrawMessage) => {
      setStrokes((state) => applyDraw(state, uid, msg));
    },
    [uid],
  );

  return { strokes, ingest, apply };
}
