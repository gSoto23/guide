import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The booking link token (spec 030 FR-011, research D1; SEC-30): base64url of the booking id's 16
 * bytes and the first 16 bytes of HMAC-SHA256(key, id), 43 characters. Nothing secret is stored,
 * and the link can be rebuilt for a repeat submit. Served as `@guidesk/domain/booking-link`, not
 * from the index, so no browser bundle pulls `node:crypto`.
 */
export const BOOKING_LINK_TOKEN_LENGTH = 43;

const ID_BYTES = 16;
const MAC_BYTES = 16;
const MIN_KEY_BYTES = 32;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Checked in place of a malformed token, so every refusal does the same work. */
const FILLER = "A".repeat(BOOKING_LINK_TOKEN_LENGTH);

function macOf(key: Uint8Array, id: Uint8Array): Buffer {
  if (key.byteLength < MIN_KEY_BYTES) throw new Error("The booking link key is too short");
  return createHmac("sha256", key).update(id).digest().subarray(0, MAC_BYTES);
}

export function bookingLinkToken(id: string, key: Uint8Array): string {
  const lower = id.toLowerCase();
  if (!UUID.test(lower)) throw new Error("Not a booking id");
  const bytes = Buffer.from(lower.replaceAll("-", ""), "hex");
  return Buffer.concat([bytes, macOf(key, bytes)]).toString("base64url");
}

/** The booking id, or null for a malformed token or a wrong MAC (the caller answers 404). */
export function bookingIdFromToken(token: string, key: Uint8Array): string | null {
  const wellFormed = TOKEN.test(token);
  const raw = Buffer.from(wellFormed ? token : FILLER, "base64url");
  const bytes = raw.subarray(0, ID_BYTES);
  const matches = timingSafeEqual(raw.subarray(ID_BYTES), macOf(key, bytes));
  // Only the canonical spelling counts: the last character's spare bits must be zero.
  if (!wellFormed || !matches || raw.toString("base64url") !== token) return null;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
