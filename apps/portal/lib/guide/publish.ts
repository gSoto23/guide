import type { GuideView } from "@guidesk/contracts";

/**
 * Spec 035 FR-001 and FR-005: «Publicar» in the guide editor is the screen's one filled button
 * while the draft has something to publish. Every other button on the screen, the forms inside
 * the open block included, is filled only when it is not.
 */
export function publishFilled(
  view: Pick<GuideView, "canEdit" | "status" | "hasUnpublishedChanges">,
): boolean {
  return view.canEdit && (view.status !== "published" || view.hasUnpublishedChanges);
}

/** The style of a form's main button in the guide editor: filled unless «Publicar» is. */
export function formButtonClass(
  view: Pick<GuideView, "canEdit" | "status" | "hasUnpublishedChanges">,
): string {
  return publishFilled(view) ? "button button-secondary" : "button button-primary";
}
