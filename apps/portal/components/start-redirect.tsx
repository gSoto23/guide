"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { OnboardingResponse, PropertyList } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { hostStart, noWorkspacePath, startTarget } from "@/lib/no-workspace";
import { workspacePath } from "@/lib/properties-api";
import { useMe } from "@/lib/use-me";
import { LoadingSkeleton } from "./loading-skeleton";

/**
 * After sign-in: first-time users answer onboarding, unless the workspace already has a house
 * (spec 041 FR-029); returning users land on Inicio (spec 032a FR-004) in the workspace they used
 * last (FR-024), which /me already reports as the current one. With no workspace, staff go to
 * Administración, a business access to its panel, and anyone else to Inicio's empty state (spec 041
 * FR-010), never to onboarding, whose next step needs a workspace.
 */
export function StartRedirect({ locale }: { locale: string }) {
  const t = useTranslations("workspace");
  const router = useRouter();
  const me = useMe(locale);

  useEffect(() => {
    if (!me) return;
    const target = startTarget(me);
    if (target !== "host") {
      router.replace(noWorkspacePath(locale, target));
      return;
    }
    let cancelled = false;
    const workspaceId = me.lastWorkspaceId;
    // One house is enough; the list leaves out removed houses.
    const hasHouse = workspaceId
      ? apiFetch<PropertyList>(workspacePath(workspaceId, "/properties?limit=1")).then(
          (page) => page.items.length > 0,
        )
      : Promise.resolve(false);
    void hostStart(apiFetch<OnboardingResponse>("/api/v1/me/onboarding"), hasHouse).then(
      (screen) => {
        if (!cancelled) router.replace(`/${locale}/${screen}`);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [locale, me, router]);

  return <LoadingSkeleton label={t("loading")} />;
}
