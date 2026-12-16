import {
  AI_HELP_CAP_DEFAULT,
  AI_HELP_CAP_MAX,
  BUSINESS_ACCESS_ROLES,
  BUSINESS_ACCESS_STATUSES,
  BUSINESS_CATEGORIES,
  BUSINESS_STATUSES,
  MAX_NETWORK_IMAGE_BYTES,
  NETWORK_IMAGE_TYPES,
  type BusinessHours,
} from "@guidesk/domain";
import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { createdAt, inList, updatedAt } from "./columns.js";
import { property } from "./properties.js";
import { workspace } from "./tenancy.js";

/**
 * The commission network (spec 027, data model §2–§9). Network tables belong to no workspace:
 * staff reach them through `app_is_staff()` policies (research R3); `ai_help_usage` is a tenant
 * table with workspace policies.
 */
// The category, status, role and image-type lists, the photo size and the AI-help cap come from
// @guidesk/domain, which the API and the portal use too; this one belongs to the database only.
const NETWORK_IMAGE_STATUSES = ["uploading", "processing", "ready", "rejected"] as const;

/**
 * Spec 028 FR-007: every two-letter region code the Unicode CLDR names (the ISO 3166-1 countries,
 * plus some reserved and former codes), so a zone's prefix can never read as a country's. Houses
 * outside every zone use their country code as the prefix (ADR-0014 change log).
 */
export const REGION_CODES = [
  "AC",
  "AD",
  "AE",
  "AF",
  "AG",
  "AI",
  "AL",
  "AM",
  "AN",
  "AO",
  "AQ",
  "AR",
  "AS",
  "AT",
  "AU",
  "AW",
  "AX",
  "AZ",
  "BA",
  "BB",
  "BD",
  "BE",
  "BF",
  "BG",
  "BH",
  "BI",
  "BJ",
  "BL",
  "BM",
  "BN",
  "BO",
  "BQ",
  "BR",
  "BS",
  "BT",
  "BU",
  "BV",
  "BW",
  "BY",
  "BZ",
  "CA",
  "CC",
  "CD",
  "CF",
  "CG",
  "CH",
  "CI",
  "CK",
  "CL",
  "CM",
  "CN",
  "CO",
  "CP",
  "CQ",
  "CR",
  "CS",
  "CU",
  "CV",
  "CW",
  "CX",
  "CY",
  "CZ",
  "DD",
  "DE",
  "DG",
  "DJ",
  "DK",
  "DM",
  "DO",
  "DY",
  "DZ",
  "EA",
  "EC",
  "EE",
  "EG",
  "EH",
  "ER",
  "ES",
  "ET",
  "EU",
  "EZ",
  "FI",
  "FJ",
  "FK",
  "FM",
  "FO",
  "FR",
  "FX",
  "GA",
  "GB",
  "GD",
  "GE",
  "GF",
  "GG",
  "GH",
  "GI",
  "GL",
  "GM",
  "GN",
  "GP",
  "GQ",
  "GR",
  "GS",
  "GT",
  "GU",
  "GW",
  "GY",
  "HK",
  "HM",
  "HN",
  "HR",
  "HT",
  "HU",
  "HV",
  "IC",
  "ID",
  "IE",
  "IL",
  "IM",
  "IN",
  "IO",
  "IQ",
  "IR",
  "IS",
  "IT",
  "JE",
  "JM",
  "JO",
  "JP",
  "KE",
  "KG",
  "KH",
  "KI",
  "KM",
  "KN",
  "KP",
  "KR",
  "KW",
  "KY",
  "KZ",
  "LA",
  "LB",
  "LC",
  "LI",
  "LK",
  "LR",
  "LS",
  "LT",
  "LU",
  "LV",
  "LY",
  "MA",
  "MC",
  "MD",
  "ME",
  "MF",
  "MG",
  "MH",
  "MK",
  "ML",
  "MM",
  "MN",
  "MO",
  "MP",
  "MQ",
  "MR",
  "MS",
  "MT",
  "MU",
  "MV",
  "MW",
  "MX",
  "MY",
  "MZ",
  "NA",
  "NC",
  "NE",
  "NF",
  "NG",
  "NH",
  "NI",
  "NL",
  "NO",
  "NP",
  "NR",
  "NU",
  "NZ",
  "OM",
  "PA",
  "PE",
  "PF",
  "PG",
  "PH",
  "PK",
  "PL",
  "PM",
  "PN",
  "PR",
  "PS",
  "PT",
  "PW",
  "PY",
  "QA",
  "QO",
  "RE",
  "RH",
  "RO",
  "RS",
  "RU",
  "RW",
  "SA",
  "SB",
  "SC",
  "SD",
  "SE",
  "SG",
  "SH",
  "SI",
  "SJ",
  "SK",
  "SL",
  "SM",
  "SN",
  "SO",
  "SR",
  "SS",
  "ST",
  "SU",
  "SV",
  "SX",
  "SY",
  "SZ",
  "TA",
  "TC",
  "TD",
  "TF",
  "TG",
  "TH",
  "TJ",
  "TK",
  "TL",
  "TM",
  "TN",
  "TO",
  "TP",
  "TR",
  "TT",
  "TV",
  "TW",
  "TZ",
  "UA",
  "UG",
  "UK",
  "UM",
  "UN",
  "US",
  "UY",
  "UZ",
  "VA",
  "VC",
  "VD",
  "VE",
  "VG",
  "VI",
  "VN",
  "VU",
  "WF",
  "WS",
  "XA",
  "XB",
  "XK",
  "YD",
  "YE",
  "YT",
  "YU",
  "ZA",
  "ZM",
  "ZR",
  "ZW",
  "ZZ",
] as const;

/**
 * A zone (spec 027; spec 028 FR-007, FR-008): a circle around a center. A property or business
 * whose pin falls inside it is in the zone (`zone_for_point`, migration 0050); the nearest center
 * wins where circles overlap. Zones are data: a new zone or radius needs no code change.
 */
export const zone = pgTable(
  "zone",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    /** The Benefits code prefix (`LF`); never a country code. */
    codePrefix: text("code_prefix").notNull(),
    centerLatitude: doublePrecision("center_latitude").notNull(),
    centerLongitude: doublePrecision("center_longitude").notNull(),
    /** Straight-line radius in km. */
    radiusKm: doublePrecision("radius_km").notNull(),
    createdAt: createdAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    unique("zone_slug_uq").on(t.slug),
    unique("zone_code_prefix_uq").on(t.codePrefix),
    check("zone_slug_valid", sql`${t.slug} ~ '^[a-z0-9-]{2,40}$'`),
    check("zone_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 60`),
    check(
      "zone_code_prefix_valid",
      sql`${t.codePrefix} ~ '^[A-Z]{2,3}$' AND ${t.codePrefix} <> ALL (${sql.raw(
        `ARRAY[${REGION_CODES.map((code) => `'${code}'`).join(", ")}]`,
      )}::text[])`,
    ),
    check(
      "zone_center_valid",
      sql`${t.centerLatitude} BETWEEN -90 AND 90 AND ${t.centerLongitude} BETWEEN -180 AND 180`,
    ),
    check("zone_radius_valid", sql`${t.radiusKm} > 0 AND ${t.radiusKm} <= 200`),
  ],
);

export const business = pgTable(
  "business",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Spec 028 FR-008b: set from the pin by the database (`located_zone`), never by staff. */
    zoneId: uuid("zone_id").references(() => zone.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    category: text("category", { enum: BUSINESS_CATEGORIES }).notNull(),
    contractSignedOn: date("contract_signed_on"),
    /** The 026 written address: distrito code, otras señas and postal code (Q16). */
    districtCode: char("district_code", { length: 5 }),
    addressLine1: text("address_line1"),
    postalCode: text("postal_code"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    /** Spec 028 FR-008c: ISO 3166-1 alpha-2; the 027 address is a Costa Rica address. */
    country: char("country", { length: 2 }).notNull().default("CR"),
    hours: jsonb("hours")
      .$type<BusinessHours>()
      .notNull()
      .default(sql`'{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}'::jsonb`),
    instagramUrl: text("instagram_url"),
    tiktokUrl: text("tiktok_url"),
    websiteUrl: text("website_url"),
    bookingEnabled: boolean("booking_enabled").notNull().default(false),
    /** E.164 digits without the plus sign. */
    bookingWhatsapp: text("booking_whatsapp"),
    bookingAsksTime: boolean("booking_asks_time").notNull().default(true),
    bookingAsksParty: boolean("booking_asks_party").notNull().default(true),
    status: text("status", { enum: BUSINESS_STATUSES }).notNull().default("active"),
    statusReason: text("status_reason"),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true }).notNull().defaultNow(),
    revision: integer("revision").notNull().default(0),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // Spec 031b (D1, research R1): made by the demo command; copied at insert, fixed after.
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [
    index("business_zone_status_idx").on(t.zoneId, t.status),
    /** Spec 028 FR-011b: the guest list's bounding box within the house's country. */
    index("business_country_location_idx").on(t.country, t.latitude, t.longitude),
    index("business_status_name_idx").on(t.status, t.name),
    index("business_created_by_idx")
      .on(t.createdBy)
      .where(sql`${t.createdBy} IS NOT NULL`),
    check("business_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 80`),
    check("business_category_valid", inList(t.category, BUSINESS_CATEGORIES)),
    check("business_status_valid", inList(t.status, BUSINESS_STATUSES)),
    check(
      "business_status_reason",
      sql`(${t.status} = 'active' AND ${t.statusReason} IS NULL) OR (${t.status} <> 'active' AND char_length(${t.statusReason}) BETWEEN 1 AND 300)`,
    ),
    check(
      "business_district_valid",
      sql`${t.districtCode} IS NULL OR ${t.districtCode} ~ '^[0-9]{5}$'`,
    ),
    check(
      "business_address_line_length",
      sql`${t.addressLine1} IS NULL OR char_length(${t.addressLine1}) BETWEEN 1 AND 200`,
    ),
    check(
      "business_postal_code_valid",
      sql`${t.postalCode} IS NULL OR ${t.postalCode} ~ '^[0-9]{5}$'`,
    ),
    check("business_pin_pair", sql`(${t.latitude} IS NULL) = (${t.longitude} IS NULL)`),
    check("business_country_valid", sql`${t.country} ~ '^[A-Z]{2}$'`),
    check(
      "business_links_https",
      sql`(${t.instagramUrl} IS NULL OR (${t.instagramUrl} LIKE 'https://%' AND char_length(${t.instagramUrl}) <= 300))
        AND (${t.tiktokUrl} IS NULL OR (${t.tiktokUrl} LIKE 'https://%' AND char_length(${t.tiktokUrl}) <= 300))
        AND (${t.websiteUrl} IS NULL OR (${t.websiteUrl} LIKE 'https://%' AND char_length(${t.websiteUrl}) <= 300))`,
    ),
    check(
      "business_booking_whatsapp_valid",
      sql`${t.bookingWhatsapp} IS NULL OR ${t.bookingWhatsapp} ~ '^[0-9]{8,15}$'`,
    ),
    // A demo business shows bookings with no number: the API refuses them (spec 031b FR-005).
    check(
      "business_booking_enabled",
      sql`NOT ${t.bookingEnabled} OR ${t.demo} OR ${t.bookingWhatsapp} IS NOT NULL`,
    ),
    check("business_demo_no_whatsapp", sql`NOT ${t.demo} OR ${t.bookingWhatsapp} IS NULL`),
    check("business_revision_valid", sql`${t.revision} >= 0`),
  ],
);

/**
 * Offer versions (research R8). A version is never updated, and is deleted only before it starts
 * (trigger in 0046). It ends when the next version starts, so no end is stored.
 */
export const businessOffer = pgTable(
  "business_offer",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    guestDiscountBp: integer("guest_discount_bp").notNull(),
    guideskCommissionBp: integer("guidesk_commission_bp").notNull(),
    hostCommissionBp: integer("host_commission_bp").notNull(),
    conditionEs: text("condition_es").notNull(),
    conditionEn: text("condition_en"),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("business_offer_start_uq").on(t.businessId, t.validFrom),
    index("business_offer_created_by_idx")
      .on(t.createdBy)
      .where(sql`${t.createdBy} IS NOT NULL`),
    check("business_offer_discount_range", sql`${t.guestDiscountBp} BETWEEN 1 AND 10000`),
    check(
      "business_offer_commissions_range",
      sql`${t.guideskCommissionBp} >= 0 AND ${t.hostCommissionBp} >= 0 AND ${t.guideskCommissionBp} + ${t.hostCommissionBp} BETWEEN 1 AND 5000`,
    ),
    check("business_offer_condition_es", sql`char_length(${t.conditionEs}) BETWEEN 1 AND 300`),
    check(
      "business_offer_condition_en",
      sql`${t.conditionEn} IS NULL OR char_length(${t.conditionEn}) BETWEEN 1 AND 300`,
    ),
  ],
);

/** Provider panel accesses; pending until spec 029 opens the panel (research R12). */
export const businessAccess = pgTable(
  "business_access",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => business.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: BUSINESS_ACCESS_ROLES }).notNull(),
    status: text("status", { enum: BUSINESS_ACCESS_STATUSES }).notNull().default("pending"),
    /** Spec 029: the first panel visit after staff added the email. */
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    /** Stamped by the panel at most once an hour (A2 shows it). */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    /** When «Empezar a validar» was tapped; the welcome shows until then. */
    welcomedAt: timestamp("welcomed_at", { withTimezone: true }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("business_access_email_uq").on(t.businessId, t.email),
    index("business_access_email_idx").on(t.email),
    index("business_access_created_by_idx")
      .on(t.createdBy)
      .where(sql`${t.createdBy} IS NOT NULL`),
    check("business_access_role_valid", inList(t.role, BUSINESS_ACCESS_ROLES)),
    check("business_access_status_valid", inList(t.status, BUSINESS_ACCESS_STATUSES)),
    check(
      "business_access_removed_at",
      sql`(${t.status} = 'removed') = (${t.removedAt} IS NOT NULL)`,
    ),
    check(
      "business_access_activated_at",
      sql`${t.status} <> 'active' OR ${t.activatedAt} IS NOT NULL`,
    ),
    check(
      "business_access_email_valid",
      sql`char_length(${t.email}) <= 254 AND ${t.email} = lower(btrim(${t.email})) AND position('@' in ${t.email}) > 1`,
    ),
  ],
);

/** Staff uploads for businesses and souvenirs (research R11). */
export const networkImage = pgTable(
  "network_image",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id").references(() => business.id, { onDelete: "cascade" }),
    position: integer("position"),
    status: text("status", { enum: NETWORK_IMAGE_STATUSES }).notNull().default("uploading"),
    /** `uploads/{NETWORK_SCOPE_ID}/{id}` in the uploads bucket (research R11). */
    uploadKey: text("upload_key").notNull(),
    /** `media/{NETWORK_SCOPE_ID}/{id}/` in the media bucket. */
    objectPrefix: text("object_prefix").notNull(),
    declaredType: text("declared_type", { enum: NETWORK_IMAGE_TYPES }).notNull(),
    declaredSize: integer("declared_size").notNull(),
    variants: jsonb("variants")
      .$type<
        Record<
          string,
          { key: string; bytes: number; contentType?: string; width?: number; height?: number }
        >
      >()
      .notNull()
      .default(sql`'{}'::jsonb`),
    width: integer("width"),
    height: integer("height"),
    rejectReason: text("reject_reason"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("network_image_prefix_uq").on(t.objectPrefix),
    uniqueIndex("network_image_position_uq").on(t.businessId, t.position),
    index("network_image_created_by_idx")
      .on(t.createdBy)
      .where(sql`${t.createdBy} IS NOT NULL`),
    check("network_image_status_valid", inList(t.status, NETWORK_IMAGE_STATUSES)),
    check("network_image_type_valid", inList(t.declaredType, NETWORK_IMAGE_TYPES)),
    check(
      "network_image_size_valid",
      sql`${t.declaredSize} BETWEEN 1 AND ${sql.raw(String(MAX_NETWORK_IMAGE_BYTES))}`,
    ),
    check(
      "network_image_position_valid",
      sql`(${t.businessId} IS NULL AND ${t.position} IS NULL) OR (${t.businessId} IS NOT NULL AND ${t.position} BETWEEN 0 AND 5)`,
    ),
  ],
);

export const souvenir = pgTable(
  "souvenir",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => business.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    points: integer("points").notNull(),
    /** What Guidesk pays the shop, in whole colones. */
    costCrc: integer("cost_crc").notNull(),
    active: boolean("active").notNull().default(true),
    imageId: uuid("image_id").references((): AnyPgColumn => networkImage.id, {
      onDelete: "set null",
    }),
    revision: integer("revision").notNull().default(0),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("souvenir_shop_idx").on(t.shopId, t.active),
    // One souvenir per image: replacing one's photo deletes the image (spec 027 review D-02).
    uniqueIndex("souvenir_image_uq")
      .on(t.imageId)
      .where(sql`${t.imageId} IS NOT NULL`),
    index("souvenir_created_by_idx")
      .on(t.createdBy)
      .where(sql`${t.createdBy} IS NOT NULL`),
    check("souvenir_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 80`),
    check("souvenir_points_range", sql`${t.points} BETWEEN 1 AND 100000`),
    check("souvenir_cost_range", sql`${t.costCrc} BETWEEN 1 AND 1000000`),
    check("souvenir_revision_valid", sql`${t.revision} >= 0`),
  ],
);

/** The network's settings: one row (id 1), seeded in 0046. */
export const networkSetting = pgTable(
  "network_setting",
  {
    id: smallint("id").primaryKey(),
    aiHelpMonthlyCap: integer("ai_help_monthly_cap").notNull().default(AI_HELP_CAP_DEFAULT),
    /** Spec 034b B1: the first month whose plans are charged (`YYYY-MM`); null charges nothing. */
    billingFirstMonth: char("billing_first_month", { length: 7 }),
    billingSetAt: timestamp("billing_set_at", { withTimezone: true }),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("network_setting_single_row", sql`${t.id} = 1`),
    check(
      "network_setting_billing_month",
      sql`(${t.billingFirstMonth} IS NULL OR ${t.billingFirstMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
        AND (${t.billingFirstMonth} IS NULL OR ${t.billingSetAt} IS NOT NULL)`,
    ),
    check(
      "network_setting_ai_help_cap",
      sql`${t.aiHelpMonthlyCap} BETWEEN 1 AND ${sql.raw(String(AI_HELP_CAP_MAX))}`,
    ),
  ],
);

/** AI-help actions per property and month (research R13). A tenant table. */
export const aiHelpUsage = pgTable(
  "ai_help_usage",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
    /** The first day of the month (Costa Rica, `monthBounds`; spec 035 FR-037). */
    month: date("month").notNull(),
    used: integer("used").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.propertyId, t.month] }),
    index("ai_help_usage_workspace_idx").on(t.workspaceId, t.month),
    check("ai_help_usage_used_valid", sql`${t.used} >= 0`),
  ],
);
