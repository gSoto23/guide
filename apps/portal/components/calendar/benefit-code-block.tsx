"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import type { StayBenefitCode } from "@guidesk/contracts";
import { formatBenefitCodeForSpeech } from "@guidesk/domain";
import { missingNotice } from "@/lib/benefits";

/** The state pill's look: «Vigente» green, «Venció» grey, «Anulado» red (spec 044 FR-A07). */
const STATE_BADGE = {
  active: "badge badge-success",
  expired: "badge badge-neutral",
  revoked: "badge badge-danger",
} as const;

/**
 * The stay's Guidesk Benefits code (spec 028 US6, FR-027): the code, its state and last day for
 * every member, or why the stay has none. A code is active from its creation, so an upcoming
 * stay's panel shows it as active too, to 30 days after checkout (FR-003 as amended 2026-12-27).
 * Spec 044 FR-A07: the title and the state share the card's first row, as drawn.
 */
export function BenefitCodeBlock({
  locale,
  propertyId,
  code,
  formatDay,
}: {
  locale: string;
  propertyId: string;
  code: StayBenefitCode;
  formatDay: (date: string) => string;
}) {
  const t = useTranslations("benefits");
  const id = useId();
  return (
    <section className="card benefit-code-block" aria-labelledby={`${id}-title`}>
      <div className="stay-card-head">
        <h2 id={`${id}-title`}>{t("codeTitle")}</h2>
        {"missing" in code ? null : (
          <span className={STATE_BADGE[code.state]}>{t(`state.${code.state}`)}</span>
        )}
      </div>
      {"missing" in code ? (
        <MissingCode locale={locale} propertyId={propertyId} missing={code.missing} />
      ) : (
        <>
          <p className="benefit-code">
            <BenefitCodeValue code={code.code} />
          </p>
          <p className="muted">{t("validUntil", { date: formatDay(code.validUntil) })}</p>
        </>
      )}
    </section>
  );
}

/**
 * A code as hosts see it, and spelled one character at a time for screen readers (FR-020), so
 * «SA-7Q4M» is not read as a word.
 */
export function BenefitCodeValue({ code }: { code: string }) {
  const t = useTranslations("benefits");
  return (
    <>
      <span className="benefit-code-value" translate="no" aria-hidden="true">
        {code}
      </span>
      <span className="visually-hidden">
        {t("codeSpelled", { characters: formatBenefitCodeForSpeech(code) })}
      </span>
    </>
  );
}

function MissingCode({
  locale,
  propertyId,
  missing,
}: {
  locale: string;
  propertyId: string;
  missing: Extract<StayBenefitCode, { missing: string }>["missing"];
}) {
  const t = useTranslations("benefits");
  const notice = missingNotice(missing);
  return (
    <>
      <p className="muted">{t(`missing.${notice.key}`)}</p>
      {notice.editHouse ? (
        <p>
          {/* Spec 044 FR-B11: a full page load, so the picker's own policies apply there. */}
          <a href={`/${locale}/properties/${propertyId}/details`}>{t("editHouse")}</a>
        </p>
      ) : null}
    </>
  );
}
