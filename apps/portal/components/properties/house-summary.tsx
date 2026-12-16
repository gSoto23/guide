"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { HouseData, RevealedValue } from "@guidesk/contracts";
import { requiredCodes } from "@guidesk/domain";
import { problemOf, type WorkspaceApi } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";

// For owners and admins only, after the house data (Performance Budget).
const HousePlanRow = dynamic(() => import("../plan/house-plan-row").then((m) => m.HousePlanRow), {
  ssr: false,
});

/**
 * The house data on the property overview (spec 026, FR-016): times, Wi-Fi, «Acceso: {method} ·
 * •••• Ver», the address and pin status, the plan (spec 034b US2), missing codes, and «Editar datos de la casa ›» as a plain
 * link, so the form page's own headers (CSP picker variant, geolocation) apply on load.
 */
export function HouseSummary({
  api,
  locale,
  propertyId,
  canReveal,
  version,
}: {
  api: WorkspaceApi;
  locale: string;
  propertyId: string;
  /** Owners and admins; «Invitado» sees the codes covered, with no «Ver». */
  canReveal: boolean;
  /** Changes after a facts edit, which can change the address: the summary loads again. */
  version: number;
}) {
  const t = useTranslations("properties.house.summary");
  const house = useTranslations("properties.house");
  const errors = useTranslations("errors");
  const { run, dialog } = useStepUp();
  const [data, setData] = useState<HouseData | null>(null);
  const [revealed, setRevealed] = useState<{ id: string; value: string; left: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<HouseData>(`/properties/${propertyId}/house`, controller.signal)
      .then(setData, () => undefined);
    return () => controller.abort();
  }, [api, propertyId, version]);

  // A revealed code hides itself after its time (feature 003 FR-016).
  useEffect(() => {
    if (!revealed) return;
    if (revealed.left <= 0) {
      setRevealed(null);
      return;
    }
    const timer = setTimeout(
      () => setRevealed((current) => (current ? { ...current, left: current.left - 1 } : null)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [revealed]);

  if (!data) return null;

  async function reveal(fieldId: string) {
    setError(null);
    try {
      const answer = await run(() =>
        api.post<RevealedValue>(`/properties/${propertyId}/guide/locked-fields/${fieldId}/reveal`),
      );
      if (answer) setRevealed({ id: fieldId, value: answer.value, left: answer.hideAfterSeconds });
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "internal_error";
      setError(errors.has(code) ? errors(code) : errors("internal_error"));
    }
  }

  const codes = requiredCodes(data.accessMethod)
    .map((code) => ({ code, field: data.codes[code === "gate" ? "gate" : "lockbox"] }))
    .filter((entry) => entry.field?.set);
  // Only the codes the method uses: one left from an earlier method is offered for deletion in the
  // form, and the guide never shows it.
  const savedCount = codes.length;
  const notSet = t("notSet");

  return (
    <section className="card house-summary" aria-labelledby="house-summary-title">
      <h2 id="house-summary-title">{t("title")}</h2>
      <dl className="facts-list">
        <dt>{t("wifi")}</dt>
        <dd>
          {data.wifi.network ?? notSet}
          {data.wifi.password?.set
            ? ` · ${data.wifi.password.public ? t("passwordPublic") : t("passwordLocked")}`
            : ""}
        </dd>
        <dt>{t("access")}</dt>
        <dd>
          {data.accessMethod ? house(`access.method.${data.accessMethod}`) : notSet}
          {codes.map(({ code, field }) => (
            <span key={code} className="house-code">
              {" · "}
              {revealed?.id === field!.fieldId ? (
                <>
                  <code aria-live="polite">{revealed.value}</code>{" "}
                  <span className="muted">{t("hidesIn", { seconds: revealed.left })}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">••••</span>
                  <span className="visually-hidden">
                    {t("covered", { code: house(`access.code.${code}`) })}
                  </span>{" "}
                  {canReveal ? (
                    <button
                      type="button"
                      className="button-link"
                      aria-label={t("revealCode", { code: house(`access.code.${code}`) })}
                      onClick={() => void reveal(field!.fieldId)}
                    >
                      {t("reveal")}
                    </button>
                  ) : null}
                </>
              )}
            </span>
          ))}
          {savedCount > 0 ? (
            <span className="muted"> ({t("codesSaved", { count: savedCount })})</span>
          ) : null}
        </dd>
        <dt>{t("address")}</dt>
        <dd>
          <span className="pre-line">{data.address.printed ?? notSet}</span>
          <br />
          <span className="muted">{data.pin ? t("pinSet") : t("pinMissing")}</span>
        </dd>
        {canReveal ? <HousePlanRow api={api} locale={locale} propertyId={propertyId} /> : null}
      </dl>
      {data.missingCodes.length > 0 ? (
        <p className="alert alert-info">
          {t("missingCodes", {
            codes: data.missingCodes.map((code) => house(`access.code.${code}`)).join(", "),
          })}
        </p>
      ) : null}
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      <p>
        <a className="link-row" href={`/${locale}/properties/${propertyId}/details`}>
          {t("edit")}
        </a>
      </p>
      {dialog}
    </section>
  );
}
