import type { FeedEntryKind } from "./feeds.js";

/**
 * Stay rules (feature 002 FR-022, FR-023, FR-052 to FR-054, data model §3): applying a feed read,
 * deduplication across sources, overlaps, and "upcoming" in the property's time zone. Dates are
 * calendar dates (`YYYY-MM-DD`) in the property's zone.
 */
export interface FeedEntry {
  uid: string;
  start: string;
  end: string;
  kind: FeedEntryKind;
  /** Feature 018: the Airbnb reservation code, when the entry has one. */
  reference?: string | null;
}

/** A stay that came from this feed before. */
export interface FeedStay {
  id: string;
  externalUid: string;
  checkInDate: string;
  checkoutDate: string;
  status: "active" | "cancelled" | "hidden";
  mayBeBlock: boolean;
  bookingReference?: string | null;
}

export interface FeedRefreshPlan {
  create: {
    externalUid: string;
    checkInDate: string;
    checkoutDate: string;
    mayBeBlock: boolean;
    bookingReference: string | null;
  }[];
  /**
   * Stays brought in line with their entry. `externalUid` is the entry's UID: the stay's own when
   * the UID matched, a new one when the reservation code matched (`matchByReservationCode`).
   */
  update: {
    id: string;
    externalUid: string;
    checkInDate: string;
    checkoutDate: string;
    mayBeBlock: boolean;
    bookingReference: string | null;
    status: "active";
  }[];
  /** Hidden stays whose entry now has another UID: they take it and stay hidden (FR-022). */
  relink: { id: string; externalUid: string }[];
  /** IDs of stays that disappeared from the feed (FR-023). */
  cancel: string[];
}

/**
 * What a successful read changes in this feed's stays. An entry matches its stay by UID, or by the
 * reservation code when Airbnb sends the booking under a new UID (`matchByReservationCode`). Past
 * entries are ignored; blocks never become stays; stays missing from the read are cancelled;
 * hidden stays stay hidden (FR-022). Manual stays are never part of `existing`, so a refresh
 * cannot touch them (FR-053).
 */
export function planFeedRefresh(input: {
  today: string;
  existing: FeedStay[];
  entries: FeedEntry[];
}): FeedRefreshPlan {
  const plan: FeedRefreshPlan = { create: [], update: [], relink: [], cancel: [] };
  const byUid = new Map(input.existing.map((stay) => [stay.externalUid, stay]));
  const entries = input.entries.filter(
    (entry) => entry.kind !== "block" && entry.end >= input.today && entry.end > entry.start,
  );
  const byCode = matchByReservationCode({ ...input, candidates: entries, byUid });
  const kept = new Set<string>();
  for (const entry of entries) {
    const mayBeBlock = entry.kind === "unlabeled";
    const bookingReference = entry.reference ?? null;
    const current = byUid.get(entry.uid) ?? byCode.get(entry);
    if (!current) {
      plan.create.push({
        externalUid: entry.uid,
        checkInDate: entry.start,
        checkoutDate: entry.end,
        mayBeBlock,
        bookingReference,
      });
      continue;
    }
    kept.add(current.id);
    const newUid = current.externalUid !== entry.uid;
    if (current.status === "hidden") {
      if (newUid) plan.relink.push({ id: current.id, externalUid: entry.uid });
      continue;
    }
    const changed =
      newUid ||
      current.status === "cancelled" ||
      current.checkInDate !== entry.start ||
      current.checkoutDate !== entry.end ||
      current.mayBeBlock !== mayBeBlock ||
      (current.bookingReference ?? null) !== bookingReference;
    if (changed) {
      plan.update.push({
        id: current.id,
        externalUid: entry.uid,
        checkInDate: entry.start,
        checkoutDate: entry.end,
        mayBeBlock,
        bookingReference,
        status: "active",
      });
    }
  }
  for (const stay of input.existing) {
    if (kept.has(stay.id) || stay.status === "cancelled") continue;
    // Past stays are no longer in the feed; leave them as they were.
    if (stay.checkoutDate < input.today) continue;
    plan.cancel.push(stay.id);
  }
  return plan;
}

/**
 * Entries whose UID no stay of this feed has, matched to a stay by the Airbnb reservation code
 * (founder 2026-12-27), so a booking Airbnb sends under a new UID keeps its stay, and with it the
 * guest's link, chat, extras and Benefits code. A match needs exactly one entry of the read with
 * that code, and exactly one stay of the feed with it whose own UID is not in the read and whose
 * checkout has not passed, whatever its status; anything else creates a stay as before, never a
 * guess. Entries without a code (Booking.com, Vrbo) match only by UID.
 */
function matchByReservationCode(input: {
  today: string;
  existing: FeedStay[];
  /** Every entry of the read, blocks and past ones too. */
  entries: FeedEntry[];
  /** The entries that can be stays. */
  candidates: FeedEntry[];
  byUid: Map<string, FeedStay>;
}): Map<FeedEntry, FeedStay> {
  const inRead = new Set(input.entries.map((entry) => entry.uid));
  const entriesByCode = groupBy(input.candidates, (entry) => entry.reference);
  const staysByCode = groupBy(
    input.existing.filter(
      (stay) => !inRead.has(stay.externalUid) && stay.checkoutDate >= input.today,
    ),
    (stay) => stay.bookingReference,
  );
  const matches = new Map<FeedEntry, FeedStay>();
  for (const [code, withCode] of entriesByCode) {
    const stays = staysByCode.get(code) ?? [];
    const [entry] = withCode;
    if (withCode.length !== 1 || stays.length !== 1 || !entry || input.byUid.has(entry.uid))
      continue;
    matches.set(entry, stays[0]!);
  }
  return matches;
}

/** Items by a key; items without one are left out. */
function groupBy<T>(items: T[], keyOf: (item: T) => string | null | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key) groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

export interface VisibleStay {
  id: string;
  source: "ical" | "manual";
  calendarFeedId: string | null;
  checkInDate: string;
  checkoutDate: string;
  mayBeBlock: boolean;
  status: "active" | "cancelled" | "hidden";
  duplicateOfId: string | null;
}

/**
 * Duplicate marks for a property's active stays (edge cases): an unlabeled feed entry matching a
 * labeled reservation from another feed is a duplicate of it. Returns only the marks that change.
 * Manual stays are never marked.
 */
export function markDuplicates(
  stays: VisibleStay[],
): { id: string; duplicateOfId: string | null }[] {
  const active = stays.filter((stay) => stay.status === "active");
  const key = (stay: VisibleStay) => `${stay.checkInDate}|${stay.checkoutDate}`;
  const labeledByDates = new Map<string, VisibleStay[]>();
  for (const stay of active) {
    if (stay.source === "ical" && !stay.mayBeBlock) {
      labeledByDates.set(key(stay), [...(labeledByDates.get(key(stay)) ?? []), stay]);
    }
  }
  const changes: { id: string; duplicateOfId: string | null }[] = [];
  for (const stay of stays) {
    if (stay.source !== "ical") continue;
    let duplicateOfId: string | null = null;
    if (stay.status === "active" && stay.mayBeBlock) {
      const labeled = labeledByDates
        .get(key(stay))
        ?.find((other) => other.calendarFeedId !== stay.calendarFeedId);
      duplicateOfId = labeled?.id ?? null;
    }
    if (duplicateOfId !== stay.duplicateOfId) changes.push({ id: stay.id, duplicateOfId });
  }
  return changes;
}

/** IDs of stays that overlap another; checking out the day the next guest checks in is fine. */
export function flagOverlaps(
  stays: { id: string; checkInDate: string; checkoutDate: string }[],
): Set<string> {
  const sorted = [...stays].sort((a, b) => (a.checkInDate < b.checkInDate ? -1 : 1));
  const overlapping = new Set<string>();
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i]!;
      const b = sorted[j]!;
      if (b.checkInDate >= a.checkoutDate) break;
      overlapping.add(a.id);
      overlapping.add(b.id);
    }
  }
  return overlapping;
}

/** Today's date in the property's time zone (FR-005). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Spec 044 FR-A01: where a stay stands today, for the stay page's pill. Days are counted between
 * dates in the property's zone (`today` from `todayIn`), so the pill turns at the house's midnight,
 * not the viewer's. `days`: until check-in for `arrives`, until checkout for `inHouse`.
 */
export type StayPhase =
  | { kind: "arrives"; days: number }
  | { kind: "arrivesToday" }
  | { kind: "inHouse"; days: number }
  | { kind: "leavesToday" }
  | { kind: "ended"; on: string }
  | { kind: "cancelled" };

export function stayPhase(
  stay: { status: string; checkInDate: string; checkoutDate: string },
  today: string,
): StayPhase {
  if (stay.status === "cancelled") return { kind: "cancelled" };
  if (today < stay.checkInDate) return { kind: "arrives", days: dayCount(today, stay.checkInDate) };
  if (today === stay.checkInDate) return { kind: "arrivesToday" };
  if (today < stay.checkoutDate) {
    return { kind: "inHouse", days: dayCount(today, stay.checkoutDate) };
  }
  if (today === stay.checkoutDate) return { kind: "leavesToday" };
  return { kind: "ended", on: stay.checkoutDate };
}

/** Whole days from one YYYY-MM-DD date to a later one (also the number of nights of a stay). */
export function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "Upcoming" in the spec: active, with checkout today or later in the property's zone. */
export function isUpcoming(stay: { status: string; checkoutDate: string }, today: string): boolean {
  return stay.status === "active" && stay.checkoutDate >= today;
}
