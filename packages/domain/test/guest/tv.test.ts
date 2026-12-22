import { describe, expect, it } from "vitest";
import {
  encodeTvLink,
  formatTvLink,
  normalizeTvLink,
  TV_LINK_LENGTH,
  tvStay,
  type TvStayCandidate,
} from "../../src/guest/tv.js";
import { readTvTicket, TV_TICKET_LENGTH, tvTicket } from "../../src/guest/tv-ticket.js";

describe("the TV link (spec 040 FR-I01)", () => {
  it("is 16 characters with no letter that looks like another on a remote", () => {
    const link = encodeTvLink(new Uint8Array([255, 0, 128, 7, 64, 200, 33, 99, 1, 254]));
    expect(link).toHaveLength(TV_LINK_LENGTH);
    expect(link).toMatch(/^[0-9a-hjkmnp-tv-z]{16}$/);
    expect(encodeTvLink(new Uint8Array(10))).toBe("0000000000000000");
    expect(encodeTvLink(new Uint8Array(10).fill(255))).toBe("zzzzzzzzzzzzzzzz");
    expect(() => encodeTvLink(new Uint8Array(9))).toThrow();
  });

  it("is shown in groups of four and read back however it was typed", () => {
    const link = "k7m2x9qd4hrwp3tz";
    expect(formatTvLink(link)).toBe("k7m2-x9qd-4hrw-p3tz");
    expect(normalizeTvLink("K7M2-X9QD-4HRW-P3TZ")).toBe(link);
    expect(normalizeTvLink(" k7m2 x9qd 4hrw p3tz ")).toBe(link);
    expect(normalizeTvLink("k7m2-x9qd-4hrw-p3tO")).toBe("k7m2x9qd4hrwp3t0");
    expect(normalizeTvLink("k7m2-x9qd-4hrw-p3tI")).toBe("k7m2x9qd4hrwp3t1");
    expect(normalizeTvLink("k7m2-x9qd-4hrw-p3tu")).toBeNull();
    expect(normalizeTvLink("k7m2-x9qd-4hrw-p3t")).toBeNull();
    expect(normalizeTvLink("k7m2-x9qd-4hrw-p3tzz")).toBeNull();
    expect(normalizeTvLink("k".repeat(41))).toBeNull();
  });
});

describe("the stay the TV shows (spec 040 FR-I06)", () => {
  const house = { timeZone: "America/Costa_Rica", checkInTime: "15:00", checkoutTime: "11:00" };
  const stay = (id: string, checkInDate: string, checkoutDate: string): TvStayCandidate => ({
    id,
    checkInDate,
    checkoutDate,
    checkInTime: null,
    checkoutTime: null,
  });
  // Costa Rica is UTC−6 all year.
  const at = (local: string) => new Date(`${local}:00-06:00`);

  it("starts at the check-in time and ends at the checkout time, in the house's zone", () => {
    const stays = [stay("a", "2026-12-24", "2026-12-28")];
    expect(tvStay(stays, house, at("2026-12-24T14:59"))).toBeNull();
    expect(tvStay(stays, house, at("2026-12-24T15:00"))?.id).toBe("a");
    expect(tvStay(stays, house, at("2026-12-28T10:59"))?.id).toBe("a");
    expect(tvStay(stays, house, at("2026-12-28T11:00"))).toBeNull();
  });

  it("uses the stay's own times over the house's, and whole days when neither has one", () => {
    const early = { ...stay("a", "2026-12-24", "2026-12-28"), checkInTime: "10:00:00" };
    expect(tvStay([early], house, at("2026-12-24T10:00"))?.id).toBe("a");
    const none = { timeZone: "America/Costa_Rica", checkInTime: null, checkoutTime: null };
    const stays = [stay("a", "2026-12-24", "2026-12-28")];
    expect(tvStay(stays, none, at("2026-12-24T00:00"))?.id).toBe("a");
    expect(tvStay(stays, none, at("2026-12-28T23:58"))?.id).toBe("a");
  });

  it("shows the arriving stay when a late checkout meets the next check-in", () => {
    const leaving = { ...stay("leaving", "2026-12-20", "2026-12-24"), checkoutTime: "18:00" };
    const arriving = stay("arriving", "2026-12-24", "2026-12-28");
    expect(tvStay([leaving, arriving], house, at("2026-12-24T14:00"))?.id).toBe("leaving");
    expect(tvStay([leaving, arriving], house, at("2026-12-24T16:00"))?.id).toBe("arriving");
  });
});

describe("the TV's ticket (spec 040 FR-I05, D3 condition 1)", () => {
  const key = Buffer.alloc(32, 3);
  const screenId = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const stayId = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
  const now = new Date("2026-12-24T21:00:00Z");
  const expiresAt = new Date("2026-12-24T21:10:00Z");

  it("leads back to its screen and stay until it expires", () => {
    const ticket = tvTicket({ screenId, stayId, expiresAt }, key);
    expect(ticket).toHaveLength(TV_TICKET_LENGTH);
    expect(readTvTicket(ticket, key, now)).toEqual({ screenId, stayId, expiresAt });
    expect(readTvTicket(ticket, key, new Date("2026-12-24T21:09:59Z"))).not.toBeNull();
    expect(readTvTicket(ticket, key, expiresAt)).toBeNull();
  });

  it("refuses another key, any changed character and anything malformed", () => {
    const ticket = tvTicket({ screenId, stayId, expiresAt }, key);
    expect(readTvTicket(ticket, Buffer.alloc(32, 4), now)).toBeNull();
    for (const index of [0, 1, 20, 50, 70]) {
      const swapped = ticket[index] === "A" ? "B" : "A";
      const changed = ticket.slice(0, index) + swapped + ticket.slice(index + 1);
      expect(readTvTicket(changed, key, now), `character ${index}`).toBeNull();
    }
    expect(readTvTicket(ticket.slice(1), key, now)).toBeNull();
    expect(readTvTicket(`${ticket}A`, key, now)).toBeNull();
    expect(readTvTicket("not a ticket", key, now)).toBeNull();
    expect(() => tvTicket({ screenId, stayId, expiresAt }, Buffer.alloc(16))).toThrow();
  });
});
