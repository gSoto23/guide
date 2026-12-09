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
