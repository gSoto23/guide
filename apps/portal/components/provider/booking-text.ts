import type { BookingProposal, ProviderBookingRow } from "@guidesk/contracts";
import { ApiError } from "@/lib/api";
import { formatClock, formatLongDay, formatShortDay } from "@/lib/provider/format";

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** «13 dic · 7:00 p. m.», or the day alone when the business doesn't ask the time. */
export function bookingWhen(locale: string, date: string, time: string | null): string {
  const day = formatShortDay(locale, date);
  return time ? `${day} · ${formatClock(locale, time)}` : day;
}

/** The status pill's text, by meaning (C3): «Propuesta: 1:00 p. m.», «Sin confirmar»… */
export function bookingStatusText(
  t: Translate,
  locale: string,
  row: Pick<ProviderBookingRow, "status" | "past" | "date"> & { proposal: BookingProposal | null },
): string {
  if (row.past) return t("status.past");
  if (row.status === "proposed" && row.proposal) {
    const { date, time } = row.proposal;
    const when =
      date === row.date && time ? formatClock(locale, time) : bookingWhen(locale, date, time);
    return t("status.proposed", { time: when });
  }
  return t(`status.${row.status}`);
}

/** The pill's class: green for a yes, amber while waiting, neutral for the rest (C3). */
export function bookingStatusClass(row: Pick<ProviderBookingRow, "status" | "past">): string {
  if (row.past) return "badge badge-waiting";
  if (row.status === "confirmed" || row.status === "came") return "badge badge-success";
  if (row.status === "pending" || row.status === "proposed") return "badge badge-waiting";
  return "badge badge-neutral";
}

/** What the panel says when an answer is refused (contracts/bookings-api.md). */
export function bookingRefusal(t: Translate, locale: string, error: unknown): string {
  if (!(error instanceof ApiError)) return t("errors.generic");
  const { problem } = error;
  if (problem.status === 0) return t("errors.offline");
  if (problem.status === 429) return t("errors.rate_limited");
  if (problem.status === 404) return t("errors.not_found");
  if (problem.code === "validation_failed" && problem.fields?.time) {
    return t("errors.time_required");
  }
  if (problem.code === "date_outside_code" && typeof problem.lastDay === "string") {
    return t("errors.date_outside_code", { date: formatLongDay(locale, problem.lastDay) });
  }
  const known = [
    "already_answered",
    "too_late",
    "too_soon",
    "closed_then",
    "business_out",
  ] as const;
  const code = known.find((item) => item === problem.code);
  return code ? t(`errors.${code}`) : t("errors.generic");
}
