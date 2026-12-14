"use client";

import dynamic from "next/dynamic";
import { useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import type { GuideView, SectionView } from "@guidesk/contracts";
import { Modal } from "../../modal";

// Each sheet loads when the host opens it, so the builder's first download stays small.
const ListingReader = dynamic(
  () => import("../../properties/listing-reader").then((m) => m.ListingReader),
  { ssr: false },
);
const Uploads = dynamic(() => import("../uploads").then((m) => m.Uploads), { ssr: false });

const SHEET_TITLE = "ai-help-sheet-title";

/**
 * «Ayuda con IA» in the open block (spec 032b US4, FR-018 to FR-021): how many AI helps this house
 * has left this month, the interview, reading the listing, a draft of this block and reading a
 * manual. The interview, the listing and the draft spend one AI help each; at the month's cap the
 * card says when it renews and nothing is queued. Reading a manual spends none (question 7).
 */
export function AiHelpCard({
  locale,
  propertyId,
  view,
  section,
  onRedraft,
  onReload,
}: {
  locale: string;
  propertyId: string;
  view: GuideView;
  section: SectionView;
  onRedraft: () => Promise<void>;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("guide.aiHelp");
  const guide = useTranslations("guide");
  const [sheet, setSheet] = useState<"listing" | "manual" | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!view.canEdit) return null;
  const { used, cap, renewsAt } = view.aiHelp;
  const custom = section.kind === "custom";

  /** At the cap the card refuses with the renewal day, and nothing is sent (US4 scenario 5). */
  function allowed(event?: MouseEvent): boolean {
    setNotice(null);
    if (used < cap) {
      setRefusal(null);
      return true;
    }
    event?.preventDefault();
    const date = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(renewsAt));
    setRefusal(guide("aiHelpLimit", { cap, date }));
    return false;
  }

  function close() {
    setSheet(null);
    void onReload();
  }

  const interview = `/${locale}/properties/${propertyId}/guide/interview${
    custom ? "" : `?section=${section.kind}`
  }`;

  return (
    <section className="ai-help-card" aria-labelledby="ai-help-title">
      <div className="ai-help-head">
        <h3 id="ai-help-title">{t("title")}</h3>
        <span className="badge">{t("count", { used, cap })}</span>
      </div>
      <ul className="ai-help-actions">
        <li>
          {/* A full page load, so the interview's microphone policy applies (FR-037). */}
          <a className="ai-help-action" href={interview} onClick={(event) => allowed(event)}>
            {t("interview")}
          </a>
        </li>
        <li>
          <button
            type="button"
            className="ai-help-action"
            onClick={() => allowed() && setSheet("listing")}
          >
            {t("listing")}
          </button>
        </li>
        {!custom && (
          <li>
            <button
              type="button"
              className="ai-help-action"
              onClick={() => allowed() && void onRedraft()}
            >
              {t("draft")}
            </button>
          </li>
        )}
        <li>
          <button type="button" className="ai-help-action" onClick={() => setSheet("manual")}>
            {t("manual")}
          </button>
        </li>
      </ul>
      <p className="field-hint">{t("notCounted")}</p>
      {refusal && (
        <p className="alert alert-error" role="alert">
          {refusal}
        </p>
      )}
      {notice && (
        <p className="alert alert-info" role="status">
          {notice}
        </p>
      )}
      {sheet && (
        <Modal titleId={SHEET_TITLE} className="sheet" onClose={close}>
          <div className="sheet-head">
            <h2 id={SHEET_TITLE} tabIndex={-1}>
              {sheet === "listing" ? t("listingTitle") : t("manualTitle")}
            </h2>
            <button type="button" className="button button-secondary" onClick={close}>
              {t("close")}
            </button>
          </div>
          {sheet === "listing" ? (
            <ListingReader
              locale={locale}
              propertyId={propertyId}
              onApplied={() => {
                close();
                setNotice(t("applied"));
              }}
            />
          ) : (
            <Uploads locale={locale} propertyId={propertyId} />
          )}
        </Modal>
      )}
    </section>
  );
}
