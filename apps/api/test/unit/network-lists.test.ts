import { describe, expect, it } from "vitest";
import {
  accessRoleSchema,
  adminSettingsSchema,
  businessCategorySchema,
  businessHoursSchema,
  businessStatusSchema,
  imageCreateSchema,
  photoOrderSchema,
} from "@guidesk/contracts";
import {
  AI_HELP_CAP_MAX,
  BUSINESS_ACCESS_ROLES,
  BUSINESS_CATEGORIES,
  BUSINESS_STATUSES,
  MAX_BUSINESS_PHOTOS,
  MAX_NETWORK_IMAGE_BYTES,
  MAX_RANGES_PER_DAY,
  NETWORK_IMAGE_TYPES,
  WEEKDAYS,
  closedAllWeek,
} from "@guidesk/domain";

/**
 * The contracts keep their own copies of the network's lists and bounds (they do not depend on
 * the domain package); this keeps them in step with @guidesk/domain, which the database schema,
 * the API and the portal import (spec 027 review U-01).
 */
describe("the network lists in the contracts and the domain", () => {
  it("names the same categories, statuses and access roles", () => {
    expect(businessCategorySchema.options).toEqual([...BUSINESS_CATEGORIES]);
    expect(businessStatusSchema.options).toEqual([...BUSINESS_STATUSES]);
    expect(accessRoleSchema.options).toEqual([...BUSINESS_ACCESS_ROLES]);
  });

  it("takes the same image types and sizes, and the same number of photos", () => {
    const image = (contentType: string, size: number) =>
      imageCreateSchema.safeParse({ contentType, size }).success;
    for (const type of NETWORK_IMAGE_TYPES) expect(image(type, 1)).toBe(true);
    expect(image("image/heic", 1)).toBe(false);
    expect(image("image/jpeg", MAX_NETWORK_IMAGE_BYTES)).toBe(true);
    expect(image("image/jpeg", MAX_NETWORK_IMAGE_BYTES + 1)).toBe(false);
    const order = (count: number) =>
      photoOrderSchema.safeParse({
        order: Array.from({ length: count }, () => crypto.randomUUID()),
        revision: 0,
      }).success;
    expect(order(MAX_BUSINESS_PHOTOS)).toBe(true);
    expect(order(MAX_BUSINESS_PHOTOS + 1)).toBe(false);
  });

  it("takes the same weekdays, ranges per day and AI-help cap", () => {
    const range = { open: "08:00", close: "12:00" };
    expect(Object.keys(businessHoursSchema.shape)).toEqual([...WEEKDAYS]);
    const day = (count: number) =>
      businessHoursSchema.safeParse({ ...closedAllWeek(), mon: Array(count).fill(range) }).success;
    expect(day(MAX_RANGES_PER_DAY)).toBe(true);
    expect(day(MAX_RANGES_PER_DAY + 1)).toBe(false);
    const cap = (value: number) =>
      adminSettingsSchema.safeParse({ aiHelpMonthlyCap: value }).success;
    expect(cap(AI_HELP_CAP_MAX)).toBe(true);
    expect(cap(AI_HELP_CAP_MAX + 1)).toBe(false);
  });
});
