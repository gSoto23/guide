import { deviceParts } from "@guidesk/domain";

export interface SessionDevice {
  token: string;
  userAgent?: string | null;
  deviceLabel?: string | null;
  updatedAt?: string | Date;
}

export interface DeviceWords {
  /** «Chrome en macOS». */
  device: (browser: string, os: string) => string;
  /** The word for a browser we can't name. */
  browser: string;
  unknown: string;
}

/** This device first, then the most recently active (spec 036a FR-032). */
export function orderSessions<T extends SessionDevice>(sessions: T[], currentToken: string | null) {
  const time = (session: T) => (session.updatedAt ? new Date(session.updatedAt).getTime() : 0);
  const current = (session: T) => Number(session.token === currentToken);
  return [...sessions].sort((a, b) => current(b) - current(a) || time(b) - time(a));
}

/**
 * A session's browser and system in the page's language. Sessions with no User-Agent keep the
 * label stored at sign-in.
 */
export function deviceName(session: SessionDevice, words: DeviceWords): string {
  if (!session.userAgent) return session.deviceLabel ?? words.unknown;
  const { browser, os } = deviceParts(session.userAgent);
  if (!os) return browser ?? words.unknown;
  return words.device(browser ?? words.browser, os);
}
