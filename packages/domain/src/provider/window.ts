/**
 * Time windows of the provider panel (spec 029 FR-015, FR-020, FR-029; SEC-24): a purchase follows
 * its validation within 24 hours of the phone's clock, the business corrects it for 30 minutes
 * after it arrives, and a phone clock ahead of the server by more than 5 minutes is clamped.
 */
export const REGISTRATION_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CORRECTION_WINDOW_MS = 30 * 60 * 1000;
export const DEVICE_TIME_AHEAD_MS = 5 * 60 * 1000;

/**
 * The last moment a purchase or a redemption can follow this validation. A `booking` validation
 * (spec 030 R2, SEC-23's exception) also ends 24 hours after its booking's time, whenever it was
 * recorded: pass that time as `bookingOverAt` (migration 0056 holds the same cap).
 */
export function registrableUntil(validatedAt: Date, bookingOverAt?: Date | null): Date {
  const until = validatedAt.getTime() + REGISTRATION_WINDOW_MS;
  if (!bookingOverAt) return new Date(until);
  return new Date(Math.min(until, bookingOverAt.getTime() + REGISTRATION_WINDOW_MS));
}

/** True while `at` (the purchase's device time) is before `registrableUntil`. */
export function isRegistrable(validatedAt: Date, at: Date, bookingOverAt?: Date | null): boolean {
  return at.getTime() < registrableUntil(validatedAt, bookingOverAt).getTime();
}

/** The end of a purchase's correction window, counted from its arrival. */
export function correctableUntil(receivedAt: Date): Date {
  return new Date(receivedAt.getTime() + CORRECTION_WINDOW_MS);
}

export function isCorrectable(receivedAt: Date, now: Date): boolean {
  return now.getTime() < correctableUntil(receivedAt).getTime();
}

/**
 * The device time a purchase keeps. A phone clock more than 5 minutes ahead of the arrival is
 * clamped to arrival + 5 minutes; that, or a device time before the validation, is `odd` (an audit
 * warning, never a refusal: phone clocks drift).
 */
export function clampDeviceTime(
  deviceTime: Date,
  receivedAt: Date,
  validatedAt: Date,
): { deviceTime: Date; odd: boolean } {
  const latest = receivedAt.getTime() + DEVICE_TIME_AHEAD_MS;
  if (deviceTime.getTime() > latest) return { deviceTime: new Date(latest), odd: true };
  return { deviceTime, odd: deviceTime.getTime() < validatedAt.getTime() };
}
