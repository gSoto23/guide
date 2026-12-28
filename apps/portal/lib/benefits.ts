import type { StayBenefitCode } from "@guidesk/contracts";

type Missing = Extract<StayBenefitCode, { missing: string }>["missing"];

/** Why a stay has no code, and whether «Editar datos de la casa» can help (FR-027). */
export function missingNotice(missing: Missing): { key: Missing; editHouse: boolean } {
  return { key: missing, editHouse: missing === "no_pin" || missing === "no_country" };
}
