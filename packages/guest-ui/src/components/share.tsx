import type { GuestGuide } from "@guidesk/contracts";
import { chevron, copy, Icon, share as shareIcon } from "@guidesk/ui";
import type { Translate } from "../i18n.js";
import { useGuestView } from "../view-state.js";
import { Sheet } from "./sheet.js";

/**
 * Spec 044 Part C (image 4): «Compartir con tu grupo» under the Benefits card, on the home and on
 * Beneficios. The row opens a sheet; the page script fetches the session's own stay link when it
 * opens, so a tap on «Compartir» is still the guest's gesture for the share dialog, and keeps the
 * link only while the sheet is open. Drawn only when the guide data says the session may share
 * (FR-C06); on the guide the script shows the row when it runs and the phone is online, and the
 * host's preview shows it inactive. After the stay window (Benefits only, ADR-0017) the texts speak
 * of the discounts, not of the house or its codes.
 *
 * On Beneficios it is a compact «Compartir» beside the page title (`as="button"`, image 5, option
 * A), so the businesses keep the first screen above the tab bar (V1-09); its accessible name is
 * the row's, «Compartir con tu grupo».
 */
export function ShareGroup({
  guide,
  t,
  as = "row",
}: {
  guide: Pick<GuestGuide, "access" | "propertyName" | "share">;
  t: Translate;
  as?: "row" | "button";
}) {
  const view = useGuestView();
  if (!guide.share || view?.state === "public") return null;
  const benefitsOnly = guide.access === "benefits";
  return (
    <>
      {as === "button" ? (
        <button
          type="button"
          className="button-tinted share-button"
          data-share-open=""
          aria-haspopup="dialog"
          aria-label={t("share.row")}
          aria-disabled={view ? true : undefined}
          hidden={!view}
        >
          <Icon data={shareIcon} size={20} />
          <span className="share-button-label">{t("share.send")}</span>
        </button>
      ) : (
        <ul className="group share-group">
          <li>
            <button
              type="button"
              className="row"
              data-share-open=""
              aria-haspopup="dialog"
              aria-disabled={view ? true : undefined}
              hidden={!view}
            >
              <Icon data={shareIcon} size={24} className="row-icon" />
              <span className="row-body">
                <span className="row-text">
                  <span className="row-title">{t("share.row")}</span>
                  <span className="row-sub">{t("share.rowSub")}</span>
                </span>
                <Icon data={chevron} size={16} className="row-chevron" />
              </span>
            </button>
          </li>
        </ul>
      )}
      <Sheet id="share-sheet" title={t(benefitsOnly ? "share.titleBenefits" : "share.title")} t={t}>
        <p className="share-body">{t(benefitsOnly ? "share.bodyBenefits" : "share.body")}</p>
        {guide.share.codeRequired && !benefitsOnly ? (
          <p className="share-body">{t("share.codeRequired")}</p>
        ) : null}
        <p className="share-warning">
          {t(benefitsOnly ? "share.warningBenefits" : "share.warning")}
        </p>
        <div
          className="share-actions"
          data-share-title={guide.propertyName}
          data-share-text={t(benefitsOnly ? "share.textBenefits" : "share.text", {
            property: guide.propertyName,
          })}
        >
          <button type="button" className="button-primary" data-share-send="" hidden>
            <Icon data={shareIcon} size={20} />
            {t("share.send")}
          </button>
          <button type="button" className="button-secondary" data-share-copy="" hidden>
            <Icon data={copy} size={20} />
            {t("share.copy")}
          </button>
        </div>
        <p className="share-status" role="status" data-share-status="" />
      </Sheet>
    </>
  );
}
