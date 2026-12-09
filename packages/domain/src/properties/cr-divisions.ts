/**
 * Costa Rica's provincias, cantones and distritos (spec 026, FR-020, research R11), from the
 * generated `cr-divisions-data.ts`. The postal code is the distrito's 5-digit territorial code.
 * The portal loads this module on demand through `@guidesk/domain/cr-divisions`.
 */
import { printAddress, type AddressParts, type PrintedAddress } from "./address.js";
import { CR_DIVISION_ROWS } from "./cr-divisions-data.js";

export interface CrDistrict {
  /** Five digits: provincia (1) + cantón (2) + distrito (2). */
  code: string;
  name: string;
}
export interface CrCanton {
  /** Three digits: provincia + cantón. */
  code: string;
  name: string;
  districts: readonly CrDistrict[];
}
export interface CrProvince {
  code: string;
  name: string;
  cantons: readonly CrCanton[];
}
export interface CrDistrictMatch {
  province: CrProvince;
  canton: CrCanton;
  district: CrDistrict;
}

export const CR_PROVINCES: readonly CrProvince[] = CR_DIVISION_ROWS.map(
  ([provinceCode, provinceName, cantons]) => ({
    code: provinceCode,
    name: provinceName,
    cantons: cantons.map(([cantonCode, cantonName, districts]) => ({
      code: `${provinceCode}${cantonCode}`,
      name: cantonName,
      districts: districts.map(([districtCode, districtName]) => ({
        code: `${provinceCode}${cantonCode}${districtCode}`,
        name: districtName,
      })),
    })),
  }),
);

const BY_CODE = new Map<string, CrDistrictMatch>();
for (const province of CR_PROVINCES) {
  for (const canton of province.cantons) {
    for (const district of canton.districts)
      BY_CODE.set(district.code, { province, canton, district });
  }
}

/** The distrito with this 5-digit code, with its cantón and provincia. */
export function findCrDistrict(code: string): CrDistrictMatch | undefined {
  return BY_CODE.get(code);
}

/** {@link printAddress} with the distrito's name read from the list (API and worker). */
export function printHouseAddress(
  parts: Omit<AddressParts, "districtName">,
): PrintedAddress | null {
  const match = parts.districtCode ? BY_CODE.get(parts.districtCode) : undefined;
  return printAddress({ ...parts, districtName: match?.district.name ?? null });
}

/** The default postal code of a distrito: its territorial code (research R11). */
export function crPostalCode(code: string): string | undefined {
  return BY_CODE.has(code) ? code : undefined;
}

/** Lowercase, accents and extra spaces removed, so «San José» matches «san jose». */
function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** The code of the distrito with these names (a CSV row), matched without accents or case. */
export function matchCrDistrict(
  province: string,
  canton: string,
  district: string,
): string | undefined {
  const [p, c, d] = [fold(province), fold(canton), fold(district)];
  for (const match of BY_CODE.values()) {
    if (fold(match.province.name) !== p || fold(match.canton.name) !== c) continue;
    // Some official names are double («Aguacaliente o San Francisco»); either half matches.
    const names = [match.district.name, ...match.district.name.split(" o ")].map(fold);
    if (names.includes(d)) return match.district.code;
  }
  return undefined;
}
