import type {
  BENEFIT_VALUES,
  LOCKED_FIELD_KIND_VALUES,
  RECOMMENDATION_CATEGORY_VALUES,
} from "@guidesk/contracts/values";
import { describe, expectTypeOf, it } from "vitest";
import { BENEFITS, LOCKED_FIELD_KINDS, RECOMMENDATION_CATEGORIES } from "../lib/guide/values";

/**
 * The portal keeps its own copies of these lists so client routes don't download the contracts
 * package (features 003 and 004). The type assertions fail `pnpm typecheck` when a copy drifts from
 * the contracts in either direction.
 */
describe("guide editor lists", () => {
  it("match the contracts", () => {
    expectTypeOf<(typeof RECOMMENDATION_CATEGORIES)[number]>().toEqualTypeOf<
      (typeof RECOMMENDATION_CATEGORY_VALUES)[number]
    >();
    expectTypeOf<(typeof BENEFITS)[number]>().toEqualTypeOf<(typeof BENEFIT_VALUES)[number]>();
    expectTypeOf<(typeof LOCKED_FIELD_KINDS)[number]>().toEqualTypeOf<
      (typeof LOCKED_FIELD_KIND_VALUES)[number]
    >();
  });
});
