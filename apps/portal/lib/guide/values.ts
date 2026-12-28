/**
 * Guide editor lists for the portal (features 003 and 004). Kept here instead of importing
 * `@guidesk/contracts/values` at run time, so the section editor route doesn't download every
 * list in the product (plan Performance Budget, 150 KB per route). `test/guide-values.test.ts`
 * fails the type check when a list drifts from the contracts in either direction.
 */
export const RECOMMENDATION_CATEGORIES = [
  "restaurant",
  "grocery",
  "beach",
  "activity",
  "shopping",
  "transport",
  "service",
  "other",
] as const;
export const BENEFITS = ["none", "commission", "discount", "other"] as const;
