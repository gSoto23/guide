"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { chevronLeft, Icon } from "@guidesk/ui";
import type { StaffGuideView as StaffGuide } from "@guidesk/contracts";
import { GuestPreviewFrame, type GuestPage } from "@/components/guide/preview/guest-frame";
import { Segmented } from "@/components/segmented";
import { accountHouseHref, staffGuideHref, type GuideViewLanguage } from "@/lib/admin/guide-view";
import { apiFetch } from "@/lib/api";
import type { PreviewTarget } from "@/lib/guide/preview-target";
import { problemOf } from "@/lib/properties-api";
import { useAdminAccessCheck } from "./admin-actions";
import { SupportEntryDialog } from "./support-entry-dialog";

type Language = GuideViewLanguage;

/**
 * «Ver la guía» in Admin (spec 047 part A; drawing ver-la-guia.png): the house's published guide,
 * read-only, as a guest with a stay link sees it, with codes, the Wi-Fi password and the check-in
 * note hidden. The guest page renders in the same frame as the host's preview, whose script never
 * runs, so nothing here loads the public guide or counts an open. «Editar casa» is the support
 * entry of spec 046.
 */
export function StaffGuideView({
  locale,
  workspaceId,
  propertyId,
  lang,
  catalogs,
  mapsKey,
  stylesheet,
}: {
  locale: string;
  workspaceId: string;
  propertyId: string;
  /** The language asked for; the API answers in the guide's main one when the guide lacks it. */
  lang: Language;
  /** The guest catalogs of both guide languages (the guest's labels, not the admin's). */
  catalogs: Record<Language, object>;
  mapsKey: string | null;
  stylesheet: string;
}) {
  const t = useTranslations("admin.accounts.guideView");
  const house = useTranslations("admin.accounts.house");
  const support = useTranslations("admin.accounts.support");
  const accounts = useTranslations("admin.accounts");
  const preview = useTranslations("guide.preview");
  const router = useRouter();
  const checkAccess = useAdminAccessCheck();
  const [guide, setGuide] = useState<StaffGuide | null>(null);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState<GuestPage>({ kind: "home" });
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    // A newer language cancels this request, so the page never shows an earlier one.
    const controller = new AbortController();
    setGuide(null);
    setMissing(false);
    setFailed(false);
    apiFetch<StaffGuide>(
      `/api/v1/admin/accounts/${workspaceId}/properties/${propertyId}/guide?lang=${lang}`,
      { signal: controller.signal },
    ).then(setGuide, (caught: unknown) => {
      if (controller.signal.aborted) return;
      if (problemOf(caught)?.code === "not_found") setMissing(true);
      else {
        setFailed(true);
        void checkAccess(caught);
      }
    });
    return () => controller.abort();
  }, [workspaceId, propertyId, lang, checkAccess]);

  const choose = useCallback(
    (next: Language) => {
      if (next === guide?.language) return;
      router.replace(staffGuideHref(locale, workspaceId, propertyId, next), { scroll: false });
    },
    [guide?.language, locale, propertyId, router, workspaceId],
  );

  // A tile, «Volver» or the bar's language menu inside the guest page (as in the host's preview).
  const onNavigate = useCallback(
    (target: Exclude<PreviewTarget, { kind: "external" | "inert" }>) => {
      setPage(
        target.kind === "section"
          ? { kind: "section", sectionId: target.sectionId }
          : { kind: "home" },
      );
      if (target.language === "es" || target.language === "en") choose(target.language);
    },
    [choose],
  );

  if (!guide) {
    return (
      <section className="staff-guide">
        <Link className="button button-link house-sheet-back" href={`/${locale}/admin/accounts`}>
          <Icon data={chevronLeft} size={18} />
          <span>{accounts("title")}</span>
        </Link>
        {failed ? <p className="alert alert-error">{house("loadFailed")}</p> : null}
        {missing ? <p className="alert alert-info">{preview("notPublished")}</p> : null}
        {!failed && !missing ? (
          <p className="muted" role="status">
            {house("loading")}
          </p>
        ) : null}
      </section>
    );
  }

  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Costa_Rica",
  });
  const name = guide.propertyName;

  return (
    <section className="staff-guide" aria-labelledby="staff-guide-title">
      <Link
        className="button button-link house-sheet-back"
        href={accountHouseHref(locale, workspaceId, propertyId)}
      >
        <Icon data={chevronLeft} size={18} />
        <span aria-hidden="true">{house("back", { name })}</span>
        <span className="visually-hidden">{house("backLabel", { name })}</span>
      </Link>
      <header className="staff-guide-head">
        <h1 id="staff-guide-title">{t("title", { house: name })}</h1>
        <p className="muted">
          {t("published", {
            date: date.format(new Date(guide.publishedAt)),
            account: guide.accountName,
          })}
        </p>
      </header>
      <div className="staff-guide-layout">
        <div className="staff-guide-controls">
          {guide.languages.length > 1 ? (
            <div className="staff-guide-language">
              <p className="staff-guide-label" aria-hidden="true">
                {t("language")}
              </p>
              <Segmented
                label={t("language")}
                options={guide.languages.map((key) => ({ key, name: t(`languages.${key}`) }))}
                value={guide.language}
                onChange={choose}
              />
            </div>
          ) : null}
          <div className="card staff-guide-card">
            <h2>{t("cardTitle")}</h2>
            <ul>
              <li>{t("hiddenValues")}</li>
              <li>{t("noChats")}</li>
              <li>{t("noCount")}</li>
            </ul>
          </div>
          <p className="actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setEntering(true)}
            >
              {support("editHouse")}
            </button>
          </p>
        </div>
        <div className="preview-phone">
          {/* The guest's labels follow the guide's language, not the admin's. */}
          <GuestPreviewFrame
            preview={guide}
            page={page}
            catalog={catalogs[guide.language]}
            mapsKey={mapsKey}
            stylesheet={stylesheet}
            onNavigate={onNavigate}
          />
        </div>
      </div>
      {entering ? (
        <SupportEntryDialog
          workspaceId={workspaceId}
          accountName={guide.accountName}
          propertyId={propertyId}
          locale={locale}
          onCancel={() => setEntering(false)}
        />
      ) : null}
    </section>
  );
}
