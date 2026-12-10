import { describe, expect, it } from "vitest";
import {
  BOOKING_LINK_TOKEN_LENGTH,
  bookingIdFromToken,
  bookingLinkToken,
} from "../../src/bookings/link-token.js";

const KEY = Buffer.alloc(32, 7);
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** The token with one character swapped for the next one in the alphabet. */
function changedAt(token: string, index: number): string {
  const next = ALPHABET[(ALPHABET.indexOf(token[index] as string) + 1) % 64] as string;
  return token.slice(0, index) + next + token.slice(index + 1);
}

describe("booking link token (spec 030 FR-011, research D1)", () => {
  it("is 43 characters and leads back to the booking id", () => {
    const token = bookingLinkToken(ID, KEY);
    expect(token).toHaveLength(BOOKING_LINK_TOKEN_LENGTH);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(bookingIdFromToken(token, KEY)).toBe(ID);
    expect(bookingLinkToken(ID.toUpperCase(), KEY)).toBe(token);
  });

  it("refuses a changed MAC, a changed id and another key", () => {
    const token = bookingLinkToken(ID, KEY);
    expect(bookingIdFromToken(changedAt(token, 30), KEY)).toBeNull();
    expect(bookingIdFromToken(changedAt(token, 0), KEY)).toBeNull();
    expect(bookingIdFromToken(token, Buffer.alloc(32, 8))).toBeNull();
  });

  it("refuses short, empty, non-base64url and non-canonical tokens", () => {
    const token = bookingLinkToken(ID, KEY);
    expect(bookingIdFromToken(token.slice(0, 42), KEY)).toBeNull();
    expect(bookingIdFromToken("", KEY)).toBeNull();
    expect(bookingIdFromToken(`${token.slice(0, 42)}+`, KEY)).toBeNull();
    expect(bookingIdFromToken(`${token}A`, KEY)).toBeNull();
    // The last character's two spare bits: same bytes, another spelling.
    const spare = ALPHABET[ALPHABET.indexOf(token.at(-1) as string) ^ 1] as string;
    const respelled = token.slice(0, 42) + spare;
    expect(Buffer.from(respelled, "base64url")).toEqual(Buffer.from(token, "base64url"));
    expect(bookingIdFromToken(respelled, KEY)).toBeNull();
  });

  it("refuses ids that are not uuids and keys shorter than 32 bytes", () => {
    expect(() => bookingLinkToken("not-a-uuid", KEY)).toThrow();
    expect(() => bookingLinkToken(ID, Buffer.alloc(16, 7))).toThrow();
  });
});
