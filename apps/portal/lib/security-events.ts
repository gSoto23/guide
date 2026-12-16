import type { SecurityEventView } from "@guidesk/contracts";

type Translate = {
  (key: string): string;
  has: (key: string) => boolean;
};

/** Events written by Guidesk: its staff in the admin portal (spec 027) and its scheduled jobs. */
const GUIDESK_EVENTS = new Set([
  "workspace.plan_changed",
  "workspace.ai_top_up_added",
  "workspace.ai_top_up_corrected",
  "billing.charge_changed",
  "property.purged",
  "workspace.purged",
]);

/** Events a guest causes from the guide, who has no account. */
const GUEST_EVENTS = new Set(["restricted_value.guest_revealed", "guide.verification_locked"]);

/**
 * An event's plain name (founder 2026-12-16), from `settings.log.events`, whose keys follow the
 * type's two parts. A type newer than this page reads «Otra actividad de seguridad», never its code.
 */
export function eventName(t: Translate, type: string): string {
  const key = `events.${type}`;
  return /^[a-z_]+\.[a-z_]+$/.test(type) && t.has(key) ? t(key) : t("otherEvent");
}

/** What to say about the outcome: nothing for a success, whose name already tells what happened. */
export function outcomeName(t: Translate, outcome: string): string | null {
  if (outcome === "success") return null;
  return t(outcome === "failure" ? "outcomes.failure" : "outcomes.denied");
}

/** Who did it. Staff are shown as Guidesk, whose names stay hidden. */
export function eventActor(t: Translate, event: SecurityEventView): string {
  if (event.actor) return event.actor.name || event.actor.email;
  if (GUIDESK_EVENTS.has(event.type)) return t("guidesk");
  return GUEST_EVENTS.has(event.type) ? t("guest") : t("unknownActor");
}
