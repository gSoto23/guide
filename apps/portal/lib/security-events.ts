import type { SecurityEventView } from "@guidesk/contracts";
import { formatClockAt } from "./clock";

type Translate = {
  (key: string, values?: Record<string, string>): string;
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

/**
 * An entry's title: its plain name, with the reason of a Guidesk support entry and whether a support
 * access changed something (spec 046 FR-C22).
 */
export function eventTitle(t: Translate, event: SecurityEventView): string {
  if (event.type === "support.access_opened" && event.supportReason) {
    return t("supportOpenedReason", { reason: event.supportReason });
  }
  if (event.type === "support.access_ended" && event.metadata.changed === true) {
    return t("supportEndedChanged");
  }
  return eventName(t, event.type);
}

/** What to say about the outcome: nothing for a success, whose name already tells what happened. */
export function outcomeName(t: Translate, outcome: string): string | null {
  if (outcome === "success") return null;
  return t(outcome === "failure" ? "outcomes.failure" : "outcomes.denied");
}

export interface EventGroup {
  /** The most recent of the equal events. */
  event: SecurityEventView;
  count: number;
  /** The group reaches the end of what was read, so there may be more. */
  orMore: boolean;
}

/**
 * Equal events in a row (the same thing, by the same person, with the same outcome) as one, for the
 * short list in Seguridad. `hasMore`: the log goes on after these.
 */
export function groupEvents(events: SecurityEventView[], hasMore: boolean): EventGroup[] {
  const groups: EventGroup[] = [];
  for (const event of events) {
    const last = groups.at(-1);
    if (
      last &&
      last.event.type === event.type &&
      last.event.outcome === event.outcome &&
      last.event.actor?.email === event.actor?.email
    ) {
      last.count += 1;
    } else {
      groups.push({ event, count: 1, orMore: false });
    }
  }
  const last = groups.at(-1);
  if (last && hasMore) last.orMore = true;
  return groups;
}

/** When, for a short list: «Hoy, 8:16», «14 dic, 18:43», and the year only when it is another one. */
export function recentMoment(locale: string, iso: string, now = new Date()): string {
  const at = new Date(iso);
  const time = formatClockAt(locale, at);
  if (at.toDateString() === now.toDateString()) {
    const today = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "day");
    return `${today.charAt(0).toUpperCase()}${today.slice(1)}, ${time}`;
  }
  const day = at.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
  return `${day}, ${time}`;
}

/**
 * Who did it. Staff are shown as Guidesk, whose names stay hidden, and so is anything done during a
 * support access (spec 046 FR-C18).
 */
export function eventActor(t: Translate, event: SecurityEventView): string {
  if (event.actor) return event.actor.name || event.actor.email;
  if (GUIDESK_EVENTS.has(event.type) || typeof event.metadata.supportAccessId === "string") {
    return t("guidesk");
  }
  return GUEST_EVENTS.has(event.type) ? t("guest") : t("unknownActor");
}
