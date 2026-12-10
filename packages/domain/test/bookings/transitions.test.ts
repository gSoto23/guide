import { describe, expect, it } from "vitest";
import {
  BOOKING_ACTORS,
  BOOKING_FINAL_STATUSES,
  BOOKING_STATUSES,
  type BookingActor,
  type BookingStatus,
} from "../../src/bookings/model.js";
import {
  BOOKING_R1,
  canMove,
  movableFrom,
  type BookingR1Option,
} from "../../src/bookings/transitions.js";

type Move = `${BookingStatus | "new"}>${BookingStatus}:${BookingActor}`;

// The data model's table, row by row.
const SETTLED: Move[] = [
  "new>pending:guest",
  "pending>confirmed:access",
  "pending>proposed:access",
  "pending>declined:access",
  "pending>unconfirmed:system",
  "proposed>unconfirmed:system",
  "pending>cancelled:system",
  "proposed>cancelled:system",
  "confirmed>cancelled:system",
  "confirmed>no_show:access",
  "confirmed>came:system",
  "no_show>came:system",
  "came>confirmed:system",
  "came>no_show:system",
];
const R1A: Move[] = [
  "proposed>confirmed:guest",
  "pending>cancelled:guest",
  "proposed>cancelled:guest",
  "confirmed>cancelled:guest",
];
const R1B: Move[] = ["proposed>confirmed:access", "proposed>cancelled:access"];

function allowed(r1: BookingR1Option | null): Move[] {
  const moves: Move[] = [];
  for (const from of [null, ...BOOKING_STATUSES]) {
    for (const to of BOOKING_STATUSES) {
      for (const actor of BOOKING_ACTORS) {
        if (canMove(from, to, actor, r1)) moves.push(`${from ?? "new"}>${to}:${actor}`);
      }
    }
  }
  return moves.sort();
}

describe("booking transitions (spec 030 data model, research D6)", () => {
  it("allows exactly the settled moves while R1 is open", () => {
    expect(BOOKING_R1).toBeNull();
    expect(allowed(null)).toEqual([...SETTLED].sort());
    expect(allowed(BOOKING_R1)).toEqual([...SETTLED].sort());
  });

  it("adds the guest's moves under R1 (a) and the business's under R1 (b)", () => {
    expect(allowed("a")).toEqual([...SETTLED, ...R1A].sort());
    expect(allowed("b")).toEqual([...SETTLED, ...R1B].sort());
  });

  it("never leaves a final status", () => {
    for (const r1 of [null, "a", "b"] as const) {
      for (const from of BOOKING_FINAL_STATUSES) {
        expect(allowed(r1).filter((move) => move.startsWith(`${from}>`))).toEqual([]);
      }
    }
  });

  it("lists the starting statuses for a conditional update", () => {
    expect(movableFrom("cancelled", "system")).toEqual(["pending", "proposed", "confirmed"]);
    expect(movableFrom("unconfirmed", "system")).toEqual(["pending", "proposed"]);
    expect(movableFrom("confirmed", "access")).toEqual(["pending"]);
    expect(movableFrom("confirmed", "access", "b")).toEqual(["pending", "proposed"]);
    expect(movableFrom("cancelled", "guest")).toEqual([]);
    expect(movableFrom("pending", "guest")).toEqual([]);
  });
});
