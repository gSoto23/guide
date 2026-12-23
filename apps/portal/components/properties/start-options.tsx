"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { StartOptions } from "@guidesk/contracts";
import { Illustration, noPropertiesScene } from "@guidesk/ui";
import { csvLanguage } from "@/lib/csv";
import { workspacePath } from "@/lib/properties-api";
import { useServerRead, type ServerRead } from "@/lib/use-server-read";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { PageHeader } from "../shell/page-header";

/** Message keys of each starting option (properties.options.*). */
const OPTION_KEYS = {
  csv: "csv",
  blank: "manual",
} as const;

/**
 * Spec 036a FR-033 (M-20): on a phone «A mano» is recommended; from 768 px the onboarding path's
 * choice is. The suffix scopes the card's mark and filled button to the widths where it applies.
 */
function recommendation(option: keyof typeof OPTION_KEYS, recommended: boolean) {
  const phone = option === "blank";
  if (phone && recommended) return "";
  if (phone) return "-phone";
  return recommended ? "-wide" : null;
}

function mainButton(scope: string | null): string {
  if (scope === "") return "button button-primary";
  return scope ? `button button-secondary button-primary${scope}` : "button button-secondary";
}

/**
 * "Add property" (FR-008, T045; spec 032b US6): «A mano» and «Con la plantilla», the recommended
 * one marked from the onboarding answers of spec 001, and the note for hosts with many houses.
 */
export function StartOptionsPanel({
  locale,
  title,
  subtitle,
  icons,
  read = null,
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
  /** The server's first read (spec 042 FR-006). */
  read?: ServerRead<StartOptions> | null;
}) {
  const t = useTranslations("properties");
  const workspace = useWorkspace();
  const server = useServerRead(read, workspace?.workspaceId);
  const [options, setOptions] = useState<StartOptions | null>(server.initial);

  useEffect(() => {
    if (!workspace?.canManage) return;
    const given = server.take();
    if (given) {
      setOptions(given);
      return;
    }
    const controller = new AbortController();
    workspace.api
      .get<StartOptions>("/properties/start-options", controller.signal)
      .then(setOptions)
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace, server.take]);

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  if (!workspace.canManage) {
    return (
      <>
        <PageHeader title={title ?? t("start.title")} help={t("start.notAllowed")} />
      </>
    );
  }
  if (!options) return <LoadingSkeleton label={t("loading")} />;

  return (
    <>
      <PageHeader
        back={{ href: `/${locale}/properties`, label: t("start.back") }}
        title={title ?? t("start.title")}
        help={subtitle}
      />
      <Illustration data={noPropertiesScene} width={180} className="page-illustration" />
      <ul className="list-plain option-grid">
        {options.options.map(({ option, recommended }) => {
          const scope = recommendation(option, recommended);
          return (
            <li
              key={option}
              className={`option-card option-card-static${scope === null ? "" : ` option-card-recommended${scope}`}`}
            >
              {icons?.[option] ? (
                <span className="option-icon" aria-hidden="true">
                  {icons[option]}
                </span>
              ) : null}
              <span className="option-text">
                <span className="option-title">
                  <strong>{t(`options.${OPTION_KEYS[option]}.title`)}</strong>
                  {scope === null ? null : (
                    <span className={`badge badge-neutral${scope ? ` only${scope}` : ""}`}>
                      {t("start.recommended")}
                    </span>
                  )}
                </span>
                <span className="option-body">{t(`options.${OPTION_KEYS[option]}.body`)}</span>
                <span className="actions">
                  {option === "blank" ? (
                    // A pin picker page: a full load, so its own CSP and geolocation permission
                    // apply (spec 026, research R10).
                    <a className={mainButton(scope)} href={`/${locale}/properties/new/blank`}>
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
                      <Link className={mainButton(scope)} href={`/${locale}/properties/new/csv`}>
                        {t("options.csv.upload")}
                      </Link>
                    </>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="muted">{t("start.manyHouses")}</p>
    </>
  );
}
