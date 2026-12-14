import { z } from "zod";

/**
 * Analytics (feature 010, H13 in spec 032c). Guest text appears only in Preguntas (spec 032a).
 */
export const analyticsQuerySchema = z
  .object({
    period: z.enum(["7", "30", "90"]),
    propertyId: z.uuid().optional(),
  })
  .strict();
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;

export type AnalyticsTopicKey =
  | "arrival"
  | "wifi"
  | "house_rules"
  | "appliances"
  | "amenities"
  | "parking"
  | "local_recommendations"
  | "emergency"
  | "checkout"
  | "other";

/**
 * Where requests went in the period. Requests made are counted apart (`made`), so «Por estado»
 * never counts a request twice (staging, 2026-12-14).
 */
export type AnalyticsRequestStatus =
  "confirmed" | "declined" | "cancelled" | "host_cancelled" | "expired";

/**
 * H13 Analítica (spec 032c, contracts/host-api.md). Counts and whole colones only; the client
 * computes the ratios, so totals and ratios always agree.
 */
export interface AnalyticsSummary {
  period: {
    days: 7 | 30 | 90;
    /** Time zones the days were counted in; `utcFallback` when a property has none. */
    timeZones: string[];
    utcFallback: boolean;
  };
  scope:
    | { kind: "property"; propertyId: string; propertyName: string; removed: boolean }
    | { kind: "workspace" };
  /** «Valor de la guía». */
  guideValue: {
    /** Active stays that checked in during the period. */
    stays: number;
    /** Of those, the stays whose guide was opened. */
    staysOpened: number;
    /** Stay-link opens in the period. */
    stayOpens: number;
    /** Guest questions in the period. */
    questions: number;
    /** Questions the chat answered (an answer or a pointer to a block). */
    answered: number;
    /** Questions the chat couldn't answer, by Preguntas' rule. */
    unanswered: number;
  };
  /** Guide opens (both links) per local day, every day of the period, zeros included. */
  opensByDay: { day: string; opens: number }[];
  /** «Red de comercios»: purchases Guidesk recorded in the period, in Costa Rica time. */
  network: {
    purchases: number;
    salesCrc: number;
    savedCrc: number;
    /** Only for members who may see earnings (owner, admin); absent otherwise. */
    earningsCrc?: number;
  };
  /** «Comercios donde más compran tus huéspedes»: at most five, most purchases first. */
  topBusinesses: { businessId: string; name: string; purchases: number }[];
  topics: { topic: AnalyticsTopicKey; count: number }[];
  requests: {
    made: number;
    byStatus: { status: AnalyticsRequestStatus; count: number }[];
    staysWithRequest: number;
  };
}
