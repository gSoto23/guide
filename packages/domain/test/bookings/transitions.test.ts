import { describe, expect, it } from "vitest";
import {
  BOOKING_ACTORS,
  BOOKING_FINAL_STATUSES,
  BOOKING_STATUSES,
  type BookingActor,
  type BookingStatus,
} from "../../src/bookings/model.js";
import { canMove, movableFrom } from "../../src/bookings/transitions.js";

type Move = `${BookingStatus | "new"}>${BookingStatus}:${BookingActor}`;

// The data model's table, row by row.
const MOVES: Move[] = [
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
  // The founder's R1 answer (2026-12-10): the guest accepts, rejects and cancels.
  "proposed>confirmed:guest",
  "pending>cancelled:guest",
  "proposed>cancelled:guest",
  "confirmed>cancelled:guest",
];

function allowed(): Move[] {
  const moves: Move[] = [];
  for (const from of [null, ...BOOKING_STATUSES]) {
    for (const to of BOOKING_STATUSES) {
      for (const actor of BOOKING_ACTORS) {
        if (canMove(from, to, actor)) moves.push(`${from ?? "new"}>${to}:${actor}`);
      }
    }
  }
  return moves.sort();
}

describe("booking transitions (spec 030 data model, research D6)", () => {
  it("allows exactly the data model's moves", () => {
    expect(allowed()).toEqual([...MOVES].sort());
  });

  it("never leaves a final status", () => {
    for (const from of BOOKING_FINAL_STATUSES) {
      expect(allowed().filter((move) => move.startsWith(`${from}>`))).toEqual([]);
    }
  });

  it("never lets the business record the guest's answer to a proposal", () => {
    expect(canMove("proposed", "confirmed", "access")).toBe(false);
    expect(canMove("proposed", "cancelled", "access")).toBe(false);
  });

  it("lists the starting statuses for a conditional update", () => {
    expect(movableFrom("cancelled", "system")).toEqual(["pending", "proposed", "confirmed"]);
    expect(movableFrom("unconfirmed", "system")).toEqual(["pending", "proposed"]);
    expect(movableFrom("confirmed", "access")).toEqual(["pending"]);
    expect(movableFrom("confirmed", "guest")).toEqual(["proposed"]);
    expect(movableFrom("cancelled", "guest")).toEqual(["pending", "proposed", "confirmed"]);
    expect(movableFrom("pending", "guest")).toEqual([]);
  });
});
