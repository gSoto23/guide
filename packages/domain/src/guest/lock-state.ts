import { codeEndsAt, codeLastDay } from "../benefits/validity.js";
import { stayWindow, type StayWindow, type WindowProperty, type WindowStay } from "./window.js";

/**
 * Whether a guest device may see locked values now (feature 004 FR-029, FR-030, research R6).
 * The API always passes its own clock, never the phone's.
 */
export type LockStateName = "public" | "before" | "inside" | "ended";

export interface LockContext {
  link: { status: "active" | "revoked" | "replaced" };
  stay: WindowStay & { status: "active" | "cancelled" | "hidden" };
  property: WindowProperty;
}

export interface LockState {
  state: LockStateName;
  window?: StayWindow;
}

/** Active link, active stay, and the window not closed yet (FR-021). */
export function stayLinkWorking(context: LockContext, now: Date): boolean {
  if (context.link.status !== "active" || context.stay.status !== "active") return false;
  return now.getTime() < stayWindow(context.stay, context.property).closesAt.getTime();
}

/**
 * Why a stay link stopped working (spec 040 FR-H05): `stay` once its window closed, `link` when the
 * host turned the link off or the stay was cancelled before that. The guest's notice says which.
 */
export function endedBy(context: LockContext, now: Date): "stay" | "link" {
  const closesAt = stayWindow(context.stay, context.property).closesAt.getTime();
  return now.getTime() >= closesAt ? "stay" : "link";
}

export function lockState(context: LockContext | null, now: Date): LockState {
  if (!context) return { state: "public" };
  const window = stayWindow(context.stay, context.property);
  if (!stayLinkWorking(context, now)) return { state: "ended", window };
  if (now.getTime() < window.opensAt.getTime()) return { state: "before", window };
  return { state: "inside", window };
}

/**
 * The second window of a stay-link device (founder 2026-12-27, ADR-0017): Benefits only (the
 * discounts, the code and its QR, points, purchases, missing-purchase reports and bookings at
 * businesses), from the session's start to the end of the day 30 days after checkout in the
 * property's time zone, with an active link and an active stay. Everything else follows
 * `lockState`, which closes 2 hours after checkout. Returns the last day Benefits works, or null.
 */
export function benefitsUntil(context: LockContext, now: Date): string | null {
  if (context.link.status !== "active" || context.stay.status !== "active") return null;
  const { checkoutDate } = context.stay;
  if (now.getTime() >= codeEndsAt(checkoutDate, context.property.timeZone).getTime()) return null;
  return codeLastDay(checkoutDate);
}
