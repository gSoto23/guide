"use client";

import { useTranslations } from "next-intl";
import type { StayLinkCopy } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useWorkspace } from "@/lib/use-workspace";

/**
 * Copying a stay's link (feature 004 FR-041), shared by Compartir's «Reservas» and the stay page
 * (spec 044 FR-A06): the copy or replace route after a recent sign-in, because the link shows codes,
 * then the clipboard. `dialog` must be rendered for the sign-in step.
 */
export function useStayLinkCopy(propertyId: string) {
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();

  async function copyLink(stayId: string, replace = false): Promise<StayLinkCopy | undefined> {
    if (!workspace) return undefined;
    const path = `/properties/${propertyId}/share/stays/${stayId}/link${replace ? "/regenerate" : ""}`;
    const result = await run(() => workspace.api.post<StayLinkCopy>(path));
    if (!result) return undefined;
    await navigator.clipboard?.writeText(result.url).catch(() => undefined);
    return result;
  }

  return { copyLink, dialog };
}

/** The error key for a failed copy: the two answers a host can act on, else a generic one. */
export function stayLinkError(cause: unknown): string {
  const code = problemOf(cause)?.code;
  return code === "stay_not_eligible" || code === "guide_not_published" ? code : "internal_error";
}

/** The link just copied, and the confirmation code that goes with it when the house asks for one. */
export function CopiedStayLink({ link, className }: { link: StayLinkCopy; className?: string }) {
  const t = useTranslations("share.stays");
  return (
    <p className={["share-url", className].filter(Boolean).join(" ")} role="status">
      <span className="visually-hidden">{t("copied")}</span>
      <code>{link.url}</code>
      {link.confirmationCode && <span>{t("code", { code: link.confirmationCode })}</span>}
    </p>
  );
}
