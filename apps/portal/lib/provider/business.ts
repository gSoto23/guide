"use client";

/**
 * The business a person with several accesses chose (spec 029 FR-005, research R12). It lives in
 * this browser's localStorage and in the API path, never in a cookie the API trusts: the API
 * checks the access on every request.
 */
const KEY = "guidesk.provider.business";

export function readChosenBusiness(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberChosenBusiness(businessId: string): void {
  try {
    localStorage.setItem(KEY, businessId);
  } catch {
    // Without storage the first business opens each time.
  }
}

/** The stored business when it is still one of the person's accesses, else the first. */
export function chooseAccess<T extends { businessId: string }>(
  accesses: readonly T[],
  stored: string | null,
): T | null {
  return accesses.find((access) => access.businessId === stored) ?? accesses[0] ?? null;
}
