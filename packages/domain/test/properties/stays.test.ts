import { describe, expect, it } from "vitest";
import {
  dayCount,
  flagOverlaps,
  isUpcoming,
  markDuplicates,
  planFeedRefresh,
  stayPhase,
  todayIn,
  type FeedStay,
  type VisibleStay,
} from "../../src/properties/stays.js";

const today = "2027-01-10";

const existing = (overrides: Partial<FeedStay> & Pick<FeedStay, "externalUid">): FeedStay => ({
  id: `stay-${overrides.externalUid}`,
  checkInDate: "2027-01-20",
  checkoutDate: "2027-01-22",
  status: "active",
  mayBeBlock: false,
  ...overrides,
});

describe("applying a successful feed read (FR-022, FR-023)", () => {
  it("adds new upcoming entries, ignores blocks and past entries, and flags unlabeled ones", () => {
    const plan = planFeedRefresh({
      today,
      existing: [],
      entries: [
        { uid: "a", start: "2027-01-20", end: "2027-01-22", kind: "reservation" },
        { uid: "b", start: "2027-02-01", end: "2027-02-03", kind: "block" },
        { uid: "c", start: "2027-01-01", end: "2027-01-05", kind: "reservation" },
        { uid: "d", start: "2027-03-01", end: "2027-03-04", kind: "unlabeled" },
        { uid: "e", start: "2027-01-08", end: "2027-01-10", kind: "reservation" },
      ],
    });
    expect(plan.create).toEqual([
      {
        externalUid: "a",
        checkInDate: "2027-01-20",
        checkoutDate: "2027-01-22",
        mayBeBlock: false,
        bookingReference: null,
      },
      {
        externalUid: "d",
        checkInDate: "2027-03-01",
        checkoutDate: "2027-03-04",
        mayBeBlock: true,
        bookingReference: null,
      },
      // Checking out today is still upcoming.
      {
        externalUid: "e",
        checkInDate: "2027-01-08",
        checkoutDate: "2027-01-10",
        mayBeBlock: false,
        bookingReference: null,
      },
    ]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual([]);
  });

  it("marks entries missing from the read as cancelled, and updates changed dates", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "a" }), existing({ externalUid: "gone" })],
      entries: [{ uid: "a", start: "2027-01-21", end: "2027-01-23", kind: "reservation" }],
    });
    expect(plan.update).toEqual([
      {
        id: "stay-a",
        externalUid: "a",
        checkInDate: "2027-01-21",
        checkoutDate: "2027-01-23",
        mayBeBlock: false,
        bookingReference: null,
        status: "active",
      },
    ]);
    expect(plan.cancel).toEqual(["stay-gone"]);
  });

  it("keeps hidden stays hidden when they come back", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "d", status: "hidden", mayBeBlock: true })],
      entries: [{ uid: "d", start: "2027-01-20", end: "2027-01-22", kind: "unlabeled" }],
    });
    expect(plan.update).toEqual([]);
    expect(plan.relink).toEqual([]);
    expect(plan.cancel).toEqual([]);
    expect(plan.create).toEqual([]);
  });

  it("reactivates a cancelled stay that reappears, and does not cancel past stays again", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({ externalUid: "back", status: "cancelled" }),
        existing({ externalUid: "past", checkInDate: "2027-01-01", checkoutDate: "2027-01-03" }),
      ],
      entries: [{ uid: "back", start: "2027-01-20", end: "2027-01-22", kind: "reservation" }],
    });
    expect(plan.update).toEqual([
      {
        id: "stay-back",
        externalUid: "back",
        checkInDate: "2027-01-20",
        checkoutDate: "2027-01-22",
        mayBeBlock: false,
        bookingReference: null,
        status: "active",
      },
    ]);
    expect(plan.cancel).toEqual([]);
  });

  it("turns a stay that became a block into a cancelled stay", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "x" })],
      entries: [{ uid: "x", start: "2027-01-20", end: "2027-01-22", kind: "block" }],
    });
    expect(plan.cancel).toEqual(["stay-x"]);
  });
});

describe("a booking Airbnb sends under a new UID keeps its stay (founder 2026-12-27)", () => {
  // Synthetic reservation codes, shaped like Airbnb's (HM + 8).
  const CODE = "HMTEST0001";
  const OTHER = "HMTEST0002";
  const moved = {
    uid: "new",
    start: "2027-01-21",
    end: "2027-01-23",
    kind: "reservation" as const,
    reference: CODE,
  };

  it("matches the stay by its reservation code and gives it the new UID and dates", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "old", bookingReference: CODE })],
      entries: [moved],
    });
    expect(plan.update).toEqual([
      {
        id: "stay-old",
        externalUid: "new",
        checkInDate: "2027-01-21",
        checkoutDate: "2027-01-23",
        mayBeBlock: false,
        bookingReference: CODE,
        status: "active",
      },
    ]);
    expect(plan.create).toEqual([]);
    expect(plan.cancel).toEqual([]);
    expect(plan.relink).toEqual([]);
  });

  it("updates the UID even when nothing else changed", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({
          externalUid: "old",
          checkInDate: "2027-01-21",
          checkoutDate: "2027-01-23",
          bookingReference: CODE,
        }),
      ],
      entries: [moved],
    });
    expect(plan.update.map((change) => [change.id, change.externalUid])).toEqual([
      ["stay-old", "new"],
    ]);
  });

  it("matches by UID first, and never gives a stay matched by UID to another entry", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({ externalUid: "a", bookingReference: CODE }),
        existing({ externalUid: "b", bookingReference: OTHER }),
      ],
      // The entry with UID "a" now carries the other stay's code: it is still stay "a".
      entries: [
        { uid: "a", start: "2027-01-20", end: "2027-01-22", kind: "reservation", reference: OTHER },
      ],
    });
    expect(plan.update).toEqual([
      expect.objectContaining({ id: "stay-a", externalUid: "a", bookingReference: OTHER }),
    ]);
    expect(plan.cancel).toEqual(["stay-b"]);
    expect(plan.create).toEqual([]);
  });

  it("brings back a stay an earlier refresh cancelled", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "old", status: "cancelled", bookingReference: CODE })],
      entries: [moved],
    });
    expect(plan.update).toEqual([
      expect.objectContaining({ id: "stay-old", externalUid: "new", status: "active" }),
    ]);
    expect(plan.create).toEqual([]);
  });

  it("keeps a hidden stay hidden, with the new UID so it isn't created again", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({
          externalUid: "old",
          status: "hidden",
          mayBeBlock: true,
          bookingReference: CODE,
        }),
      ],
      entries: [moved],
    });
    expect(plan.relink).toEqual([{ id: "stay-old", externalUid: "new" }]);
    expect(plan.update).toEqual([]);
    expect(plan.create).toEqual([]);
    expect(plan.cancel).toEqual([]);
  });

  it("creates a stay when two stays of the feed have the code", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({ externalUid: "first", bookingReference: CODE }),
        existing({ externalUid: "second", status: "cancelled", bookingReference: CODE }),
      ],
      entries: [moved],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["new"]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual(["stay-first"]);
  });

  it("creates the stays when two new entries have the code", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "old", bookingReference: CODE })],
      entries: [moved, { ...moved, uid: "newer", start: "2027-02-01", end: "2027-02-03" }],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["new", "newer"]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual(["stay-old"]);
  });

  it("creates a stay when an entry matched by UID also has the code", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({ externalUid: "a", bookingReference: CODE }),
        existing({ externalUid: "old", bookingReference: CODE }),
      ],
      entries: [{ ...moved, uid: "a", start: "2027-01-20", end: "2027-01-22" }, moved],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["new"]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual(["stay-old"]);
  });

  it("leaves alone a stay whose UID is still in the read, even as a block", () => {
    const plan = planFeedRefresh({
      today,
      existing: [existing({ externalUid: "old", bookingReference: CODE })],
      entries: [{ uid: "old", start: "2027-01-20", end: "2027-01-22", kind: "block" }, moved],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["new"]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual(["stay-old"]);
  });

  it("never matches a stay whose checkout has passed", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({
          externalUid: "old",
          checkInDate: "2027-01-03",
          checkoutDate: "2027-01-05",
          bookingReference: CODE,
        }),
      ],
      entries: [moved],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["new"]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual([]);
  });

  it("matches entries without a code only by UID, as for Booking.com and Vrbo", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({ externalUid: "booking-old" }),
        existing({
          externalUid: "airbnb-old",
          checkInDate: "2027-02-01",
          checkoutDate: "2027-02-03",
          bookingReference: CODE,
        }),
      ],
      entries: [
        { uid: "booking-new", start: "2027-01-20", end: "2027-01-22", kind: "reservation" },
        {
          uid: "airbnb-new",
          start: "2027-02-01",
          end: "2027-02-03",
          kind: "reservation",
          reference: null,
        },
      ],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["booking-new", "airbnb-new"]);
    expect(plan.update).toEqual([]);
    expect(plan.cancel).toEqual(["stay-booking-old", "stay-airbnb-old"]);
  });

  it("never matches a stay with another code, or a stay without one", () => {
    const plan = planFeedRefresh({
      today,
      existing: [
        existing({ externalUid: "other", bookingReference: OTHER }),
        existing({ externalUid: "none" }),
      ],
      entries: [moved],
    });
    expect(plan.create.map((entry) => entry.externalUid)).toEqual(["new"]);
    expect(plan.cancel).toEqual(["stay-other", "stay-none"]);
  });
});

describe("deduplication across sources (edge cases)", () => {
  const stay = (overrides: Partial<VisibleStay> & Pick<VisibleStay, "id">): VisibleStay => ({
    source: "ical",
    calendarFeedId: "feed-1",
    checkInDate: "2027-01-20",
    checkoutDate: "2027-01-22",
    mayBeBlock: false,
    status: "active",
    duplicateOfId: null,
    ...overrides,
  });

  it("marks an unlabeled entry matching a labeled reservation from another feed", () => {
    const result = markDuplicates([
      stay({ id: "labeled", calendarFeedId: "feed-airbnb" }),
      stay({ id: "unlabeled", calendarFeedId: "feed-booking", mayBeBlock: true }),
    ]);
    expect(result).toEqual([{ id: "unlabeled", duplicateOfId: "labeled" }]);
  });

  it("never touches manual stays, and clears a duplicate mark that no longer applies", () => {
    const result = markDuplicates([
      stay({ id: "manual", source: "manual", calendarFeedId: null }),
      stay({ id: "feed", duplicateOfId: "old-stay" }),
    ]);
    expect(result).toEqual([{ id: "feed", duplicateOfId: null }]);
  });
});

describe("overlaps (FR-054)", () => {
  it("flags visible stays whose dates overlap; back-to-back stays do not overlap", () => {
    const stays = [
      { id: "a", checkInDate: "2027-01-10", checkoutDate: "2027-01-12" },
      { id: "b", checkInDate: "2027-01-11", checkoutDate: "2027-01-13" },
      { id: "c", checkInDate: "2027-01-13", checkoutDate: "2027-01-15" },
    ];
    expect(flagOverlaps(stays)).toEqual(new Set(["a", "b"]));
  });
});

describe("upcoming in the property's time zone (FR-005)", () => {
  it("computes today in the property's zone", () => {
    const now = new Date("2027-01-10T03:00:00Z");
    expect(todayIn("America/Costa_Rica", now)).toBe("2027-01-09");
    expect(todayIn("Europe/Madrid", now)).toBe("2027-01-10");
  });

  it("is an active stay whose checkout is today or later", () => {
    expect(isUpcoming({ status: "active", checkoutDate: "2027-01-10" }, "2027-01-10")).toBe(true);
    expect(isUpcoming({ status: "active", checkoutDate: "2027-01-09" }, "2027-01-10")).toBe(false);
    expect(isUpcoming({ status: "cancelled", checkoutDate: "2027-02-01" }, "2027-01-10")).toBe(
      false,
    );
  });
});

describe("feed references (feature 018 FR-017)", () => {
  it("keeps the entry's reservation code on new stays and updates it when it changes", async () => {
    const { planFeedRefresh } = await import("../../src/properties/stays.js");
    const created = planFeedRefresh({
      today: "2027-01-10",
      existing: [],
      entries: [
        {
          uid: "a",
          start: "2027-01-20",
          end: "2027-01-22",
          kind: "reservation",
          reference: "HMAAAA1111",
        },
        { uid: "b", start: "2027-02-01", end: "2027-02-03", kind: "reservation" },
      ],
    });
    expect(created.create.map((stay) => stay.bookingReference)).toEqual(["HMAAAA1111", null]);
    const updated = planFeedRefresh({
      today: "2027-01-10",
      existing: [
        {
          id: "s1",
          externalUid: "a",
          checkInDate: "2027-01-20",
          checkoutDate: "2027-01-22",
          status: "active",
          mayBeBlock: false,
          bookingReference: null,
        },
      ],
      entries: [
        {
          uid: "a",
          start: "2027-01-20",
          end: "2027-01-22",
          kind: "reservation",
          reference: "HMAAAA1111",
        },
      ],
    });
    expect(updated.update).toEqual([
      expect.objectContaining({ id: "s1", bookingReference: "HMAAAA1111" }),
    ]);
  });
});

describe("stayPhase (spec 044 FR-A01)", () => {
  const stay = { status: "active", checkInDate: "2027-01-12", checkoutDate: "2027-01-15" };

  it("names each day of a stay, counting days between the house's dates", () => {
    expect(stayPhase(stay, "2027-01-05")).toEqual({ kind: "arrives", days: 7 });
    expect(stayPhase(stay, "2027-01-11")).toEqual({ kind: "arrives", days: 1 });
    expect(stayPhase(stay, "2027-01-12")).toEqual({ kind: "arrivesToday" });
    expect(stayPhase(stay, "2027-01-13")).toEqual({ kind: "inHouse", days: 2 });
    expect(stayPhase(stay, "2027-01-14")).toEqual({ kind: "inHouse", days: 1 });
    expect(stayPhase(stay, "2027-01-15")).toEqual({ kind: "leavesToday" });
    expect(stayPhase(stay, "2027-01-16")).toEqual({ kind: "ended", on: "2027-01-15" });
    expect(stayPhase({ ...stay, status: "cancelled" }, "2027-01-13")).toEqual({
      kind: "cancelled",
    });
  });

  it("turns at the house's midnight, not the viewer's", () => {
    // 05:30 UTC on the 12th is still the 11th in Costa Rica (UTC−6) and already the 12th in Madrid.
    const now = new Date("2027-01-12T05:30:00Z");
    expect(stayPhase(stay, todayIn("America/Costa_Rica", now))).toEqual({
      kind: "arrives",
      days: 1,
    });
    expect(stayPhase(stay, todayIn("Europe/Madrid", now))).toEqual({ kind: "arrivesToday" });
    // 23:59 in Costa Rica on checkout day is still «Sale hoy»; a minute later it ended.
    expect(
      stayPhase(stay, todayIn("America/Costa_Rica", new Date("2027-01-16T05:59:00Z"))),
    ).toEqual({ kind: "leavesToday" });
    expect(
      stayPhase(stay, todayIn("America/Costa_Rica", new Date("2027-01-16T06:00:00Z"))),
    ).toEqual({ kind: "ended", on: "2027-01-15" });
  });

  it("counts nights across a month and a year", () => {
    expect(dayCount("2026-12-21", "2026-12-31")).toBe(10);
    expect(dayCount("2026-12-30", "2027-01-02")).toBe(3);
    expect(dayCount("2028-02-28", "2028-03-01")).toBe(2);
  });
});
