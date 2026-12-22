import { z } from "zod";
import type { businessCategorySchema } from "./admin.js";

type BusinessCategory = z.infer<typeof businessCategorySchema>;

/**
 * Spec 029: the provider panel's API (`/v1/provider`, contracts/provider-api.md). Money is whole
 * colones; rates are basis points; dates are `YYYY-MM-DD` and months `YYYY-MM` in the business's
 * time zone; times are ISO 8601.
 */
export type ProviderRole = "owner" | "cashier";
export type ProviderBusinessStatus = "active" | "warned" | "out";

export interface ProviderAccess {
  accessId: string;
  businessId: string;
  businessName: string;
  category: BusinessCategory;
  zoneName: string | null;
  country: string;
  role: ProviderRole;
  businessStatus: ProviderBusinessStatus;
  welcomed: boolean;
}

export interface ProviderMe {
  accesses: ProviderAccess[];
  /** Spec 039: the signed-in person, for the panel's frame (their own name and email only). */
  person: { name: string; email: string };
  /**
   * Guidesk's contact address for «¿Una compra mal registrada? Avísale a Guidesk» (FR-037); null
   * until it is configured.
   */
  contactEmail: string | null;
}

/**
 * The offer as a business sees it: the guest's discount and its conditions. No commission rate or
 * the Guidesk and host split reaches the provider API (founder decision, 2026-12-10).
 */
export interface ProviderOffer {
  guestDiscountBp: number;
  conditionEs: string;
  conditionEn: string | null;
}

export interface ProviderLock {
  /** Null: until staff lift it. */
  until: string | null;
  scope: "access" | "business";
  staff: boolean;
}

export interface ProviderBusiness {
  businessId: string;
  name: string;
  category: BusinessCategory;
  zoneName: string | null;
  country: string;
  status: ProviderBusinessStatus;
  role: ProviderRole;
  offer: ProviderOffer | null;
  /** A redemption point: Souvenirs category with an active souvenir (FR-030, 2026-12-10). */
  isShop: boolean;
  lock: ProviderLock | null;
  timeZone: string;
  /** Spec 030: bookings are on, so the panel shows «Reservas». */
  takesBookings: boolean;
  /** Spec 030: pending bookings before their time, the count on the «Reservas» tab. */
  bookingsToAnswer: number;
  /**
   * Spec 039 review: «Reservas» lists a booking (to answer, upcoming or recently past), so the
   * panel shows the tab even with bookings off.
   */
  hasBookings: boolean;
}

/**
 * Set when the provider sign-in form is submitted and read only by the sign-up hook under
 * /api/auth: an account created from that form gets no host workspace (spec 029 FR-003).
 */
export const PROVIDER_SIGN_IN_COOKIE = "guidesk.provider";

/**
 * `POST v1/sign-in-entry` (spec 029 FR-003, tasks F5): the sign-in form says which page it is on
 * when it is submitted, and the API sets or clears the HttpOnly mark for /api/auth.
 */
export const signInEntrySchema = z.object({ entry: z.enum(["host", "provider"]) }).strict();
export type SignInEntryBody = z.infer<typeof signInEntrySchema>;

export const PROVIDER_VALIDATION_RESULTS = [
  "valid",
  "expired",
  "not_yet_valid",
  "other_country",
  "revoked",
  "unknown",
  /** Spec 030 R2: a booking validation after the code ended (`POST …/bookings/:id/visit`). */
  "booking",
] as const;
export type ProviderValidationResult = (typeof PROVIDER_VALIDATION_RESULTS)[number];

export const providerValidateSchema = z.object({
  code: z.string().trim().min(1).max(40),
});
export type ProviderValidateBody = z.infer<typeof providerValidateSchema>;

export interface ProviderPurchaseView {
  purchaseId: string;
  validationId: string;
  code: string;
  totalCrc: number;
  guestPaysCrc: number;
  points: number;
  deviceTime: string;
  receivedAt: string;
  /** The end of the correction window while the caller may still correct it; else null. */
  correctableUntil: string | null;
  cancelled: boolean;
  /** A cleaned photo is ready to open. */
  hasInvoice: boolean;
  /** Spec 039 FR-030: the business gave a receipt photo; «Sin foto» otherwise. */
  hasPhoto: boolean;
  registeredByMe: boolean;
}

export interface ProviderValidationView {
  validationId: string;
  createdAt: string;
  result: ProviderValidationResult;
  /** The normalized code; null for an unknown one. */
  code: string | null;
  /** Valid: the last valid day. */
  validUntil: string | null;
  /** Expired or booking: the last valid day. */
  lastDay: string | null;
  /** Not yet valid: the first valid day. */
  firstDay: string | null;
  /** Valid or booking: where the house is (its zone, or its country outside zones). */
  place: { zoneName: string | null; country: string } | null;
  offer: ProviderOffer | null;
  /** Valid, at a shop: the code's points. */
  balance: number | null;
  purchase: ProviderPurchaseView | null;
  redemption: { redemptionId: string; points: number } | null;
  /** Valid or booking: the validation's time + 24 hours. */
  registrableUntil: string | null;
  /**
   * Spec 030: the booking the validation is tied to: the code's confirmed or no-show booking at
   * this business today at the till («Reserva aquí: hoy {hora}»), or the one «Vinieron:
   * registrar» came from. Its purchase ties to it.
   */
  booking: { bookingId: string; date: string; time: string | null } | null;
}

export const providerInvoicePhotoSchema = z.object({
  validationId: z.uuid(),
  contentType: z.enum(["image/jpeg", "image/webp"]),
  size: z
    .number()
    .int()
    .min(1)
    .max(1024 * 1024),
});
export type ProviderInvoicePhotoBody = z.infer<typeof providerInvoicePhotoSchema>;

export interface ProviderInvoiceUpload {
  photoId: string;
  upload: { url: string; fields: Record<string, string>; expiresAt: string };
}

const totalCrc = z.number().int().min(1).max(5_000_000);

export const providerPurchaseSchema = z.object({
  validationId: z.uuid(),
  sendId: z.uuid(),
  /** Spec 039 FR-030: optional; the location stays required. */
  photoId: z.uuid().optional(),
  totalCrc,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(100_000),
  deviceTime: z.iso.datetime({ offset: true }),
});
export type ProviderPurchaseBody = z.infer<typeof providerPurchaseSchema>;

export const providerCorrectionSchema = z
  .object({ totalCrc: totalCrc.optional(), photoId: z.uuid().optional() })
  .refine((body) => body.totalCrc !== undefined || body.photoId !== undefined, {
    message: "Change the total, the photo or both.",
  });
export type ProviderCorrectionBody = z.infer<typeof providerCorrectionSchema>;

export const providerDaySchema = z.object({
  day: z.iso.date().optional(),
});

export interface ProviderPendingValidation {
  validationId: string;
  code: string;
  createdAt: string;
  registrableUntil: string;
}

/** A redemption of the day on Compras' «Canjes» (spec 039): no cost, like the redemption page. */
export interface ProviderDayRedemption {
  redemptionId: string;
  code: string;
  createdAt: string;
  points: number;
  items: Array<{ name: string; points: number }>;
}

export interface ProviderPurchases {
  day: string;
  purchases: ProviderPurchaseView[];
  pendingValidations: ProviderPendingValidation[];
  /** Spec 039: the day's redemptions, newest first. */
  redemptions: ProviderDayRedemption[];
  totals: { count: number; salesCrc: number };
}

export const providerSouvenirsQuerySchema = z.object({ validationId: z.uuid() });

export interface ProviderSouvenir {
  souvenirId: string;
  name: string;
  points: number;
  imageUrl: string | null;
}

export interface ProviderSouvenirs {
  balance: number;
  validUntil: string;
  souvenirs: ProviderSouvenir[];
}

export const providerRedemptionSchema = z.object({
  validationId: z.uuid(),
  souvenirIds: z
    .array(z.uuid())
    .min(1)
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, { message: "Each souvenir once." }),
});
export type ProviderRedemptionBody = z.infer<typeof providerRedemptionSchema>;

export interface ProviderRedemptionResult {
  redemptionId: string;
  points: number;
  balance: number;
  items: Array<{ name: string; points: number }>;
}

export const providerStatementQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});

/**
 * A purchase on Estado, the Dueño's only. Spec 039 (founder's mockups, 2026-12-21): with what this
 * statement bills for it; never the split between Guidesk and the host.
 */
export interface ProviderStatementPurchase {
  purchaseId: string;
  deviceTime: string;
  code: string;
  totalCrc: number;
  /** What this month bills for it: its commission, or the difference for an adjustment. */
  commissionCrc: number;
  hasInvoice: boolean;
  /** Spec 039 FR-030: the business gave a receipt photo. */
  hasPhoto: boolean;
}

/**
 * An earlier month's purchase billed in this month (spec 031 FR-003, FR-004): one that arrived
 * after its month closed (`late`), or one corrected or cancelled after it was billed (`correction`).
 */
export interface ProviderStatementAdjustment extends ProviderStatementPurchase {
  madeMonth: string;
  note: "late" | "correction";
  cancelled: boolean;
}

/** An issued statement's state (spec 031 FR-006, FR-012); the reference is simulated until OQ-01. */
export interface ProviderIssuedStatement {
  status: "sent" | "overdue" | "paid";
  dueOn: string;
  paidOn: string | null;
  paidMethod: "transfer" | "sinpe_movil" | "none" | null;
  invoiceReference: string;
}

/**
 * Estado, for the Dueño only: the month's total to pay, its purchases and the earlier purchases it
 * bills, and how the total comes out: the commission and its rate, each purchase's commission, and
 * the souvenirs' credits (founder decision, 2026-12-21, spec 039 FR-081, replacing «Solo el total a
 * pagar del mes» of 2026-12-10). Never Guidesk's or the host's part. The running month is what its statement would hold now; a closed month is
 * its issued statement (spec 031).
 */
export interface ProviderStatement {
  month: string;
  current: boolean;
  purchases: ProviderStatementPurchase[];
  adjustments: ProviderStatementAdjustment[];
  redemptions: Array<{ redemptionId: string; createdAt: string; points: number }>;
  /**
   * Spec 033b (FR-018): credited redemptions Guidesk reversed, whose credit this month gives back;
   * `madeMonth` is when it was redeemed. No amount, like redemptions.
   */
  reversals: Array<{ redemptionId: string; createdAt: string; points: number; madeMonth: string }>;
  totals: {
    count: number;
    salesCrc: number;
    /** What the month's purchases and the earlier ones' adjustments bill. */
    commissionCrc: number;
    /** The business's rate when every billed purchase had the same one; else null. */
    commissionBp: number | null;
    /** The souvenirs delivered this month and what Guidesk pays the shop for them. */
    creditsCount: number;
    creditsCrc: number;
    /** Credits Guidesk gives back for redemptions it reversed (spec 033b). */
    reversalsCrc: number;
    /** The month's total to pay; negative when Guidesk pays the shop. */
    totalCrc: number;
  };
  /** The issued statement of a closed month; null for the running month. */
  issued: ProviderIssuedStatement | null;
  contactEmail: string | null;
}

/** A closed month in «Meses anteriores». */
export interface ProviderStatementMonth extends ProviderIssuedStatement {
  month: string;
  purchasesCount: number;
  /** The month's total to pay; negative when Guidesk pays the shop. */
  totalCrc: number;
}

export interface ProviderStatementMonths {
  statements: ProviderStatementMonth[];
}

/** Problem codes the panel shows its own text for. */
export const PROVIDER_PROBLEM_CODES = [
  "rate_limited",
  "access_locked",
  "business_paused",
  "business_out",
  "already_registered",
  "validation_not_valid",
  "validation_expired",
  "no_offer",
  "correction_closed",
  "purchase_cancelled",
  "not_a_shop",
  "not_enough_points",
  "already_redeemed",
  "souvenir_unavailable",
] as const;
export type ProviderProblemCode = (typeof PROVIDER_PROBLEM_CODES)[number];
