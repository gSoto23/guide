/**
 * Provider panel limits (spec 029 FR-014, FR-023, FR-026; SEC-22, SEC-24, SEC-25), starting values.
 */
export const VALIDATIONS_PER_ACCESS = 30;
export const VALIDATION_WINDOW_SECONDS = 10 * 60;
/** Purchase and redemption writes per access per window. */
export const PROVIDER_WRITES_PER_ACCESS = 60;
export const PROVIDER_WRITES_WINDOW_SECONDS = 10 * 60;

/** 5 unknown codes in 15 minutes lock the access for 15 minutes. */
export const ACCESS_LOCK_POLICY = { maxFailures: 5, windowMinutes: 15, lockMinutes: 15 } as const;
/** 20 unknown codes in 24 hours pause the business for 24 hours. */
export const BUSINESS_PAUSE_POLICY = {
  maxFailures: 20,
  windowMinutes: 24 * 60,
  lockMinutes: 24 * 60,
} as const;
/** A second pause within this many days waits for staff. */
export const SECOND_PAUSE_DAYS = 7;

/** Invoice photos: what the server accepts and what the phone aims for. */
export const INVOICE_UPLOAD_MAX_BYTES = 1024 * 1024;
export const INVOICE_UPLOAD_TYPES = ["image/jpeg", "image/webp"] as const;
export const INVOICE_PHOTO_MAX_EDGE_PX = 1600;
export const INVOICE_PHOTO_TARGET_BYTES = 500 * 1024;

/** A redemption names at most this many souvenirs. */
export const MAX_REDEMPTION_ITEMS = 20;
