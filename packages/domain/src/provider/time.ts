import { zonesForCountry } from "../properties/time-zones.js";

/** Costa Rica's zone: the network starts there (spec 029 R16). */
export const DEFAULT_BUSINESS_TIME_ZONE = "America/Costa_Rica";

/** A business's local day and month use the first zone of its country (spec 029 R16). */
export function businessTimeZone(country: string): string {
  return zonesForCountry(country)[0] ?? DEFAULT_BUSINESS_TIME_ZONE;
}
