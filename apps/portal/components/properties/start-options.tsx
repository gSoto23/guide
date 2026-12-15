"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { StartOptions } from "@guidesk/contracts";
import { Illustration, noPropertiesScene } from "@guidesk/ui";
import { csvLanguage } from "@/lib/csv";
import { workspacePath } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";

/** Message keys of each starting option (properties.options.*). */
const OPTION_KEYS = {
  csv: "csv",
  blank: "manual",
} as const;

/**
 * "Add property" (FR-008, T045; spec 032b US6): «A mano» and «Con la plantilla», the recommended
 * one marked from the onboarding answers of spec 001, and the note for hosts with many houses.
 */
export function StartOptionsPanel({
  locale,
  title,
  subtitle,
  icons,
}: {
  locale: string;
  title?: string;
  /** The onboarding path's subtitle on the first-property step (spec 001). */
  subtitle?: string;
  /**
   * One icon per option, rendered by the caller (feature 017 FR-015). The server page renders them,
   * so this client component does not pull the icon table into the route (research R8).
   */
  icons?: Partial<Record<keyof typeof OPTION_KEYS, ReactNode>>;
}) {
  const t = useTranslations("properties");
  const workspace = useWorkspace();
  const [options, setOptions] = useState<StartOptions | null>(null);

  useEffect(() => {
    if (!workspace?.canManage) return;
    const controller = new AbortController();
    workspace.api
      .get<StartOptions>("/properties/start-options", controller.signal)
      .then(setOptions)
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  if (!workspace.canManage) {
    return (
      <>
        <h1>{title ?? t("start.title")}</h1>
        <p className="muted">{t("start.notAllowed")}</p>
      </>
    );
  }
  if (!options) return <LoadingSkeleton label={t("loading")} />;

  return (
    <>
      <p>
        <Link className="back-link" href={`/${locale}/properties`}>
          {t("start.back")}
        </Link>
      </p>
      <Illustration data={noPropertiesScene} width={180} className="page-illustration" />
      <h1>{title ?? t("start.title")}</h1>
      {subtitle ? <p className="muted">{subtitle}</p> : null}
      <ul className="list-plain option-grid">
        {options.options.map(({ option, recommended }) => (
          <li
            key={option}
            className={`option-card option-card-static${recommended ? " option-card-recommended" : ""}`}
          >
            {icons?.[option] ? (
              <span className="option-icon" aria-hidden="true">
                {icons[option]}
              </span>
            ) : null}
            <span className="option-text">
              <span className="option-title">
                <strong>{t(`options.${OPTION_KEYS[option]}.title`)}</strong>
                {recommended ? (
                  <span className="badge badge-neutral">{t("start.recommended")}</span>
                ) : null}
              </span>
              <span className="option-body">{t(`options.${OPTION_KEYS[option]}.body`)}</span>
              <span className="actions">
                {option === "blank" ? (
                  // A pin picker page: a full load, so its own CSP and geolocation permission
                  // apply (spec 026, research R10).
                  <a className="button button-primary" href={`/${locale}/properties/new/blank`}>
                    {t("options.manual.start")}
                  </a>
                ) : (
                  <>
                    <a
                      className="button button-secondary"
                      href={workspacePath(
                        workspace.workspaceId,
                        `/imports/csv-template?lang=${csvLanguage(locale)}`,
                      )}
                      download
                    >
                      {t("options.csv.template")}
                    </a>
                    <Link
                      className="button button-secondary"
                      href={`/${locale}/properties/new/csv`}
                    >
                      {t("options.csv.upload")}
                    </Link>
                  </>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="muted">{t("start.manyHouses")}</p>
    </>
  );
}
