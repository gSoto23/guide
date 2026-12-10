"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { MeResponse, OnboardingResponse } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useMe } from "@/lib/use-me";
import { LoadingSkeleton } from "./loading-skeleton";

/**
 * After sign-in: first-time users answer onboarding; returning users go straight to work in the
 * workspace they used last (FR-024), which /me already reports as the current one. A business
 * access with no workspace goes to the provider panel (spec 029 FR-003).
 */
/** Where /start sends a signed-in person first. */
export function startTarget(me: Pick<MeResponse, "memberships" | "hasProviderAccess">) {
  return me.memberships.length === 0 && me.hasProviderAccess ? "provider" : "host";
}

export function StartRedirect({ locale }: { locale: string }) {
  const t = useTranslations("workspace");
  const router = useRouter();
  const me = useMe(locale);

  useEffect(() => {
    if (!me) return;
    const target = startTarget(me);
    if (target === "provider") {
      router.replace(`/${locale}/provider`);
      return;
    }
    let cancelled = false;
    apiFetch<OnboardingResponse>("/api/v1/me/onboarding")
      .then((onboarding) => {
        if (cancelled) return;
        const done = onboarding.answeredAt !== null || onboarding.skipped;
        router.replace(
          done ? `/${locale}/properties/new?path=${onboarding.path}` : `/${locale}/onboarding`,
        );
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
