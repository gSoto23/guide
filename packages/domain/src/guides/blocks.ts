import type { DefaultSectionKind, SectionKind } from "./template.js";

/**
 * Spec 032b: the builder's blocks are a guide's sections. «Bienvenida y check-in» is the fixed
 * arrival block (research R3): always first, never hidden, deleted or shared.
 */
export const FIXED_BLOCK_KIND = "arrival" satisfies DefaultSectionKind;

/** Whether a section ordering keeps the fixed block first (the order endpoint refuses otherwise). */
export function keepsFixedFirst(
  orderedIds: readonly string[],
  sections: readonly { id: string; kind: SectionKind }[],
): boolean {
  const fixed = sections.find((section) => section.kind === FIXED_BLOCK_KIND);
  return !fixed || orderedIds[0] === fixed.id;
}

/**
 * Whether a block of this kind can be shared with other houses (Q3, research R4): today's shared
 * blocks belong to a standard kind, and the fixed block's steps belong to one house.
 */
export function canShareKind(kind: SectionKind): kind is Exclude<DefaultSectionKind, "arrival"> {
  return kind !== "custom" && kind !== FIXED_BLOCK_KIND;
}
