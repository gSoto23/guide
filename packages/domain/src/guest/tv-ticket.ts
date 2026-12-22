import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The ticket in the TV's QR (spec 040 FR-I05, design D3 condition 1): base64url of a version byte,
 * the paired screen's id, the stay's id and the expiry in Unix seconds, then the first 16 bytes of
 * HMAC-SHA256 over a purpose label and all of that. Nothing is stored; the key never leaves the
 * API. Served as `@guidesk/domain/tv-ticket`, not from the index, so no browser bundle pulls
 * `node:crypto`.
 */
export const TV_TICKET_LENGTH = 71;

const VERSION = 1;
const PURPOSE = Buffer.from("guidesk tv ticket\0", "utf8");
const ID_BYTES = 16;
const PAYLOAD_BYTES = 1 + ID_BYTES * 2 + 4;
const MAC_BYTES = 16;
const MIN_KEY_BYTES = 32;
const TICKET = /^[A-Za-z0-9_-]{71}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Checked in place of a malformed ticket, so every refusal does the same work. */
const FILLER = "A".repeat(TV_TICKET_LENGTH);

export interface TvTicket {
  screenId: string;
  stayId: string;
  expiresAt: Date;
}

function macOf(key: Uint8Array, payload: Uint8Array): Buffer {
  if (key.byteLength < MIN_KEY_BYTES) throw new Error("The TV ticket key is too short");
  return createHmac("sha256", key).update(PURPOSE).update(payload).digest().subarray(0, MAC_BYTES);
}

function idBytes(id: string): Buffer {
  const lower = id.toLowerCase();
  if (!UUID.test(lower)) throw new Error("Not an id");
  return Buffer.from(lower.replaceAll("-", ""), "hex");
}

function idOf(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function tvTicket(ticket: TvTicket, key: Uint8Array): string {
  const payload = Buffer.alloc(PAYLOAD_BYTES);
  payload.writeUInt8(VERSION, 0);
  idBytes(ticket.screenId).copy(payload, 1);
  idBytes(ticket.stayId).copy(payload, 1 + ID_BYTES);
  payload.writeUInt32BE(Math.floor(ticket.expiresAt.getTime() / 1000), 1 + ID_BYTES * 2);
  return Buffer.concat([payload, macOf(key, payload)]).toString("base64url");
}

/**
 * The ticket's screen and stay, or null when it is malformed, its MAC is wrong, its version is
 * unknown or it expired (checked here, on the server, against `now`).
 */
export function readTvTicket(ticket: string, key: Uint8Array, now: Date): TvTicket | null {
  const wellFormed = TICKET.test(ticket);
  const raw = Buffer.from(wellFormed ? ticket : FILLER, "base64url");
  const payload = raw.subarray(0, PAYLOAD_BYTES);
  const matches = timingSafeEqual(raw.subarray(PAYLOAD_BYTES), macOf(key, payload));
  // Only the canonical spelling counts: the last character's spare bits must be zero.
  if (!wellFormed || !matches || raw.toString("base64url") !== ticket) return null;
  if (payload.readUInt8(0) !== VERSION) return null;
  const expiresAt = new Date(payload.readUInt32BE(1 + ID_BYTES * 2) * 1000);
  if (expiresAt.getTime() <= now.getTime()) return null;
  return {
    screenId: idOf(payload.subarray(1, 1 + ID_BYTES)),
    stayId: idOf(payload.subarray(1 + ID_BYTES, 1 + ID_BYTES * 2)),
    expiresAt,
  };
}
