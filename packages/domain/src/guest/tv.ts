import { zonedTimeToInstant } from "./window.js";

/**
 * The house's TV screen (spec 040 Part I, design D3): a link the host types on the TV's remote, the
 * screens paired with it, and which stay the TV shows.
 */

/** 80 random bits, 16 characters (FR-I01). */
export const TV_LINK_BYTES = 10;
export const TV_LINK_LENGTH = 16;
/** Screens one link may have paired at once (C1). */
export const TV_SCREEN_LIMIT = 5;
/** How long «Conectar otro televisor» lets one screen pair (C2). */
export const TV_PAIRING_WINDOW_MINUTES = 10;
/** A QR's ticket opens the guide for this long after it was drawn (FR-I05). */
export const TV_TICKET_MINUTES = 10;
/** The page reloads itself this often, so the QR on the TV is always good for 9 more minutes. */
export const TV_REFRESH_SECONDS = 60;
/** «Visto por última vez» is written at most this often (the time only). */
export const TV_LAST_SEEN_EVERY_MINUTES = 10;
/** Views per network address per hour for a valid link, and for unknown links (C3, FR-I08). */
export const TV_VIEWS_PER_HOUR = 600;
export const TV_UNKNOWN_LINKS_PER_HOUR = 20;

/**
 * Crockford's base32, lower case: no i, l, o or u, so nothing on a TV remote looks like something
 * else. Reading forgives the look-alikes (o is 0, i and l are 1).
 */
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const LINK_PATTERN = /^[0-9a-hjkmnp-tv-z]{16}$/;

/** The TV link from 10 random bytes: 16 characters, stored and hashed in this form. */
export function encodeTvLink(bytes: Uint8Array): string {
  if (bytes.length !== TV_LINK_BYTES) {
    throw new Error(`A TV link needs exactly ${TV_LINK_BYTES} random bytes`);
  }
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = ((value << 8) | byte) >>> 0;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return out;
}

/** How the host reads and types it: four groups of four («k7m2-x9qd-4hrw-p3tz»). */
export function formatTvLink(link: string): string {
  return link.match(/.{1,4}/g)!.join("-");
}

/**
 * The stored form of what someone typed or opened, or null: dashes and spaces dropped, case
 * ignored, Crockford's look-alikes read as digits (FR-I01, D3 condition 3).
 */
export function normalizeTvLink(input: string): string | null {
  if (input.length > 40) return null;
  const link = input.toLowerCase().replace(/[\s-]/g, "").replace(/o/g, "0").replace(/[il]/g, "1");
  return LINK_PATTERN.test(link) ? link : null;
}

export interface TvStayCandidate {
  id: string;
  checkInDate: string;
  checkoutDate: string;
  checkInTime: string | null;
  checkoutTime: string | null;
}

export interface TvStayProperty {
  timeZone: string;
  checkInTime: string | null;
  checkoutTime: string | null;
}

/**
 * The stay the TV shows (FR-I06): from its check-in time on its check-in day until its checkout
 * time, the stay's times over the house's (00:00 and 23:59 when neither has one), in the house's
 * zone. The caller passes only active stays that are neither a possible block nor a duplicate. When
 * a late checkout meets the next check-in, the arriving stay wins.
 */
export function tvStay<T extends TvStayCandidate>(
  stays: readonly T[],
  property: TvStayProperty,
  now: Date,
): T | null {
  const time = now.getTime();
  const opensAt = (stay: T) =>
    zonedTimeToInstant(
      stay.checkInDate,
      (stay.checkInTime ?? property.checkInTime ?? "00:00").slice(0, 5),
      property.timeZone,
    ).getTime();
  const current = stays.filter((stay) => {
    const leaves = zonedTimeToInstant(
      stay.checkoutDate,
      (stay.checkoutTime ?? property.checkoutTime ?? "23:59").slice(0, 5),
      property.timeZone,
    ).getTime();
    return opensAt(stay) <= time && time < leaves;
  });
  current.sort((a, b) => opensAt(b) - opensAt(a) || a.id.localeCompare(b.id));
  return current[0] ?? null;
}
