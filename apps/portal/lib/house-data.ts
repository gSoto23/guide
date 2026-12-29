import type { AccessMethod, HouseData, HouseDataPutBody, Pin } from "@guidesk/contracts";
import { printAddress, requiredCodes } from "@guidesk/domain";
import type { CrProvince } from "@guidesk/domain/cr-divisions";

/**
 * Form helpers for «Editar datos de la casa» (spec 026 US2, T040): the linked Costa Rica lists,
 * the postal code filled from the distrito, the preview line, the note counter, the error summary
 * and the body the API receives. Pure functions; the components keep the state.
 */

/** The «Nota de check-in» limit (FR-017). */
export const NOTE_LIMIT = 200;

export interface HouseForm {
  checkInTime: string;
  checkoutTime: string;
  wifiNetwork: string;
  wifiPublic: boolean;
  accessMethod: AccessMethod | "";
  /** New values the host typed; an empty or missing entry keeps the saved code. */
  codes: { gate: string; lockbox: string; wifi: string };
  /** Saved codes the method no longer uses, which the host chose to delete. */
  remove: { gate: boolean; lockbox: boolean };
  checkInNote: string;
  country: string;
  districtCode: string;
  line1: string;
  unit: string;
  city: string;
  region: string;
  postalCode: string;
  pin: Pin | null;
  healthName: string;
  healthPhone: string;
  healthHours: string;
  healthPin: Pin | null;
}

export function formFromHouse(data: HouseData): HouseForm {
  return {
    checkInTime: data.checkInTime ?? "",
    checkoutTime: data.checkoutTime ?? "",
    wifiNetwork: data.wifi.network ?? "",
    wifiPublic: data.wifi.password?.public ?? false,
    accessMethod: data.accessMethod ?? "",
    codes: { gate: "", lockbox: "", wifi: "" },
    remove: { gate: false, lockbox: false },
    checkInNote: data.checkInNote ?? "",
    country: data.address.country ?? "",
    districtCode: data.address.districtCode ?? "",
    line1: data.address.line1 ?? "",
    unit: data.address.unit ?? "",
    city: data.address.city ?? "",
    region: data.address.region ?? "",
    postalCode: data.address.postalCode ?? "",
    pin: data.pin,
    healthName: data.healthCenter?.name ?? "",
    healthPhone: data.healthCenter?.phone ?? "",
    healthHours: data.healthCenter?.hours ?? "",
    healthPin: data.healthCenter?.pin ?? null,
  };
}

/** The PUT body as sent: the schema keeps the note when it is left out. */
type HousePutBody = Omit<HouseDataPutBody, "checkInNote"> & { checkInNote?: string | null };

const text = (value: string): string | null => (value.trim() === "" ? null : value.trim());

/**
 * The PUT body: the whole page, with only the codes the host typed. A code the method does not
 * need is not sent, so changing the method never writes a stray code; a saved one the method no
 * longer uses is deleted (null) when the host asks. The Wi-Fi password goes only when typed or
 * switched public or private: any code in the body asks for the identity check.
 */
/**
 * The PUT body; the pin is required (spec 028 FR-008a), so `formErrors` runs first. In a Guidesk
 * support access (spec 046 FR-C15) codes are never deleted, a password that isn't shared is never
 * made public, and the note, which support cannot read, goes only when written.
 */
export function houseBody(
  form: HouseForm & { pin: Pin },
  saved: HouseData,
  options: { support?: boolean } = {},
): HousePutBody {
  const support = options.support === true;
  const method = form.accessMethod || null;
  const needed = requiredCodes(method);
  // A typed code the method needs, or null to delete a saved one it no longer uses.
  const code = (name: "gate" | "lockbox"): { value: string | null } | null => {
    if (!needed.includes(name)) return form.remove[name] && !support ? { value: null } : null;
    const typed = text(form.codes[name]);
    return typed ? { value: typed } : null;
  };
  const gate = code("gate");
  const lockbox = code("lockbox");
  const wifiValue = text(form.codes.wifi);
  const costaRica = form.country === "CR";
  const savedPassword = saved.wifi.password;
  // Support never shares a password that isn't shared yet (B1).
  const wifiPublic = form.wifiPublic && !(support && !savedPassword?.public);
  const switched = savedPassword !== null && savedPassword.public !== wifiPublic;
  const note = text(form.checkInNote);
  return {
    version: saved.version,
    checkInTime: text(form.checkInTime),
    checkoutTime: text(form.checkoutTime),
    wifi: {
      network: text(form.wifiNetwork),
      ...(wifiValue
        ? { password: { value: wifiValue, public: wifiPublic } }
        : switched
          ? { password: { public: wifiPublic } }
          : {}),
    },
    accessMethod: method,
    ...(gate ? { gateCode: gate.value } : {}),
    ...(lockbox ? { lockboxCode: lockbox.value } : {}),
    ...(support && note === null ? {} : { checkInNote: note }),
    address: {
      country: text(form.country),
      districtCode: costaRica ? text(form.districtCode) : null,
      line1: text(form.line1),
      unit: text(form.unit),
      // With a distrito the API writes the cantón and provincia itself.
      city: costaRica && form.districtCode ? null : text(form.city),
      region: costaRica && form.districtCode ? null : text(form.region),
      postalCode: text(form.postalCode),
    },
    pin: form.pin,
    healthCenter: text(form.healthName)
      ? {
          name: form.healthName.trim(),
          phone: text(form.healthPhone),
          hours: text(form.healthHours),
          pin: form.healthPin,
        }
      : null,
  };
}

/**
 * The postal code after choosing a distrito (FR-020): the distrito's code fills it unless the host
 * typed another one, which stays.
 */
export function postalAfterDistrict(previous: string, next: string, postal: string): string {
  return postal === "" || postal === previous ? next : postal;
}

/** The provincia and cantón codes a distrito code sits in. */
export function selectionOf(districtCode: string): { province: string; canton: string } {
  return { province: districtCode.slice(0, 1), canton: districtCode.slice(0, 3) };
}

export function cantonsOf(provinces: readonly CrProvince[], provinceCode: string) {
  return provinces.find((province) => province.code === provinceCode)?.cantons ?? [];
}

export function districtsOf(provinces: readonly CrProvince[], cantonCode: string) {
  return (
    cantonsOf(provinces, cantonCode.slice(0, 1)).find((c) => c.code === cantonCode)?.districts ?? []
  );
}

/** The address as the guide prints it (FR-020), from the list's names. */
export function previewLine(
  provinces: readonly CrProvince[],
  parts: { districtCode: string; line1: string; unit: string; postalCode: string },
): string | null {
  const { province, canton } = selectionOf(parts.districtCode);
  const provinceRow = provinces.find((row) => row.code === province);
  const cantonRow = provinceRow?.cantons.find((row) => row.code === canton);
  const district = cantonRow?.districts.find((row) => row.code === parts.districtCode);
  if (!district) return null;
  return (
    printAddress({
      addressLine1: parts.line1.trim() || null,
      addressUnit: parts.unit.trim() || null,
      city: cantonRow!.name,
      region: provinceRow!.name,
      postalCode: parts.postalCode.trim() || null,
      districtCode: district.code,
      districtName: district.name,
    })?.copyLine ?? null
  );
}

/** Characters left in the note, counting emoji as one. */
export function noteLeft(note: string): number {
  return NOTE_LIMIT - [...note].length;
}

/** Fields in page order, for the error summary at the top (FR-017). */
const FIELD_ORDER = [
  "checkInTime",
  "checkoutTime",
  "wifi.network",
  "wifi.password.value",
  "accessMethod",
  "gateCode",
  "lockboxCode",
  "checkInNote",
  "address.districtCode",
  "address.line1",
  "address.unit",
  "address.city",
  "address.region",
  "address.postalCode",
  "pin",
  "healthCenter.name",
  "healthCenter.phone",
  "healthCenter.hours",
  "healthCenter.pin",
] as const;

/**
 * The field an error shows by: the page's own field for a nested path (`pin.latitude` → `pin`), and
 * in Costa Rica the distrito for the cantón and provincia, which come from it.
 */
function fieldOf(path: string, costaRica: boolean): string {
  const known = FIELD_ORDER.find((name) => path === name || path.startsWith(`${name}.`)) ?? path;
  return costaRica && (known === "address.city" || known === "address.region")
    ? "address.districtCode"
    : known;
}

/** The fields with errors, once each and in page order; unknown fields go last. */
export function errorSummary(
  fieldErrors: Record<string, readonly string[]> | undefined,
  costaRica = false,
): string[] {
  const paths = Object.keys(fieldErrors ?? {}).filter((key) => fieldErrors![key]!.length > 0);
  const fields = [...new Set(paths.map((path) => fieldOf(path, costaRica)))];
  const rank = (field: string) => {
    const known = FIELD_ORDER.indexOf(field as (typeof FIELD_ORDER)[number]);
    return known === -1 ? FIELD_ORDER.length : known;
  };
  return fields.sort((a, b) => rank(a) - rank(b));
}

/** The error codes a field shows, its nested paths included (`pin.latitude` shows by `pin`). */
export function errorsOf(
  fieldErrors: Record<string, readonly string[]> | undefined,
  field: string,
  costaRica = false,
): string[] {
  return Object.entries(fieldErrors ?? {})
    .filter(([path]) => fieldOf(path, costaRica) === field)
    .flatMap(([, codes]) => codes);
}

/**
 * Errors found before saving (FR-017). The API keeps a health center only with its name, so a
 * phone, hours or location without one would be dropped while the form says «Datos guardados».
 * Spec 028 FR-008a: the house's pin is required (Benefits measure from it).
 */
export function formErrors(form: HouseForm): Record<string, string[]> | undefined {
  const errors: Record<string, string[]> = {};
  if (!form.pin) errors.pin = ["pin_required"];
  const healthData = text(form.healthPhone) || text(form.healthHours) || form.healthPin;
  if (healthData && !text(form.healthName)) errors["healthCenter.name"] = ["name_required"];
  return Object.keys(errors).length > 0 ? errors : undefined;
}

/** The message a Costa Rica address field shows (keys of `address.errors`). */
type AddressError = "unknownDistrict" | "chooseDistrict" | "invalid";

/**
 * The message by each Costa Rica address field (FR-017). The cantón and provincia come from the
 * distrito, so their errors show by it: «Elige el distrito» when none is chosen.
 */
export function crAddressErrors(
  fieldErrors: Record<string, readonly string[]> | undefined,
  districtCode: string,
): Partial<Record<"districtCode" | "line1" | "unit" | "postalCode", AddressError>> {
  const at = (name: string) => errorsOf(fieldErrors, `address.${name}`, true);
  const district = at("districtCode");
  const own = fieldErrors?.["address.districtCode"]?.length ?? 0;
  const result: Partial<Record<"districtCode" | "line1" | "unit" | "postalCode", AddressError>> =
    {};
  if (district.includes("unknown_district")) result.districtCode = "unknownDistrict";
  else if (district.length > 0)
    result.districtCode = own === 0 && !districtCode ? "chooseDistrict" : "invalid";
  for (const name of ["line1", "unit", "postalCode"] as const) {
    if (at(name).length > 0) result[name] = "invalid";
  }
  return result;
}

/** The id of a field's input, so the summary can link to it. */
export function fieldId(field: string): string {
  return `house-${field.replace(/\./g, "-")}`;
}
