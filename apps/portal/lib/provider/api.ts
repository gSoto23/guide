/** API paths of the provider panel (spec 029, contracts/provider-api.md). */
export const PROVIDER_ME_PATH = "/api/v1/provider/me";

export function businessPath(businessId: string, path = ""): string {
  return `/api/v1/provider/businesses/${encodeURIComponent(businessId)}${path}`;
}
