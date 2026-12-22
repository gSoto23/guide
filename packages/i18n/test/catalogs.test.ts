import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { messageAt } from "../src/index.js";

type Catalog = Record<string, unknown>;

function load(locale: string): Catalog {
  // Feature 014: the public pages' catalogs sit outside messages/, which next-intl precompiles.
  const file = locale.startsWith("public.")
    ? `../public/${locale.slice("public.".length)}.json`
    : `../messages/${locale}.json`;
  return JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")) as Catalog;
}

function keys(catalog: Catalog, prefix = ""): string[] {
  return Object.entries(catalog).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? keys(value as Catalog, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe("message catalogs (constitution, Principle IX)", () => {
  it("have the same keys in Spanish and English", () => {
    expect(keys(load("es")).sort()).toEqual(keys(load("en")).sort());
  });

  // Feature 004: the guest guide has its own catalogs so portal pages never carry its strings.
  it("have the same guest guide keys in Spanish and English", () => {
    expect(keys(load("guest.es")).sort()).toEqual(keys(load("guest.en")).sort());
  });

  // Feature 014 (research R2): the public pages' texts live in their own catalogs, read only by
  // those pages, so portal screens never carry them. Arrays must have the same length in both.
  it("have the same public page structure in Spanish and English", () => {
    expect(keys(load("public.es")).sort()).toEqual(keys(load("public.en")).sort());
  });

  it("use only the known placeholders in the public catalogs", () => {
    // `amount` is a plan's monthly price per house in USD (spec 034a).
    const allowed = new Set(["company", "email", "date", "year", "count", "percent", "amount"]);
    for (const locale of ["public.es", "public.en"]) {
      const text = JSON.stringify(load(locale));
      for (const match of text.matchAll(/\{([a-zA-Z]+)\}/g)) {
        expect(allowed.has(match[1] ?? ""), `${locale}: {${match[1]}}`).toBe(true);
      }
    }
  });

  // Spec 038 FR-011: the «›» that ends a guest's link never starts a line on its own.
  it("keep «›» with the word before it in the guest catalogs", () => {
    for (const locale of ["guest.es", "guest.en"]) {
      expect(JSON.stringify(load(locale)), locale).not.toContain(" ›");
    }
  });

  // Spec 039 review: one percent format in the portal, as Intl writes it: «12 %» with a no-break
  // space in Spanish, "12%" in English.
  // Spec 039 review: the business panel writes Spanish times as Costa Rica does, «12:33 a. m.»,
  // whose own period ends the sentence: «hasta las 12:33 a. m.», never «a. m..».
  it("add no period after a time in the business panel's Spanish", () => {
    const provider = load("es").provider as Catalog;
    for (const key of keys(provider)) {
      const text = String(messageAt(provider, key));
      expect(text, `provider.${key}`).not.toMatch(/\{time\}\./);
    }
  });

  it("write a percent as Intl does in the portal catalogs", () => {
    const values = (catalog: Catalog): string[] =>
      Object.values(catalog).flatMap((value) =>
        typeof value === "object" && value !== null ? values(value as Catalog) : [String(value)],
      );
    for (const text of values(load("es")).filter((value) => value.includes("%"))) {
      expect(text.replace(/\u00a0%/g, ""), text).not.toContain("%");
    }
    for (const text of values(load("en")).filter((value) => value.includes("%"))) {
      expect(text, text).not.toMatch(/\s%/);
    }
  });

  it("cover every API error code", () => {
    const codes = [
      "unauthenticated",
      "forbidden",
      "step_up_required",
      "mfa_enrollment_required",
      "not_found",
      "conflict",
      "gone",
      "validation_failed",
      "rate_limited",
      "internal_error",
      // Feature 003 (contracts/http-api.md, Feature-specific errors).
      "section_changed",
      "not_ready_to_publish",
      "locked_field_referenced",
      "interview_active",
      "section_limit",
      "item_limit",
      "text_too_long",
      "invalid_document",
      "benefit_required",
      "wifi_only",
      "shared_block_limit",
      "storage_limit_reached",
      "ai_limit_reached",
      "reveal_limit_reached",
      // Feature 004 (contracts/http-api.md, share routes).
      "guide_not_published",
      "stay_not_eligible",
      // Feature 002 (contracts/http-api.md, Feature-specific errors).
      "plan_limit_reached",
      "workspace_pending_deletion",
      "feed_limit_reached",
      "duplicate_feed",
      "refresh_too_soon",
      "confirmation_mismatch",
      "feed_rejected",
      "extraction_limit_reached",
      // Spec 027 (contracts/api.md): the host-side AI-help cap and the staff account pages.
      "ai_help_limit_reached",
      "plan_changed",
      "already_queued",
    ];
    const errorKeys = keys(load("es")).filter((k) => k.startsWith("errors."));
    for (const code of codes) expect(errorKeys).toContain(`errors.${code}`);
  });

  // The portal's build (next-intl precompile) splits keys on dots, so a key like «wifi.password»
  // would no longer be found by its name: topics nest instead (staging, 2026-12-14).
  it("hold no dot inside a key", () => {
    for (const locale of ["es", "en", "guest.es", "guest.en"]) {
      const dotted: string[] = [];
      const walk = (catalog: Catalog, prefix: string) => {
        for (const [key, value] of Object.entries(catalog)) {
          if (key.includes(".")) dotted.push(`${prefix}${key}`);
          if (typeof value === "object" && value !== null)
            walk(value as Catalog, `${prefix}${key}/`);
        }
      };
      walk(load(locale), "");
      expect(dotted, locale).toEqual([]);
    }
  });

  // The worker and the guide evals read a topic's question by its dotted id (feature 021 R11).
  it("give a topic's question by its dotted id", () => {
    expect(messageAt(load("es"), "guide.topics.appliances.ac_heating.question")).toBe(
      "¿Cómo funciona el aire acondicionado o la calefacción?",
    );
    expect(messageAt(load("en"), "guide.topics.appliances.ac_heating.question")).toBe(
      "How does the air conditioning or heating work?",
    );
    expect(messageAt(load("es"), "guide.topics.appliances")).toBeUndefined();
    expect(messageAt(load("es"), "guide.topics.unknown.topic.question")).toBeUndefined();
  });
});

// Spec 032c US5 (T047, research R10): one name per block in the builder, the guest page, the
// chat's source and Analítica.
describe("block names", () => {
  const KINDS = [
    "arrival",
    "wifi",
    "house_rules",
    "appliances",
    "amenities",
    "parking",
    "local_recommendations",
    "emergency",
    "checkout",
  ];
  const at = (catalog: Catalog, path: string[]) =>
    path.reduce<unknown>((value, key) => (value as Catalog | undefined)?.[key], catalog);

  it.each(["es", "en"])("are the builder's names everywhere in %s", (locale) => {
    const portal = load(locale);
    const guest = load(`guest.${locale}`);
    for (const kind of KINDS) {
      const builder = at(portal, ["guide", "sections", kind]);
      expect(builder, kind).toEqual(expect.any(String));
      expect(at(guest, ["sections", kind]), kind).toBe(builder);
      expect(at(portal, ["analytics", "topics", kind]), kind).toBe(builder);
    }
  });
});
