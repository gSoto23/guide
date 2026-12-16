import type { ReactNode } from "react";

/**
 * Every filter of a list in one row above the list, or above a list-detail split (spec 035
 * FR-009): selects, search, a segmented control and «Incluir demo». Wraps only between controls.
 */
export function FilterBar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="filter-bar" role="group" aria-label={label}>
      {children}
    </div>
  );
}
