import type { ReactNode } from "react";

/**
 * The form's «Guardar» row, kept in view at the bottom of the screen while the form is (spec 036a
 * FR-020, research R5). It is the form's last child, so it ends with the form.
 */
export function SaveBar({ children }: { children: ReactNode }) {
  return <div className="save-bar">{children}</div>;
}
