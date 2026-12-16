"use client";

import { useEffect, useRef, type ReactNode } from "react";

export interface SectionNotice {
  kind: "info" | "success" | "error";
  text: ReactNode;
}

/**
 * The result of the last action in a section of «Ajustes», at its top. It comes into view when the
 * action was further down the page, and takes the focus when the control that acted is gone, such
 * as the menu of a person who was removed.
 */
export function SectionMessage({ message }: { message: SectionNotice | null }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!message) return;
    box.current?.scrollIntoView({ block: "nearest" });
    // After the rows below have settled: an editor that closes takes the focus back first.
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) box.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [message]);
  return (
    <div ref={box} className="section-message" role="status" tabIndex={-1}>
      {message ? <p className={`alert alert-${message.kind}`}>{message.text}</p> : null}
    </div>
  );
}
