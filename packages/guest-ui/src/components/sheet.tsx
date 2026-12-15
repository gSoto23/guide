import type { ReactNode } from "react";
import type { Translate } from "../i18n.js";

/** A bottom sheet the page script opens (`a[data-sheet]`, `[data-report]`); closed without it. */
export function Sheet({
  id,
  title,
  t,
  children,
}: {
  id: string;
  title: string;
  t: Translate;
  children: ReactNode;
}) {
  return (
    <dialog className="sheet" id={id} aria-labelledby={`${id}-title`}>
      <div className="sheet-grabber" />
      <div className="sheet-head">
        <span />
        <h2 className="sheet-title" id={`${id}-title`}>
          {title}
        </h2>
        <button type="button" className="sheet-close" aria-label={t("benefits.close")} data-close>
          ✕
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
