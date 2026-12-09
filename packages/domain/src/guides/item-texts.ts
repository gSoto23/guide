import type { GuideItemKind } from "./template.js";

/**
 * Spec 026 (data model "Item texts", R14): the short texts of steps, documents and video captions,
 * one limit per paragraph. A step is its title and its line; a document and a caption are one
 * paragraph. Other kinds keep the section's limits only.
 */
export const ITEM_TEXT_LIMITS: Partial<Record<GuideItemKind, readonly number[]>> = {
  step: [60, 160],
  document: [80],
  video: [140],
};

/** True when the paragraphs fit the kind: no more than its limits, each within its own, with a title. */
export function itemTextFits(kind: GuideItemKind, paragraphs: readonly string[]): boolean {
  const limits = ITEM_TEXT_LIMITS[kind];
  if (!limits) return true;
  if (paragraphs.length > limits.length) return false;
  if ((kind === "step" || kind === "document") && !paragraphs[0]?.trim()) return false;
  return paragraphs.every((text, index) => text.trim().length <= limits[index]!);
}
