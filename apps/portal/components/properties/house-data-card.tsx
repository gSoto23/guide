"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { HouseData, PlanSummary, PropertyDetail, RevealedValue } from "@guidesk/contracts";
import { requiredCodes } from "@guidesk/domain";
import { factsFieldErrors, problemOf, type WorkspaceApi } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import type { CoreFactsBody } from "./core-facts-form";

// Shown only while editing, so it isn't part of the page's first download (Performance Budget).
const CoreFactsForm = dynamic(() => import("./core-facts-form").then((m) => m.CoreFactsForm), {
  ssr: false,
});
// For owners and admins only.
const HousePlanRow = dynamic(() => import("../plan/house-plan-row").then((m) => m.HousePlanRow), {
  ssr: false,
  loading: () => <div className="house-data-plan" />,
});

/**
 * «Datos de la casa» (founder 2026-12-16; spec 026 FR-016, spec 032a FR-015), one card with two
 * groups, each with its «Editar»: the core facts open their form in place; Wi-Fi, access and
 * address have their own page, reached by a plain link so that page's headers (CSP picker variant,
 * geolocation) apply on load. The house's plan closes the card (spec 034b US2).
 */
export function HouseDataCard({
  api,
  locale,
  property,
  house,
  plan,
  canManage,
  onSaved,
  onPlan,
}: {
  api: WorkspaceApi;
  locale: string;
  property: PropertyDetail;
  /** Null when its read failed, and for a removed house. */
  house: HouseData | null;
  plan: PlanSummary | null;
  canManage: boolean;
  onSaved: (property: PropertyDetail) => void;
  onPlan: (plan: PlanSummary) => void;
}) {
  const t = useTranslations("properties");
  const s = useTranslations("properties.house.summary");
  const errors = useTranslations("errors");
  const [editing, setEditing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>();
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const form = useRef<HTMLDivElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const removed = property.status === "removed";
  const canEdit = canManage && !removed;

  // Focus follows the form: into it when it opens, back to «Editar» when it closes.
  useEffect(() => {
    if (moved.current) (editing ? form : edit).current?.focus();
    moved.current = true;
  }, [editing]);

  async function save(body: CoreFactsBody): Promise<boolean> {
    setFieldErrors(undefined);
    setMessage(null);
    try {
      onSaved(await api.patch<PropertyDetail>(`/properties/${property.id}`, body));
      setEditing(false);
      setMessage({ kind: "info", text: t("detail.saved") });
      return true;
    } catch (error) {
      const problem = problemOf(error);
      const fields = factsFieldErrors(problem);
      if (fields) setFieldErrors(fields);
      else
        setMessage({
          kind: "error",
          text: errors(problem?.code === "forbidden" ? "forbidden" : "internal_error"),
        });
      return false;
    }
  }

  function open() {
    setMessage(null);
    setEditing(true);
  }

  const factOr = (value: string | number | null) =>
    value ??
    (canEdit ? (
      <button type="button" className="button-link fact-missing" onClick={open}>
        {s("add")}
      </button>
    ) : (
      t("detail.notSet")
    ));

  return (
    <section className="card house-data" aria-labelledby="property-facts">
      <h2 id="property-facts">{s("title")}</h2>
      {message ? (
        <p
          className={`alert ${message.kind === "error" ? "alert-error" : "alert-info"}`}
          role="status"
        >
          {message.text}
        </p>
      ) : null}
      <div className={editing ? "house-data-groups is-editing" : "house-data-groups"}>
        {editing ? (
          <div ref={form} tabIndex={-1} role="group" aria-label={s("times")}>
            <h3>{s("times")}</h3>
            <CoreFactsForm
              api={api}
              locale={locale}
              draftKey={`property:${property.id}`}
              propertyId={property.id}
              submitLabel={t("detail.save")}
              fieldErrors={fieldErrors}
              initial={{
                name: property.name,
                addressLine1: property.addressLine1 ?? "",
                addressUnit: property.addressUnit ?? "",
                city: property.city ?? "",
                region: property.region ?? "",
                postalCode: property.postalCode ?? "",
                country: property.country ?? "",
                timeZone: property.timeZone ?? "",
                checkInTime: property.checkInTime ?? "",
                checkoutTime: property.checkoutTime ?? "",
                maxGuests: property.maxGuests ? String(property.maxGuests) : "",
                guideLanguages: property.guideLanguages,
                districtCode: property.districtCode ?? "",
              }}
              onSubmit={save}
            />
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setEditing(false)}
            >
              {t("detail.cancel")}
            </button>
          </div>
        ) : (
          <div>
            <div className="house-data-head">
              <h3>{s("times")}</h3>
              {canEdit ? (
                <button
                  ref={edit}
                  type="button"
                  className="button button-secondary"
                  aria-label={s("editTimes")}
                  onClick={open}
                >
                  {s("edit")}
                </button>
              ) : null}
            </div>
            <dl className="house-facts">
              <Fact label={s("checkIn")}>{factOr(property.checkInTime)}</Fact>
              <Fact label={s("checkout")}>{factOr(property.checkoutTime)}</Fact>
              <Fact label={t("detail.guests")}>{factOr(property.maxGuests)}</Fact>
              <Fact label={t("detail.languages")}>
                {property.guideLanguages
                  .map((language) => t(`facts.languages.${language}`))
                  .join(", ")}
              </Fact>
            </dl>
          </div>
        )}
        {house ? (
          <HouseAccess
            api={api}
            locale={locale}
            propertyId={property.id}
            data={house}
            canManage={canManage}
          />
        ) : null}
      </div>
      {canEdit && plan ? (
        <HousePlanRow
          api={api}
          locale={locale}
          propertyId={property.id}
          summary={plan}
          onSaved={onPlan}
        />
      ) : null}
      {canManage ? null : <p className="muted">{t("detail.readOnly")}</p>}
    </section>
  );
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "house-fact-wide" : undefined}>
      <dt className="muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** «Acceso y ubicación»: Wi-Fi, the way in with its codes covered, the address and the pin. */
function HouseAccess({
  api,
  locale,
  propertyId,
  data,
  canManage,
}: {
  api: WorkspaceApi;
  locale: string;
  propertyId: string;
  data: HouseData;
  /** Owners and admins; «Invitado» sees the codes covered, with no «Ver». */
  canManage: boolean;
}) {
  const t = useTranslations("properties.house.summary");
  const house = useTranslations("properties.house");
  const errors = useTranslations("errors");
  const { run, dialog } = useStepUp();
  const [revealed, setRevealed] = useState<{ id: string; value: string; left: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  // A revealed code hides again on its own (spec 003 SEC, as in the guide's locked fields).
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

  const details = `/${locale}/properties/${propertyId}/details`;
  const codes = requiredCodes(data.accessMethod)
    .map((code) => ({ code, field: data.codes[code === "gate" ? "gate" : "lockbox"] }))
    .filter((entry) => entry.field?.set);
  const missing = canManage ? (
    <a className="fact-missing" href={details}>
      {t("add")}
    </a>
  ) : (
    t("notSet")
  );

  return (
    <div className="house-access">
      <div className="house-data-head">
        <h3>{t("accessTitle")}</h3>
        {canManage ? (
          <a className="button button-secondary" href={details} aria-label={t("editAccess")}>
            {t("edit")}
          </a>
        ) : null}
      </div>
      <dl className="house-facts">
        <Fact label={t("wifi")}>
          {data.wifi.network ?? missing}
          {data.wifi.password?.set ? (
            <span className="muted">
              {" · "}
              {data.wifi.password.public ? t("passwordPublic") : t("passwordLocked")}
            </span>
          ) : null}
        </Fact>
        <Fact label={t("access")}>
          {data.accessMethod ? house(`access.method.${data.accessMethod}`) : missing}
          {/* Only the codes the method uses: one left from an earlier method is offered for deletion
              in the form, and the guide never shows it. */}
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
                  {canManage ? (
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
          {codes.length > 0 ? (
            <span className="muted"> ({t("codesSaved", { count: codes.length })})</span>
          ) : null}
        </Fact>
        <Fact label={t("address")} wide>
          {data.address.printed?.split("\n").join(", ") ?? missing}{" "}
          <span className="muted">· {data.pin ? t("pinSet") : t("pinMissing")}</span>
        </Fact>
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
      {dialog}
    </div>
  );
}
