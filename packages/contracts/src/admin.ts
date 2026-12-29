import { z } from "zod";
import { PAID_PLAN_VALUES, PLAN_VALUES } from "./plans.js";
import { districtCodeSchema, pinSchema } from "./properties.js";

/**
 * Admin portal contracts (spec 027 contracts/api.md). Bounds match the database checks in
 * data-model.md; the API adds the rules that need other rows (statuses, shops, revisions).
 */
const BUSINESS_CATEGORY_VALUES = ["food", "tours", "souvenirs"] as const;
const BUSINESS_STATUS_VALUES = ["active", "warned", "out"] as const;
const ACCESS_ROLE_VALUES = ["owner", "cashier"] as const;
/** HEIC photos are converted to JPEG in the portal first (feature 003 R9). */
const IMAGE_TYPE_VALUES = ["image/jpeg", "image/png", "image/webp"] as const;
const WEEKDAY_VALUES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export const businessCategorySchema = z.enum(BUSINESS_CATEGORY_VALUES);
export const businessStatusSchema = z.enum(BUSINESS_STATUS_VALUES);
export const accessRoleSchema = z.enum(ACCESS_ROLE_VALUES);

/** Characters as PostgreSQL's `char_length` counts them (code points). */
const chars = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((value) => [...value].length >= min, `Too short: at least ${min} characters`)
    .refine((value) => [...value].length <= max, `Too long: at most ${max} characters`);

/** Blank becomes null, so clearing a field works. */
const optionalChars = (max: number) =>
  z
    .string()
    .trim()
    .refine((value) => [...value].length <= max, `Too long: at most ${max} characters`)
    .nullable()
    .transform((value) => (value === "" ? null : value));

const hhmm = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const hoursRangeSchema = z.object({ open: hhmm, close: hhmm }).strict();
export const businessHoursSchema = z
  .object(
    Object.fromEntries(WEEKDAY_VALUES.map((day) => [day, z.array(hoursRangeSchema).max(2)])) as {
      [K in (typeof WEEKDAY_VALUES)[number]]: z.ZodArray<typeof hoursRangeSchema>;
    },
  )
  .strict();

/** A real calendar day: 2026-02-30 is refused here, not by the database (review V-01). */
const isoDate = z.iso.date();
const note = chars(1, 200);
const revision = z.number().int().min(0);

export const businessInputSchema = z
  .object({
    name: chars(1, 80),
    category: businessCategorySchema,
    contractSignedOn: isoDate.nullable(),
    address: z
      .object({
        districtCode: districtCodeSchema,
        line1: optionalChars(200),
        postalCode: z
          .string()
          .regex(/^\d{5}$/)
          .nullable(),
      })
      .strict()
      .nullable(),
    pin: pinSchema.nullable(),
    hours: businessHoursSchema,
    links: z
      .object({
        instagram: optionalChars(300),
        tiktok: optionalChars(300),
        website: optionalChars(300),
      })
      .strict(),
    booking: z
      .object({
        enabled: z.boolean(),
        whatsapp: optionalChars(30),
        asksTime: z.boolean(),
        asksParty: z.boolean(),
      })
      .strict(),
  })
  .strict();
export type BusinessInput = z.infer<typeof businessInputSchema>;

export const businessUpdateSchema = businessInputSchema.extend({ revision }).strict();

export const businessStatusChangeSchema = z
  .object({
    to: businessStatusSchema,
    reason: optionalChars(300).optional(),
    revision,
  })
  .strict();

export const businessListQuerySchema = z
  .object({
    status: z.enum(["all", ...BUSINESS_STATUS_VALUES]).default("all"),
  })
  .strict();

export const offerInputSchema = z
  .object({
    guestDiscountBp: z.number().int(),
    guideskCommissionBp: z.number().int(),
    hostCommissionBp: z.number().int(),
    conditionEs: chars(1, 300),
    conditionEn: optionalChars(300).optional(),
    /** A later start; omitted means now. */
    validFrom: z.iso.datetime({ offset: true }).optional(),
    /** The newest version the editor saw, current or scheduled; null when there was none. */
    latestOfferId: z.uuid().nullable(),
  })
  .strict();
export type OfferInput = z.infer<typeof offerInputSchema>;

export const accessInputSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    role: accessRoleSchema,
  })
  .strict();
export const accessRoleChangeSchema = z.object({ role: accessRoleSchema }).strict();

/** Spec 039 «Usuarios»: the master invites an email to be an administrator. */
export const staffInviteSchema = z
  .object({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) })
  .strict();
export type StaffInviteInput = z.infer<typeof staffInviteSchema>;

export const imageCreateSchema = z
  .object({
    businessId: z.uuid().optional(),
    contentType: z.enum(IMAGE_TYPE_VALUES),
    size: z
      .number()
      .int()
      .min(1)
      .max(10 * 1024 * 1024),
  })
  .strict();

export const photoOrderSchema = z.object({ order: z.array(z.uuid()).max(6), revision }).strict();

export const souvenirInputSchema = z
  .object({
    shopId: z.uuid(),
    name: chars(1, 80),
    points: z.number().int().min(1).max(100_000),
    costCrc: z.number().int().min(1).max(1_000_000),
    active: z.boolean(),
    imageId: z.uuid().nullable(),
  })
  .strict();
export const souvenirUpdateSchema = souvenirInputSchema.extend({ revision }).strict();

export const accountsQuerySchema = z
  .object({
    q: z.string().trim().max(100).default(""),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    /** Only the accounts whose card was declined (spec 034b US5) or that used all their replies. */
    status: z.enum(["card_failed", "at_cap"]).optional(),
  })
  .strict();
export type AccountsQuery = z.infer<typeof accountsQuerySchema>;

/** Spec 034b FR-023: staff try an unpaid month again, or waive it, with a note. */
export const chargeActionSchema = z.object({ note }).strict();

/** Spec 034b FR-018: the first month Guidesk charges, or null to stop charging. */
export const billingStartSchema = z
  .object({
    firstMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .nullable(),
    note,
  })
  .strict();
export type BillingStartBody = z.infer<typeof billingStartSchema>;

const priceCents = z.number().int().min(0).max(100_000).nullable();
/** Spec 034a: one save changes houses' plans and the account's plan settings (FR-016, FR-017). */
export const planChangeSchema = z
  .object({
    properties: z
      .array(z.object({ propertyId: z.uuid(), plan: z.enum(PLAN_VALUES) }).strict())
      .max(200),
    aiReplies: z.number().int().min(1).max(1_000_000).nullable(),
    proPriceCents: priceCents,
    businessPriceCents: priceCents,
    extraPropertyPlan: z.enum(PAID_PLAN_VALUES).nullable(),
    note,
    /** The account's `changedAt` the staff member saw; any change meanwhile refuses (FR-040). */
    expectedChangedAt: z.iso.datetime().nullable(),
  })
  .strict();
export type PlanChangeBody = z.infer<typeof planChangeSchema>;

export const topUpSchema = z
  .object({ replies: z.number().int().min(1).max(100_000), note })
  .strict();
export const topUpCorrectionSchema = z
  .object({ remaining: z.number().int().min(0).max(100_000), note })
  .strict();

export const adminSettingsSchema = z
  .object({ aiHelpMonthlyCap: z.number().int().min(1).max(1000) })
  .strict();

// Responses -----------------------------------------------------------------------------------

export type MissingBusinessItem = "pin" | "offer" | "photo";

export interface AdminMe {
  name: string;
  email: string;
  /** Spec 045 FR-C01: whether the account belongs to a workspace, as `/me`'s memberships say. */
  hasWorkspace: boolean;
}

/** Spec 039 «Usuarios»: one Guidesk administrator. Who added them is known for invited ones. */
export interface StaffAdministrator {
  userId: string;
  name: string;
  email: string;
  master: boolean;
  addedBy: string | null;
  addedAt: string | null;
}

/** An invitation the master sent; it can be accepted for 7 days, then it shows as expired. */
export interface StaffInvitationView {
  id: string;
  email: string;
  invitedBy: string | null;
  invitedAt: string;
  expiresAt: string;
  expired: boolean;
}

/**
 * Every staff member reads «Usuarios»; only the master (`canManage`) adds and removes. `masterName`
 * names the one who can, for the others' note; null until the terminal command sets a master.
 */
export interface StaffUsers {
  administrators: StaffAdministrator[];
  invitations: StaffInvitationView[];
  canManage: boolean;
  masterName: string | null;
}

/** Spec 028 FR-007: a zone is a circle around its center, with its code prefix. */
export interface AdminZone {
  id: string;
  slug: string;
  name: string;
  codePrefix: string;
  center: { latitude: number; longitude: number };
  radiusKm: number;
}

export interface BusinessListItem {
  id: string;
  name: string;
  category: z.infer<typeof businessCategorySchema>;
  /** Spec 028 FR-008: the zone the pin gives, or null («Sin zona»). */
  zone: { id: string; name: string } | null;
  status: z.infer<typeof businessStatusSchema>;
  /** Spec 039 (drawing 02): why it was warned or taken out, under its status. */
  statusReason: string | null;
  missing: MissingBusinessItem[];
  /** Spec 039: a small link to its first ready photo, or null. */
  photoUrl: string | null;
  /** Spec 039: the offer in force, or null («—»). */
  offer: { guestDiscountBp: number; businessPaysBp: number } | null;
  /** Spec 039: live purchases this month in Costa Rica («Ventas de diciembre»). */
  monthSalesCrc: number;
}

/** The most rows an admin list returns (spec 027 review D-04); `truncated` says there are more. */
export const ADMIN_LIST_MAX = 500;

export interface BusinessList {
  /** Spec 039: the month `monthSalesCrc` covers, `YYYY-MM` in Costa Rica. */
  month: string;
  counts: { all: number; active: number; warned: number; out: number };
  items: BusinessListItem[];
  truncated: boolean;
}

export interface OfferVersion {
  id: string;
  guestDiscountBp: number;
  guideskCommissionBp: number;
  hostCommissionBp: number;
  businessPaysBp: number;
  conditionEs: string;
  conditionEn: string | null;
  validFrom: string;
  validTo: string | null;
  state: "current" | "scheduled" | "previous";
}

export interface BusinessPhoto {
  id: string;
  position: number;
  status: "uploading" | "processing" | "ready" | "rejected";
  url: string | null;
}

export interface BusinessAccess {
  id: string;
  email: string;
  role: z.infer<typeof accessRoleSchema>;
  /** Spec 029: active from the first panel visit; removed accesses are not listed. */
  status: "pending" | "active";
  activatedAt: string | null;
  lastSeenAt: string | null;
  blocked: boolean;
}

/** The add's answer (spec 045 FR-D04): whether the access email was queued. */
export interface BusinessAccessAdded extends BusinessAccess {
  emailSent: boolean;
}

export interface BusinessHistoryEntry {
  action: string;
  at: string;
  staffName: string | null;
  /** For status changes: the status moved to and the reason. */
  status?: z.infer<typeof businessStatusSchema>;
  reason?: string | null;
}

export interface BusinessDetail extends Omit<BusinessInput, "booking"> {
  booking: BusinessInput["booking"] & {
    /**
     * Spec 030 R4 (FR-025): confirmed bookings whose time passed this month, in the business's
     * time zone, with no purchase (`confirmed` or `no_show`). The list comes with spec 033.
     */
    confirmedWithoutPurchaseThisMonth: number;
  };
  id: string;
  /** Spec 028 FR-008: the zone the pin gives, or null («Sin zona»). */
  zone: { id: string; name: string } | null;
  /** The address as the guide prints it, or null without a distrito. */
  addressText: string | null;
  status: z.infer<typeof businessStatusSchema>;
  statusReason: string | null;
  statusChangedAt: string;
  revision: number;
  missing: MissingBusinessItem[];
  photos: BusinessPhoto[];
  offers: OfferVersion[];
  accesses: BusinessAccess[];
  history: BusinessHistoryEntry[];
  /** Spec 039 (drawing 03): this month's live purchases in Costa Rica and what the business pays. */
  sales: { month: string; salesCrc: number; purchases: number; commissionCrc: number };
  /** Spec 039: the newest statement, «Noviembre: ₡25 440, pagado el 8 dic»; null before any. */
  lastStatement: {
    month: string;
    totalCrc: number;
    status: "sent" | "overdue" | "paid";
    paidOn: string | null;
  } | null;
}

export interface NetworkImageUpload {
  imageId: string;
  upload: { url: string; fields: Record<string, string> };
}

export interface NetworkImageView {
  id: string;
  status: BusinessPhoto["status"];
  url: string | null;
  rejectReason: string | null;
}

export interface SouvenirView {
  id: string;
  name: string;
  shop: {
    id: string;
    name: string;
    status: z.infer<typeof businessStatusSchema>;
  };
  points: number;
  costCrc: number;
  active: boolean;
  imageId: string | null;
  imageUrl: string | null;
  revision: number;
}

export interface SouvenirList {
  items: SouvenirView[];
  truncated: boolean;
}

export interface SouvenirShop {
  id: string;
  name: string;
}

/** Spec 034b: `card_failed` («Tarjeta falló») and `no_card` («Sin tarjeta») while a month is unpaid. */
export type AccountStatus = "card_failed" | "no_card" | "at_cap" | "ok";

export interface AccountListItem {
  workspaceId: string;
  name: string;
  ownerEmail: string | null;
  properties: number;
  /** Spec 034a: active houses per plan. */
  mix: { free: number; pro: number; business: number };
  replies: { used: number; limit: number };
  status: AccountStatus;
}

export interface AccountList {
  totals: { accounts: number; properties: number };
  /** Spec 039: the filter chips' counts over the search, whatever filter is chosen. */
  counts: { all: number; cardFailed: number; atCap: number };
  page: number;
  pageSize: number;
  items: AccountListItem[];
}

export interface AccountTopUp {
  id: string;
  granted: number;
  remaining: number;
  addedAt: string;
  expiresAt: string;
}

/** Spec 046 FR-B01: «Guía publicada» or «Sin publicar» (a draft or an unpublished guide). */
export type AccountHouseGuide = "published" | "unpublished";

export interface AccountHouse {
  id: string;
  name: string;
  plan: (typeof PLAN_VALUES)[number];
  status: "active" | "removed";
  /** Spec 046 FR-B01: the cover's small signed URL (15 minutes), when one is set and ready. */
  photoUrl: string | null;
  /** «distrito, cantón» or the city, as the host's list; null when neither is known. */
  zone: string | null;
  guide: AccountHouseGuide | null;
}

/** Spec 046 FR-A01: a member or a pending invitation. Emails and roles only. */
export interface AccountTeamMember {
  email: string;
  role: "owner" | "admin" | "agent";
  /** An invitation not accepted yet («Invitación pendiente»). */
  pending: boolean;
}

/**
 * Spec 046 FR-B02: one house as staff see it, read-only. Counts and channel names; never a guest's
 * name, an access code, the Wi-Fi password, a stay link or a calendar address.
 */
export interface AccountHouseSheet {
  id: string;
  name: string;
  plan: (typeof PLAN_VALUES)[number];
  photoUrl: string | null;
  /** «distrito, cantón» or the city; the portal adds the country's name («San José, Costa Rica»). */
  zone: string | null;
  /** ISO 3166 code, as the house stores it. */
  country: string | null;
  guide: AccountHouseGuide | null;
  /** The published guide's languages; empty before the first publication. */
  languages: string[];
  lastPublishedAt: string | null;
  missingFacts: number;
  calendars: { channel: string; label: string | null }[];
  upcomingStays: number;
  /** The public house link, only while the guide is published and the link exists. */
  guideUrl: string | null;
}

/** A month's charge as staff see it (spec 034b FR-023). */
export interface AccountCharge {
  id: string;
  month: string;
  totalCents: number;
  state: "scheduled" | "sent" | "declined" | "failed" | "paid" | "waived";
  reason: "card" | "no_card" | null;
  attempts: number;
  nextAttemptOn: string | null;
  reference: string | null;
}

/** When Guidesk starts to charge for plans (spec 034b B1). */
export interface BillingStart {
  firstMonth: string | null;
  setAt: string | null;
  /** The earliest month staff can choose today: its 1st is at least 30 days away. */
  earliestMonth: string;
}

export interface AccountDetail extends AccountListItem {
  /** Every house: active ones first, oldest first, then removed ones. */
  houses: AccountHouse[];
  custom: { aiReplies: number | null };
  /** Volume prices per house per month in USD cents; null is the list price. */
  prices: { proCents: number | null; businessCents: number | null };
  extraPropertyPlan: (typeof PAID_PLAN_VALUES)[number] | null;
  limits: { aiReplies: number };
  totalCents: number;
  topUps: AccountTopUp[];
  planNote: string | null;
  /** Newest charges first. The card's token is never here. */
  billing: { card: { brand: string; last4: string } | null; charges: AccountCharge[] };
  /** When staff last changed plans or their settings; the save sends it back. */
  changedAt: string | null;
  /** Spec 046 FR-A01: owner first, then administrators, invitados and pending invitations. */
  team: AccountTeamMember[];
}

export interface AdminSettings {
  aiHelpMonthlyCap: number;
}

/**
 * Spec 046 FR-C02: «Entrar» on an account. The reason is plain text, 3 to 200 characters; it goes to
 * the admin log, the owner's security log and the owner's email, rendered escaped.
 */
export const supportEntrySchema = z.object({ reason: z.string().trim().min(3).max(200) }).strict();
export type SupportEntryBody = z.infer<typeof supportEntrySchema>;
