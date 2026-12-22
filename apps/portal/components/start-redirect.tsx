"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { OnboardingResponse } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { noWorkspacePath, startTarget } from "@/lib/no-workspace";
import { useMe } from "@/lib/use-me";
import { LoadingSkeleton } from "./loading-skeleton";

/**
 * After sign-in: first-time users answer onboarding; returning users land on Inicio (spec 032a
 * FR-004) in the workspace they used last (FR-024), which /me already reports as the current one.
 * With no workspace, staff go to Administración, a business access to its panel, and anyone else
 * to Inicio's empty state (spec 041 FR-010), never to onboarding, whose next step needs a workspace.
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
    apiFetch<OnboardingResponse>("/api/v1/me/onboarding")
      .then((onboarding) => {
        if (cancelled) return;
        const done = onboarding.answeredAt !== null || onboarding.skipped;
        router.replace(done ? `/${locale}/home` : `/${locale}/onboarding`);
      })
      .catch(() => {
        if (!cancelled) router.replace(`/${locale}/onboarding`);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, me, router]);

  return <LoadingSkeleton label={t("loading")} />;
}
