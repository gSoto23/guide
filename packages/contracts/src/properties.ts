import { z } from "zod";
import { contentItemInputSchema } from "./listing-content.js";
import { PLAN_VALUES } from "./plans.js";
import {
  GUIDE_LANGUAGE_VALUES,
  PROPERTY_SOURCE_VALUES,
  REQUIRED_FACT_VALUES,
  SETUP_STATUS_VALUES,
  START_OPTION_VALUES,
} from "./values.js";

/** Contracts for properties (feature 002 contracts/http-api.md, data model §1). */
export const guideLanguageSchema = z.enum(GUIDE_LANGUAGE_VALUES);
export const setupStatusSchema = z.enum(SETUP_STATUS_VALUES);
export const propertySourceSchema = z.enum(PROPERTY_SOURCE_VALUES);
export const requiredFactSchema = z.enum(REQUIRED_FACT_VALUES);

/** `HH:MM`, 24-hour, read in the property's time zone (FR-005). */
export const timeOfDaySchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
export const countryCodeSchema = z.string().regex(/^[A-Z]{2}$/, "Use an ISO 3166-1 alpha-2 code");
/** An IANA zone name; the API also checks that the runtime knows it. */
export const timeZoneSchema = z.string().regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){1,2}$|^UTC$/);

/** Spec 026: a map pin. */
export const pinSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .strict();
export type Pin = z.infer<typeof pinSchema>;
/** Spec 026: a Costa Rica distrito's 5-digit territorial code. */
export const districtCodeSchema = z.string().regex(/^\d{5}$/);

const guideLanguagesSchema = z
  .array(guideLanguageSchema)
  .min(1)
  .max(2)
  .refine((languages) => new Set(languages).size === languages.length, "Languages repeat");

/** Optional text: blank becomes null, so clearing a field works from any form. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value));

/**
 * Like `optionalText`, but the limit counts characters as PostgreSQL's `char_length` does (code
 * points: an emoji is one), so the form's counter, the API and the database agree (spec 026).
 */
const optionalChars = (max: number) =>
  z
    .string()
    .trim()
    .refine((value) => [...value].length <= max, `Too long: at most ${max} characters`)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value));

/** Every core fact (FR-001), each optional, for edits. */
export const coreFactsPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    addressLine1: optionalText(200),
    addressUnit: optionalText(100),
    city: optionalText(120),
    region: optionalText(120),
    postalCode: optionalText(20),
    country: countryCodeSchema.nullable(),
    timeZone: timeZoneSchema.nullable(),
    checkInTime: timeOfDaySchema.nullable(),
    checkoutTime: timeOfDaySchema.nullable(),
    maxGuests: z.number().int().min(1).max(50).nullable(),
    guideLanguages: guideLanguagesSchema,
    /** Spec 026: a Costa Rica distrito; the API writes its cantón, provincia and postal code. */
    districtCode: districtCodeSchema.nullable(),
  })
  .partial()
  .strict();

/** PATCH /properties/{id}: at least one fact (FR-005). */
export const updatePropertySchema = coreFactsPatchSchema.refine(
  (body) => Object.keys(body).length > 0,
  "Change at least one fact",
);
export type UpdatePropertyBody = z.infer<typeof updatePropertySchema>;

/** The confirmation step requires every required fact (FR-001, FR-004). */
export const createPropertySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    addressLine1: z.string().trim().min(1).max(200),
    addressUnit: optionalText(100),
    city: z.string().trim().min(1).max(120),
    region: optionalText(120),
    postalCode: optionalText(20),
    country: countryCodeSchema,
    timeZone: timeZoneSchema,
    checkInTime: timeOfDaySchema,
    checkoutTime: timeOfDaySchema,
    maxGuests: z.number().int().min(1).max(50),
    guideLanguages: guideLanguagesSchema,
    source: z.enum(["manual", "listing_text"]).default("manual"),
    /** Listing text: the extraction whose items were accepted (US2). */
    extractionRequestId: z.uuid().optional(),
    contentItems: z.array(contentItemInputSchema).max(4).optional(),
    /** Spec 026: a Costa Rica distrito (the API writes the official cantón and provincia). */
    districtCode: districtCodeSchema.optional(),
    /** Spec 028 FR-008a: every new house has its pin, in every country. */
    pin: pinSchema,
    /**
     * Spec 034b FR-007: the plan the account's owner picked, with a card on file. Without it the
     * house is Free while there is room, then on the account's plan for extra houses.
     */
    plan: z.enum(PLAN_VALUES).optional(),
  })
  .strict()
  .refine((body) => !body.districtCode || body.country === "CR", {
    message: "A distrito needs country CR",
    path: ["districtCode"],
  })
  .refine((body) => body.source !== "listing_text" || body.extractionRequestId, {
    message: "extractionRequestId is required for listing text",
    path: ["extractionRequestId"],
  });
export type CreatePropertyBody = z.infer<typeof createPropertySchema>;

export const listPropertiesQuerySchema = z
  .object({
    query: z.string().trim().max(120).optional(),
    cursor: z.string().max(200).optional(),
    /** Removed properties are listed only for owners and admins. */
    status: z.enum(["active", "removed"]).default("active"),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListPropertiesQuery = z.infer<typeof listPropertiesQuerySchema>;

/** Calendar status in the list (FR-006): no feed, all feeds working, or one failing. */
export const calendarStatusSchema = z.enum(["none", "ok", "failing"]);

/** Feature 016: a property's cover photo for members (signed URLs, valid for 15 minutes). */
export const propertyCoverSchema = z.object({
  mediaId: z.uuid(),
  url: z.string(),
  smallUrl: z.string().nullable(),
  alt: z.string(),
});
export type PropertyCover = z.infer<typeof propertyCoverSchema>;

/** Feature 016: set (a ready image of this workspace) or remove (`null`) the cover. */
export const setCoverSchema = z
  .object({
    mediaId: z.uuid().nullable(),
    alt: z.string().trim().min(1).max(160).optional(),
  })
  .strict();
export type SetCoverBody = z.infer<typeof setCoverSchema>;

export const propertySummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  setupStatus: setupStatusSchema,
  missingFacts: z.array(requiredFactSchema),
  source: propertySourceSchema,
  calendarStatus: calendarStatusSchema,
  status: z.enum(["active", "removed"]),
  createdAt: z.iso.datetime(),
  /** When a removed property is deleted permanently (FR-045); null while active. */
  purgeAfter: z.iso.datetime().nullable(),
  /** Feature 003 (FR-053): the guide's status and completeness, for the list. */
  guide: z
    .object({
      status: z.enum(["draft", "published", "unpublished"]),
      hasUnpublishedChanges: z.boolean(),
      completeness: z.int().min(0).max(100),
    })
    .nullable()
    .optional(),
  /** Feature 016: the cover photo, when one is set and ready. */
  cover: propertyCoverSchema.nullable().optional(),
  /**
   * Spec 032a (FR-008): where the house is, for the list: «distrito, cantón» from a Costa Rica
   * district code, else the city; null when neither is known.
   */
  zone: z.string().nullable().optional(),
});
export type PropertySummary = z.infer<typeof propertySummarySchema>;

export const propertyListSchema = z.object({
  items: z.array(propertySummarySchema),
  nextCursor: z.string().nullable(),
});
export type PropertyList = z.infer<typeof propertyListSchema>;

export const propertyDetailSchema = propertySummarySchema.extend({
  addressLine1: z.string().nullable(),
  addressUnit: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string().nullable(),
  timeZone: z.string().nullable(),
  checkInTime: z.string().nullable(),
  checkoutTime: z.string().nullable(),
  maxGuests: z.number().int().nullable(),
  guideLanguages: z.array(guideLanguageSchema),
  editedFacts: z.array(z.string()),
  /** Spec 026: the Costa Rica distrito and the map pin, when set. */
  districtCode: z.string().nullable(),
  pin: pinSchema.nullable(),
  updatedAt: z.iso.datetime(),
  counts: z.object({
    stays: z.number().int(),
    /** Null for agents, who get no feed details. */
    feeds: z.number().int().nullable(),
  }),
});
export type PropertyDetail = z.infer<typeof propertyDetailSchema>;

export const propertyLimitsSchema = z.object({
  /**
   * Spec 034a: the Free houses an account may hold (2), or null when new houses can go on the
   * account's plan for extra houses; `used` is the active Free houses.
   */
  limit: z.number().int().nullable(),
  used: z.number().int(),
  /**
   * Spec 034b FR-007: the caller is the owner and has a card, so they pick the plan of a house they
   * create one at a time, whatever `limit` says; a file of houses keeps to `limit`.
   */
  choosePlan: z.boolean(),
  extractionLimit: z.number().int(),
  extractionsUsedToday: z.number().int(),
  /**
   * Spec 046 FR-C17: for Guidesk support only, the plan a new house gets and its price per month in
   * USD cents, or null when the account can't add one.
   */
  nextHouse: z
    .object({ plan: z.enum(PLAN_VALUES), priceCents: z.number().int() })
    .nullable()
    .optional(),
});
export type PropertyLimits = z.infer<typeof propertyLimitsSchema>;

export const startOptionsSchema = z.object({
  options: z.array(z.object({ option: z.enum(START_OPTION_VALUES), recommended: z.boolean() })),
  screenshotsEnabled: z.boolean(),
});
export type StartOptions = z.infer<typeof startOptionsSchema>;

export const addressCheckQuerySchema = z
  .object({
    line1: z.string().trim().min(1).max(200),
    unit: z.string().trim().max(100).optional(),
    city: z.string().trim().min(1).max(120),
    country: countryCodeSchema,
  })
  .strict();
export type AddressCheckQuery = z.infer<typeof addressCheckQuerySchema>;

export const addressCheckSchema = z.object({
  matches: z.array(z.object({ propertyId: z.uuid(), name: z.string() })),
});
export type AddressCheck = z.infer<typeof addressCheckSchema>;

export const confirmPropertiesSchema = z
  .object({ propertyIds: z.array(z.uuid()).min(1).max(500) })
  .strict();
export type ConfirmPropertiesBody = z.infer<typeof confirmPropertiesSchema>;

export const confirmPropertiesResultSchema = z.object({
  ready: z.array(z.uuid()),
  needsDetails: z.array(
    z.object({ propertyId: z.uuid(), missingFacts: z.array(requiredFactSchema) }),
  ),
});
export type ConfirmPropertiesResult = z.infer<typeof confirmPropertiesResultSchema>;

// --- Remove and restore (US6, FR-044, FR-045) ---

/** `DELETE /properties/{id}?dryRun=true` lists the upcoming stays without removing anything. */
export const removePropertyQuerySchema = z
  .object({ dryRun: z.enum(["true", "false"]).default("false") })
  .strict();

/** The name typed to confirm (FR-044); not needed for a dry run. */
export const removePropertySchema = z
  .object({ typedName: z.string().max(200).optional() })
  .strict()
  .optional();
export type RemovePropertyBody = z.infer<typeof removePropertySchema>;

export const propertyRemovalSchema = z.object({
  removed: z.boolean(),
  /** When the property is deleted permanently; null for a dry run. */
  purgeAfter: z.iso.datetime().nullable(),
  /** Stays with checkout from today, to warn about before removing (FR-044). */
  upcomingStays: z.array(
    z.object({ checkInDate: z.iso.date(), checkoutDate: z.iso.date(), channel: z.string() }),
  ),
});
export type PropertyRemoval = z.infer<typeof propertyRemovalSchema>;

// Spec 026: house data («Editar datos de la casa», contracts/api.md) --------------------------

export const ACCESS_METHOD_VALUES = [
  "keybox",
  "gate",
  "gate_keybox",
  "in_person",
  "reception",
] as const;
export type AccessMethod = (typeof ACCESS_METHOD_VALUES)[number];

const lockedCode = z.string().trim().min(1).max(200);

export const houseDataPutSchema = z
  .object({
    /** The `version` read with the house data, for optimistic saves. */
    version: z.string().min(1).max(40),
    checkInTime: timeOfDaySchema.nullable(),
    checkoutTime: timeOfDaySchema.nullable(),
    wifi: z
      .object({
        network: optionalText(64),
        /** Omitted keeps the password; `value` null deletes it. */
        password: z
          .object({ value: lockedCode.nullable().optional(), public: z.boolean() })
          .strict()
          .optional(),
      })
      .strict(),
    accessMethod: z.enum(ACCESS_METHOD_VALUES).nullable(),
    /** Write-only: omitted keeps the code, null deletes it. */
    gateCode: lockedCode.nullable().optional(),
    lockboxCode: lockedCode.nullable().optional(),
    /** Omitted keeps the note; null deletes it. */
    checkInNote: optionalChars(200),
    address: z
      .object({
        country: countryCodeSchema.nullable(),
        districtCode: districtCodeSchema.nullable(),
        line1: optionalText(200),
        unit: optionalText(100),
        city: optionalText(120),
        region: optionalText(120),
        postalCode: optionalText(20),
      })
      .strict()
      .refine((address) => !address.districtCode || address.country === "CR", {
        message: "A distrito needs country CR",
        path: ["districtCode"],
      }),
    /** Spec 028 FR-008a: saving the house data needs its pin. */
    pin: pinSchema,
    healthCenter: z
      .object({
        name: z.string().trim().min(1).max(80),
        /** Any common format; the API stores digits (8–15). */
        phone: optionalText(40),
        hours: optionalText(80),
        pin: pinSchema.nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type HouseDataPutBody = z.infer<typeof houseDataPutSchema>;

/** `GET /workspaces/:ws/properties/:id/house`. Never carries a code value. */
export interface HouseData {
  checkInTime: string | null;
  checkoutTime: string | null;
  timeZone: string | null;
  wifi: {
    network: string | null;
    password: { fieldId: string; set: boolean; public: boolean } | null;
  };
  accessMethod: AccessMethod | null;
  codes: {
    gate: { fieldId: string; set: boolean } | null;
    lockbox: { fieldId: string; set: boolean } | null;
  };
  /** Codes the method needs that are not saved. */
  missingCodes: ("gate" | "lockbox")[];
  /** Null for Guidesk support, which sees `checkInNoteSet` only (spec 046 FR-C15). */
  checkInNote: string | null;
  checkInNoteSet: boolean;
  address: {
    country: string | null;
    districtCode: string | null;
    line1: string | null;
    unit: string | null;
    city: string | null;
    region: string | null;
    postalCode: string | null;
    printed: string | null;
    copyLine: string | null;
  };
  pin: Pin | null;
  healthCenter: {
    name: string;
    phone: string | null;
    hours: string | null;
    pin: Pin | null;
  } | null;
  /** Spec 039: the house holds the public example stay, so anyone can see its locked values. */
  publicExample: boolean;
  /**
   * Spec 044 FR-B07: empty slots with protected fields of their kind saved outside the slots, and
   * how many. With one, «Usarlo en la llegada» puts it in the slot (the server picks it; ids never
   * travel); with several, the page links to «Campos protegidos».
   */
  savedCodes: { slot: HouseCodeSlot; count: number }[];
  version: string;
}

/** The PUT response: the saved house data and the note's code warning (FR-019). */
export interface HouseDataSaved extends HouseData {
  warnings: { noteHasCode: boolean };
}

/** Spec 044 FR-B05: the house's designated code fields; a door code has none. */
export const HOUSE_CODE_SLOT_VALUES = ["gate_code", "lockbox_code", "wifi_password"] as const;
export type HouseCodeSlot = (typeof HOUSE_CODE_SLOT_VALUES)[number];

/**
 * `POST …/house/code` (spec 044 FR-B05): the interview writes one designated code, or the Wi-Fi
 * network with its password. The slot is named, never a field id; a slot that holds a field is
 * updated, an empty one gets a new field.
 */
export const houseCodeSchema = z.discriminatedUnion("slot", [
  z.object({ slot: z.enum(["gate_code", "lockbox_code"]), value: lockedCode }).strict(),
  z
    .object({
      slot: z.literal("wifi_password"),
      /** Omitted keeps the saved password, when there is one. */
      value: lockedCode.optional(),
      network: z.string().trim().min(1).max(64),
    })
    .strict(),
]);
export type HouseCodeBody = z.infer<typeof houseCodeSchema>;

/** `POST …/house/code/saved` (spec 044 FR-B07, «Usarlo en la llegada»): the slot only. */
export const houseSavedCodeSchema = z.object({ slot: z.enum(HOUSE_CODE_SLOT_VALUES) }).strict();
export type HouseSavedCodeBody = z.infer<typeof houseSavedCodeSchema>;

/** What a designated code write changed. Never the value. */
export interface HouseCodeSaved {
  slot: HouseCodeSlot;
  accessMethod: AccessMethod | null;
  warnings: { noteHasCode: boolean };
}
