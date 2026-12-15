/**
 * Properties, their listing content, and restricted values (feature 002 data model §1). RLS
 * policies, grants, and triggers live in migration 0017.
 */
import { sql } from "drizzle-orm";
import {
  char,
  check,
  doublePrecision,
  index,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";
import { bytea, createdAt, inList, updatedAt } from "./columns.js";
import { GUIDE_LANGUAGES } from "./enums.js";
import { extractionRequest } from "./extractions.js";
import { mediaObject } from "./guides.js";
import { zone } from "./network.js";
import { workspaceDataKey } from "./keys.js";
import { PLAN_VALUES, workspace } from "./tenancy.js";

export const PROPERTY_SETUP_STATUSES = ["needs_details", "to_confirm", "ready"] as const;
export const PROPERTY_SOURCES = ["manual", "listing_text", "csv"] as const;
export const PROPERTY_STATUSES = ["active", "removed"] as const;
/** Spec 026: how guests get in (FR-017). */
export const PROPERTY_ACCESS_METHODS = [
  "keybox",
  "gate",
  "gate_keybox",
  "in_person",
  "reception",
] as const;
export { GUIDE_LANGUAGES };

export const property = pgTable(
  "property",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    addressLine1: text("address_line1"),
    addressUnit: text("address_unit"),
    city: text("city"),
    region: text("region"),
    postalCode: text("postal_code"),
    /** ISO 3166-1 alpha-2. */
    country: char("country", { length: 2 }),
    /** Normalized line 1 + unit + city + country, for the duplicate-address warning (FR-007). */
    addressKey: text("address_key"),
    /** IANA zone (FR-002). */
    timeZone: text("time_zone"),
    checkInTime: time("check_in_time"),
    checkoutTime: time("checkout_time"),
    maxGuests: smallint("max_guests"),
    guideLanguages: text("guide_languages", { enum: GUIDE_LANGUAGES }).array().notNull(),
    setupStatus: text("setup_status", { enum: PROPERTY_SETUP_STATUSES }).notNull(),
    missingFacts: text("missing_facts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Facts the host changed after a CSV import (FR-033). */
    editedFacts: text("edited_facts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    source: text("source", { enum: PROPERTY_SOURCES }).notNull(),
    /** Feature 016: the cover photo (a ready image of this workspace) and its description. */
    coverMediaId: uuid("cover_media_id").references((): AnyPgColumn => mediaObject.id, {
      onDelete: "set null",
    }),
    coverAlt: text("cover_alt"),
    /**
     * Spec 026 house data (data model, migration 0043). For a Costa Rica house `district_code` is
     * the 5-digit territorial code; `city` and `region` then hold the cantón and provincia names
     * and `address_line1` holds otras señas.
     */
    accessMethod: text("access_method", { enum: PROPERTY_ACCESS_METHODS }),
    checkInNote: text("check_in_note"),
    wifiNetwork: text("wifi_network"),
    districtCode: char("district_code", { length: 5 }),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    /**
     * Spec 028 FR-008: the zone whose circle contains the pin, set by the database
     * (`located_zone`, migration 0050) and recomputed when a zone's circle changes.
     */
    zoneId: uuid("zone_id").references((): AnyPgColumn => zone.id, { onDelete: "set null" }),
    healthCenterName: text("health_center_name"),
    healthCenterPhone: text("health_center_phone"),
    healthCenterHours: text("health_center_hours"),
    healthCenterLatitude: doublePrecision("health_center_latitude"),
    healthCenterLongitude: doublePrecision("health_center_longitude"),
    /** The locked values the check-in card shows (research R1, R2); same property, matching kind. */
    gateCodeFieldId: uuid("gate_code_field_id").references((): AnyPgColumn => restrictedValue.id, {
      onDelete: "set null",
    }),
    lockboxCodeFieldId: uuid("lockbox_code_field_id").references(
      (): AnyPgColumn => restrictedValue.id,
      { onDelete: "set null" },
    ),
    wifiPasswordFieldId: uuid("wifi_password_field_id").references(
      (): AnyPgColumn => restrictedValue.id,
      { onDelete: "set null" },
    ),
    status: text("status", { enum: PROPERTY_STATUSES }).notNull().default("active"),
    /** Spec 034a: the house's plan; only staff and system code change it (property_plan_guard). */
    plan: text("plan", { enum: PLAN_VALUES }).notNull().default("free"),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: text("removed_by").references(() => user.id, { onDelete: "set null" }),
    purgeAfter: timestamp("purge_after", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("property_workspace_status_idx").on(t.workspaceId, t.status, t.createdAt),
    index("property_workspace_plan_idx")
      .on(t.workspaceId, t.plan)
      .where(sql`${t.status} = 'active'`),
    index("property_address_key_idx").on(t.workspaceId, t.addressKey),
    index("property_zone_idx")
      .on(t.zoneId)
      .where(sql`${t.zoneId} IS NOT NULL`),
    index("property_purge_idx")
      .on(t.purgeAfter)
      .where(sql`${t.status} = 'removed'`),
    check("property_name_length", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
    check(
      "property_cover_alt_length",
      sql`${t.coverAlt} IS NULL OR char_length(${t.coverAlt}) BETWEEN 1 AND 160`,
    ),
    check(
      "property_address_line1_length",
      sql`${t.addressLine1} IS NULL OR char_length(${t.addressLine1}) BETWEEN 1 AND 200`,
    ),
    check(
      "property_address_parts_length",
      sql`(${t.addressUnit} IS NULL OR char_length(${t.addressUnit}) <= 100)
        AND (${t.region} IS NULL OR char_length(${t.region}) <= 120)
        AND (${t.postalCode} IS NULL OR char_length(${t.postalCode}) <= 20)`,
    ),
    check(
      "property_city_length",
      sql`${t.city} IS NULL OR char_length(${t.city}) BETWEEN 1 AND 120`,
    ),
    check("property_country_valid", sql`${t.country} IS NULL OR ${t.country} ~ '^[A-Z]{2}$'`),
    check("property_access_method_valid", inList(t.accessMethod, PROPERTY_ACCESS_METHODS)),
    check(
      "property_check_in_note_length",
      sql`${t.checkInNote} IS NULL OR char_length(${t.checkInNote}) BETWEEN 1 AND 200`,
    ),
    check(
      "property_wifi_network_length",
      sql`${t.wifiNetwork} IS NULL OR char_length(${t.wifiNetwork}) BETWEEN 1 AND 64`,
    ),
    check(
      "property_district_code_valid",
      sql`${t.districtCode} IS NULL
        OR (${t.districtCode} ~ '^[0-9]{5}$' AND coalesce(${t.country}, '') = 'CR')`,
    ),
    check(
      "property_pin_valid",
      sql`(${t.latitude} IS NULL) = (${t.longitude} IS NULL)
        AND coalesce(${t.latitude} BETWEEN -90 AND 90 AND ${t.longitude} BETWEEN -180 AND 180, true)`,
    ),
    check(
      "property_health_center_valid",
      sql`(${t.healthCenterName} IS NULL OR char_length(${t.healthCenterName}) BETWEEN 1 AND 80)
        AND (${t.healthCenterPhone} IS NULL OR ${t.healthCenterPhone} ~ '^[0-9]{8,15}$')
        AND (${t.healthCenterHours} IS NULL OR char_length(${t.healthCenterHours}) BETWEEN 1 AND 80)
        AND (${t.healthCenterName} IS NOT NULL OR (${t.healthCenterPhone} IS NULL
          AND ${t.healthCenterHours} IS NULL AND ${t.healthCenterLatitude} IS NULL))`,
    ),
    check(
      "property_health_center_pin_valid",
      sql`(${t.healthCenterLatitude} IS NULL) = (${t.healthCenterLongitude} IS NULL)
        AND coalesce(${t.healthCenterLatitude} BETWEEN -90 AND 90
          AND ${t.healthCenterLongitude} BETWEEN -180 AND 180, true)`,
    ),
    check(
      "property_max_guests_range",
      sql`${t.maxGuests} IS NULL OR ${t.maxGuests} BETWEEN 1 AND 50`,
    ),
    check(
      "property_guide_languages_valid",
      sql`cardinality(${t.guideLanguages}) >= 1 AND ${t.guideLanguages} <@ ARRAY['es', 'en']::text[]`,
    ),
    check("property_setup_status_valid", inList(t.setupStatus, PROPERTY_SETUP_STATUSES)),
    check("property_source_valid", inList(t.source, PROPERTY_SOURCES)),
    check("property_status_valid", inList(t.status, PROPERTY_STATUSES)),
    check("property_plan_valid", inList(t.plan, PLAN_VALUES)),
    check(
      "property_removed_fields",
      sql`(${t.status} = 'active' AND ${t.removedAt} IS NULL AND ${t.purgeAfter} IS NULL)
        OR (${t.status} = 'removed' AND ${t.removedAt} IS NOT NULL AND ${t.purgeAfter} IS NOT NULL)`,
    ),
  ],
);

export const LISTING_CONTENT_KINDS = ["title", "description", "house_rules", "amenities"] as const;
export const LISTING_CONTENT_SOURCES = ["listing_text", "screenshot"] as const;
export const REVIEW_STATES = ["unreviewed", "edited", "approved"] as const;

export const listingContent = pgTable(
  "listing_content",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: LISTING_CONTENT_KINDS }).notNull(),
    body: text("body"),
    /** Amenities, one per item. */
    items: text("items").array(),
    /** BCP 47 tag detected at extraction; content keeps its language (FR-019). */
    language: text("language"),
    source: text("source", { enum: LISTING_CONTENT_SOURCES }).notNull(),
    reviewState: text("review_state", { enum: REVIEW_STATES }).notNull().default("unreviewed"),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    extractionRequestId: uuid("extraction_request_id").references(
      (): AnyPgColumn => extractionRequest.id,
      { onDelete: "set null" },
    ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("listing_content_property_kind_uq").on(t.propertyId, t.kind),
    index("listing_content_workspace_idx").on(t.workspaceId),
    check("listing_content_kind_valid", inList(t.kind, LISTING_CONTENT_KINDS)),
    check("listing_content_body_length", sql`${t.body} IS NULL OR char_length(${t.body}) <= 20000`),
    check("listing_content_items_count", sql`${t.items} IS NULL OR cardinality(${t.items}) <= 200`),
    check(
      "listing_content_language_length",
      sql`${t.language} IS NULL OR char_length(${t.language}) <= 35`,
    ),
    check("listing_content_source_valid", inList(t.source, LISTING_CONTENT_SOURCES)),
    check("listing_content_review_state_valid", inList(t.reviewState, REVIEW_STATES)),
  ],
);

export const RESTRICTED_VALUE_KINDS = [
  "door_code",
  "gate_code",
  "lockbox_code",
  "alarm_code",
  "wifi_password",
  "other",
] as const;

/** Where a locked field came from: the host, or a copy (its label, without the value). */
export const RESTRICTED_VALUE_SOURCES = ["host", "copy"] as const;
/** Section kinds a locked field can be listed in (feature 003 data model §2). */
export const LOCKED_FIELD_SECTION_KINDS = [
  "arrival",
  "wifi",
  "house_rules",
  "appliances",
  "amenities",
  "parking",
  "local_recommendations",
  "emergency",
  "checkout",
] as const;

/**
 * Restricted values: the guide's locked fields (feature 003 data model §2). The value columns are never selectable from a request; reveals go
 * through the API's reveal service (feature 003 research R4).
 */
export const restrictedValue = pgTable(
  "restricted_value",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: RESTRICTED_VALUE_KINDS }).notNull(),
    label: text("label").notNull(),
    /** Null means "not set". */
    valueCiphertext: bytea("value_ciphertext"),
    dataKeyId: uuid("data_key_id").references(() => workspaceDataKey.id),
    /** A Wi-Fi password the host made public (feature 003 FR-021); then the ciphertext is null. */
    publicValue: text("public_value"),
    source: text("source", { enum: RESTRICTED_VALUE_SOURCES }).notNull(),
    sectionKind: text("section_kind", { enum: LOCKED_FIELD_SECTION_KINDS })
      .notNull()
      .default("arrival"),
    valueSetAt: timestamp("value_set_at", { withTimezone: true }),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("restricted_value_property_idx").on(t.propertyId),
    index("restricted_value_workspace_idx").on(t.workspaceId),
    check("restricted_value_kind_valid", inList(t.kind, RESTRICTED_VALUE_KINDS)),
    check("restricted_value_label_length", sql`char_length(${t.label}) BETWEEN 1 AND 80`),
    check("restricted_value_source_valid", inList(t.source, RESTRICTED_VALUE_SOURCES)),
    check("restricted_value_section_kind_valid", inList(t.sectionKind, LOCKED_FIELD_SECTION_KINDS)),
    check(
      "restricted_value_key_with_value",
      sql`(${t.valueCiphertext} IS NULL) = (${t.dataKeyId} IS NULL)`,
    ),
    check(
      "restricted_value_public_or_secret",
      sql`${t.publicValue} IS NULL OR ${t.valueCiphertext} IS NULL`,
    ),
    check(
      "restricted_value_public_wifi_only",
      sql`${t.publicValue} IS NULL OR (${t.kind} = 'wifi_password' AND char_length(${t.publicValue}) BETWEEN 1 AND 200)`,
    ),
  ],
);
