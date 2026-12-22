import type { AuditPurchaseRow } from "@guidesk/contracts";
import { wholeTimes } from "@guidesk/domain/time-text";

/**
 * «Compras» (spec 033, screen A4; spec 039 drawing 05): the tabs, each with its own route (FR-008),
 * and what the lists share. Times show in Costa Rica, where the network's days are counted.
 * «Por revisar» comes first and opens the page; «Canjes» is «Todas» with `kind=redemptions`.
 */
export const AUDIT_TABS = ["invoices", "warnings", "missing", "all"] as const;
export type AuditTab = (typeof AUDIT_TABS)[number];

export function isAuditTab(value: string): value is AuditTab {
  return (AUDIT_TABS as readonly string[]).includes(value);
}

/** A tab's address with its query; empty values are left out. */
export function auditHref(
  locale: string,
  tab: AuditTab,
  query: Record<string, string | undefined> = {},
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) search.set(key, value);
  const text = search.toString();
  return `/${locale}/admin/purchases/${tab}${text ? `?${text}` : ""}`;
}

/** Listed first among the invoices: away, late, an odd time or a warned code (FR-017). */
export function isFlagged(row: AuditPurchaseRow): boolean {
  return row.location.kind === "away" || row.late || row.oddTime || row.codeWarned;
}

/** "14 dic, 12:40 p. m." (es), "Dec 14, 12:40 PM" (en), in Costa Rica. */
export function formatMoment(locale: string, iso: string): string {
  return wholeTimes(
    new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/Costa_Rica",
    }).format(new Date(iso)),
  ).replace(/\.(?= |,)/g, "");
}
