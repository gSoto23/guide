"use client";

import Link from "next/link";
import { useId } from "react";
import { useTranslations } from "next-intl";
import type { StayBenefitCode } from "@guidesk/contracts";
import { formatBenefitCodeForSpeech } from "@guidesk/domain";
import { missingNotice } from "@/lib/benefits";
import { ExtendCodeControl } from "./extend-code-control";

/**
 * The stay's Guidesk Benefits code (spec 028 US6, FR-025, FR-027): the code, its state and last
 * day for every member, «Extender» for owners and admins, or why the stay has none.
 */
export function BenefitCodeBlock({
  locale,
  stayId,
  propertyId,
  checkoutDate,
  code,
  formatDay,
  onChange,
}: {
  locale: string;
  stayId: string;
  propertyId: string;
  checkoutDate: string;
  code: StayBenefitCode;
  formatDay: (date: string) => string;
  onChange: (next: StayBenefitCode) => void;
}) {
  const t = useTranslations("benefits");
  const id = useId();
  return (
    <section className="card benefit-code-block" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("codeTitle")}</h2>
      {"missing" in code ? (
        <MissingCode locale={locale} propertyId={propertyId} missing={code.missing} />
      ) : (
        <>
          <p className="benefit-code">
            <BenefitCodeValue code={code.code} />{" "}
            <span className="badge">{t(`state.${code.state}`)}</span>
          </p>
          <p>{t("validUntil", { date: formatDay(code.validUntil) })}</p>
          {code.extendedUntil ? (
            <p className="muted">{t("extendedUntil", { date: formatDay(code.extendedUntil) })}</p>
          ) : null}
          {code.canExtend ? (
            <ExtendCodeControl
              stayId={stayId}
              checkoutDate={checkoutDate}
              code={code}
              formatDay={formatDay}
              onSaved={onChange}
            />
          ) : null}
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
          <Link href={`/${locale}/properties/${propertyId}/details`}>{t("editHouse")}</Link>
        </p>
      ) : null}
    </>
  );
}
