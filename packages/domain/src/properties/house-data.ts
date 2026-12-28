/**
 * House data rules shared by the API, the import and the portal (spec 026, FR-002, FR-017,
 * FR-019, data model).
 */
export const ACCESS_METHODS = ["keybox", "gate", "gate_keybox", "in_person", "reception"] as const;
export type AccessMethod = (typeof ACCESS_METHODS)[number];

export type CardCode = "gate" | "lockbox";

/** The codes a method needs: a gate code, a keybox code, both, or none. */
export function requiredCodes(method: AccessMethod | null | undefined): CardCode[] {
  switch (method) {
    case "keybox":
      return ["lockbox"];
    case "gate":
      return ["gate"];
    case "gate_keybox":
      return ["gate", "lockbox"];
    default:
      return [];
  }
}

/** The codes the method needs that the host has not saved (shown on the overview). */
export function missingCodes(
  method: AccessMethod | null | undefined,
  saved: Readonly<Record<CardCode, boolean>>,
): CardCode[] {
  return requiredCodes(method).filter((code) => !saved[code]);
}

/** The check-in card's rows, in order: a gate-and-keybox house shows the gate first. */
export function accessRows(
  method: AccessMethod | null | undefined,
): ("keybox" | "gate" | "in_person" | "reception")[] {
  if (!method) return [];
  return method === "gate_keybox" ? ["gate", "keybox"] : [method];
}

/**
 * The house's designated code fields (spec 044 FR-B05): the gate code, the keybox code and the
 * Wi-Fi password, which the guest's Llegada and Wi-Fi blocks show. A door code has no slot.
 */
export const HOUSE_CODE_SLOTS = ["gate_code", "lockbox_code", "wifi_password"] as const;
export type HouseCodeSlot = (typeof HOUSE_CODE_SLOTS)[number];

/**
 * The access method after a code fills its slot (spec 044 FR-B06): an empty method takes the
 * code's own; a gate plus a keybox becomes «Portón y caja de llaves»; «En persona» and
 * «Recepción» are the host's choice and never change. The Wi-Fi password leaves it alone.
 */
export function accessMethodAfter(
  current: AccessMethod | null,
  slot: HouseCodeSlot,
): AccessMethod | null {
  if (slot === "wifi_password") return current;
  const own: AccessMethod = slot === "gate_code" ? "gate" : "keybox";
  if (current === null) return own;
  if ((current === "gate" && own === "keybox") || (current === "keybox" && own === "gate")) {
    return "gate_keybox";
  }
  return current;
}

function fold(value: string): string {
  return value.toLowerCase().replace(/[\s\-_.·]/g, "");
}

/**
 * True when the text contains one of the house's saved codes (FR-019): the note and the check-in
 * steps warn the host. Spaces and separators are ignored; codes shorter than 3 characters are
 * skipped, since they would match ordinary text.
 */
export function textHasCode(text: string, codes: readonly string[]): boolean {
  const folded = fold(text);
  return codes.some((code) => {
    const target = fold(code);
    return target.length >= 3 && folded.includes(target);
  });
}
