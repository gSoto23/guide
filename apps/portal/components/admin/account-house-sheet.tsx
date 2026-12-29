"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { chevronLeft, close, Icon } from "@guidesk/ui";
import type { AccountHouseGuide, AccountHouseSheet } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { useAdminAccessCheck } from "./admin-actions";

/**
 * The fragment «Ver la guía» adds so the guide doesn't count staff's visit as a guest's open
 * (spec 046 FR-B04). The guide script reads it.
 */
export const NO_COUNT_FRAGMENT = "#sin-conteo";

/** «Español e inglés»: the languages' names in the portal's language, joined with «y». */
export function languageList(locale: string, languages: readonly string[]): string | null {
  if (languages.length === 0) return null;
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const joined = new Intl.ListFormat(locale, { type: "conjunction" }).format(
    languages.map((code) => names.of(code) ?? code),
  );
  return joined.charAt(0).toLocaleUpperCase(locale) + joined.slice(1);
}

/** «San José, Costa Rica»: the zone, then the country's name, when known. */
export function placeLine(locale: string, zone: string | null, country: string | null) {
  const countryName = country
    ? (new Intl.DisplayNames([locale], { type: "region" }).of(country.toUpperCase()) ?? country)
    : null;
  const parts = [zone, countryName].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(", ") : null;
}

/** The guide's badge, as the host's list shows it (spec 046 FR-B01). */
function GuideBadge({ guide }: { guide: AccountHouseGuide | null }) {
  const t = useTranslations("admin.accounts.house");
  if (guide === "published")
    return <span className="badge badge-success">{t("guidePublished")}</span>;
  return <span className="badge badge-neutral">{t(guide ? "guideUnpublished" : "noGuide")}</span>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="house-sheet-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * One house, read-only, inside the account panel (spec 046 FR-B02 to FR-B05; drawing 2): counts and
 * channel names only. «Ver la guía» opens the public house link in a new tab, without counting an
 * open. `actions` holds what the parent adds above it (part C's «Editar casa»).
 */
export function AccountHouseSheetView({
  workspaceId,
  propertyId,
  accountName,
  locale,
  onBack,
  onClose,
  actions,
}: {
  workspaceId: string;
  propertyId: string;
  accountName: string;
  locale: string;
  onBack: () => void;
  onClose: () => void;
  actions?: ReactNode;
}) {
  const t = useTranslations("admin.accounts.house");
  const plans = useTranslations("admin.accounts.plans");
  const heading = useRef<HTMLHeadingElement>(null);
  const checkAccess = useAdminAccessCheck();
  const [sheet, setSheet] = useState<AccountHouseSheet | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setSheet(null);
    setFailed(false);
    apiFetch<AccountHouseSheet>(`/api/v1/admin/accounts/${workspaceId}/properties/${propertyId}`)
      .then((found) => {
        if (live) setSheet(found);
      })
      .catch((caught: unknown) => {
        if (!live) return;
        setFailed(true);
        void checkAccess(caught);
      });
    return () => {
      live = false;
    };
  }, [workspaceId, propertyId, checkAccess]);

  // Once the sheet is drawn, its name takes the focus, as a page change does.
  const shownId = sheet?.id;
  useEffect(() => {
    if (shownId) heading.current?.focus();
  }, [shownId]);

  const none = t("none");
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Costa_Rica",
  });

  return (
    <div className="house-sheet">
      <button type="button" className="button button-link house-sheet-back" onClick={onBack}>
        <Icon data={chevronLeft} size={18} />
        <span aria-hidden="true">{t("back", { name: accountName })}</span>
        <span className="visually-hidden">{t("backLabel", { name: accountName })}</span>
      </button>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!sheet && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {sheet ? (
        <>
          <div className="account-panel-head">
            <div>
              <h2 ref={heading} tabIndex={-1}>
                {sheet.name}
              </h2>
            </div>
            <button type="button" className="button button-quiet account-close" onClick={onClose}>
              <Icon data={close} size={20} />
              <span className="visually-hidden">{t("close", { name: sheet.name })}</span>
            </button>
          </div>
          {sheet.photoUrl ? (
            <img className="house-sheet-photo" src={sheet.photoUrl} alt="" />
          ) : (
            <span className="house-sheet-photo house-sheet-photo-empty" aria-hidden="true" />
          )}
          <p className="house-sheet-badge">
            <GuideBadge guide={sheet.guide} />
          </p>
          <dl className="house-sheet-rows">
            <Row label={t("place")}>{placeLine(locale, sheet.zone, sheet.country) ?? none}</Row>
            <Row label={t("plan")}>{plans(sheet.plan)}</Row>
            <Row label={t("languages")}>{languageList(locale, sheet.languages) ?? none}</Row>
            <Row label={t("lastPublished")}>
              {sheet.lastPublishedAt ? date.format(new Date(sheet.lastPublishedAt)) : none}
            </Row>
            <Row label={t("missing")}>{t("missingValue", { count: sheet.missingFacts })}</Row>
            <Row label={t("calendars")}>
              {sheet.calendars.length > 0
                ? sheet.calendars
                    .map((feed) =>
                      feed.channel === "other"
                        ? (feed.label ?? t("channels.other"))
                        : t.has(`channels.${feed.channel}`)
                          ? t(`channels.${feed.channel}`)
                          : feed.channel,
                    )
                    .join(", ")
                : none}
            </Row>
            <Row label={t("upcoming")}>
              {new Intl.NumberFormat(locale).format(sheet.upcomingStays)}
            </Row>
          </dl>
          {actions}
          {sheet.guideUrl ? (
            <>
              <a
                className={`button ${actions ? "button-secondary" : "button-primary"} house-sheet-guide`}
                href={`${sheet.guideUrl}${NO_COUNT_FRAGMENT}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("openGuide")} <span aria-hidden="true">↗</span>
                <span className="visually-hidden">{t("openGuideNew")}</span>
              </a>
              <p className="muted house-sheet-note">{t("guideNote")}</p>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
