/** The provider panel's records (spec 029 data model), shared by the schema and the contracts. */
export const VALIDATION_RESULTS = [
  "valid",
  "expired",
  "not_yet_valid",
  "other_country",
  "revoked",
  "unknown",
  "booking",
] as const;
export type ValidationResult = (typeof VALIDATION_RESULTS)[number];

/**
 * The results a purchase may follow. `booking` is spec 030's R2: «Vinieron: registrar» within 24
 * hours of a confirmed booking's time after its code ended, the one named exception to SEC-23.
 */
export const REGISTRABLE_RESULTS = [
  "valid",
  "booking",
] as const satisfies readonly ValidationResult[];

export function isRegistrableResult(result: ValidationResult): boolean {
  return (REGISTRABLE_RESULTS as readonly ValidationResult[]).includes(result);
}

/** `purged`: the retention job deleted the files 24 months after the purchase; the row stays. */
export const INVOICE_PHOTO_STATUSES = [
  "uploading",
  "processing",
  "ready",
  "rejected",
  "purged",
] as const;
export type InvoicePhotoStatus = (typeof INVOICE_PHOTO_STATUSES)[number];

export const AUDIT_WARNING_RULES = [
  "access_locked",
  "business_paused",
  "points_shortfall",
  "device_time_odd",
  // Spec 033 (FR-010 to FR-012): heavy code use, raised by the `purchase_heavy_use` trigger.
  "heavy_day",
  "heavy_validity",
  "heavy_same_business",
] as const;
export type AuditWarningRule = (typeof AUDIT_WARNING_RULES)[number];

export const AUDIT_WARNING_STATUSES = ["open", "reviewed"] as const;

/**
 * Invoice photos use the uploads and media key layout with the business as the scope (business
 * IDs are random UUIDs like workspace IDs), so the bucket lifecycle, the scan and the file
 * processor's key checks apply unchanged (research R8).
 */
export function invoiceUploadKey(businessId: string, photoId: string): string {
  return `uploads/${businessId}/${photoId}`;
}

export function invoiceMediaPrefix(businessId: string, photoId: string): string {
  return `media/${businessId}/${photoId}/`;
}
