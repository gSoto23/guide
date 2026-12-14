"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { HomeSummary } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { HomeView } from "./home-view";

/** Loads Inicio for the current workspace (spec 032a US1); the view is {@link HomeView}. */
export function HomeScreen({ locale }: { locale: string }) {
  const t = useTranslations("home");
  const workspace = useWorkspace();
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const api = workspace?.api;

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    setFailed(false);
    api
      .get<HomeSummary>("/home", controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [api]);

  if (failed) {
    return (
      <>
        <h1>{t("title")}</h1>
        <p className="alert alert-error" role="alert">
          {t("loadFailed")}
        </p>
      </>
    );
  }
  if (!summary) return <LoadingSkeleton label={t("loading")} />;
  return <HomeView locale={locale} summary={summary} />;
}
