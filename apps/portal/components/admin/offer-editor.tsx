"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { BusinessDetail, OfferVersion } from "@guidesk/contracts";
import { formatPercentBp } from "@guidesk/domain";
import { wholeTimes } from "@guidesk/domain/time-text";
import { apiFetch } from "@/lib/api";
import {
  formBusinessPaysBp,
  offerBody,
  offerForm,
  offerFormErrors,
  type OfferErrors,
  type OfferField,
  type OfferFormState,
} from "@/lib/admin/offers";
import { focusSoon } from "@/lib/admin/focus";
import { problemOf } from "@/lib/properties-api";
import { useAdminWrite } from "./admin-actions";

const CONDITION_MAX = 300;

function percent(bp: number, locale: string) {
  return formatPercentBp(bp, locale === "es" ? "es" : "en");
}

/** One version's values, as the card reads them (spec 027 US3 scenario 1). */
function OfferValues({ offer, locale }: { offer: OfferVersion; locale: string }) {
  const t = useTranslations("admin.offers");
  return (
    <>
      <ul className="offer-values">
        <li>{t("discount", { value: percent(offer.guestDiscountBp, locale) })}</li>
        <li>{t("guidesk", { value: percent(offer.guideskCommissionBp, locale) })}</li>
        <li>{t("host", { value: percent(offer.hostCommissionBp, locale) })}</li>
        <li className="offer-pays">
          {t("pays", { value: percent(offer.businessPaysBp, locale) })}
        </li>
      </ul>
      <p>{offer.conditionEs}</p>
      {offer.conditionEn ? (
        <p className="muted" lang="en">
          {t("inEnglish")} {offer.conditionEn}
        </p>
      ) : null}
    </>
  );
}

/**
 * The offer card and its editor (spec 027 US3, FR-021 to FR-024): the current offer, a scheduled
 * one as «Programada», «Versiones anteriores», and the editor that saves a new version.
 */
export function OfferCard({
  locale,
  detail,
  onSaved,
  onConflict,
}: {
  locale: string;
  detail: BusinessDetail;
  onSaved: (message: string) => void;
  onConflict: () => void;
}) {
  const t = useTranslations("admin.offers");
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const current = detail.offers.find((offer) => offer.state === "current") ?? null;
  const scheduled = detail.offers.find((offer) => offer.state === "scheduled") ?? null;
  const previous = detail.offers.filter((offer) => offer.state === "previous");
  const [form, setForm] = useState<OfferFormState | null>(null);
  const [errors, setErrors] = useState<OfferErrors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const id = useId();

  const when = (value: string) =>
    wholeTimes(
      new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "America/Costa_Rica",
      }).format(new Date(value)),
    );
  /** «1 dic 2026», the day an offer started, in Costa Rica. */
  const day = (value: string) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "America/Costa_Rica",
    })
      .format(new Date(value))
      .replace(".", "");
  const errorText = (code: string | undefined) =>
    code && errorsT.has(code) ? errorsT(code) : errorsT("internal_error");
  const closeForm = () => {
    setForm(null);
    setErrors({});
    focusSoon(`${id}-open`);
  };

  function set<K extends keyof OfferFormState>(key: K, value: OfferFormState[K]) {
    setForm((previousForm) => (previousForm ? { ...previousForm, [key]: value } : previousForm));
  }

  async function cancelScheduled() {
    if (!scheduled) return;
    setBusy(true);
    setMessage(null);
    try {
      const done = await write(async () => {
        await apiFetch(`/api/v1/admin/businesses/${detail.id}/offers/${scheduled.id}`, {
          method: "DELETE",
        });
        return true;
      });
      if (!done) return;
      onSaved(t("scheduledCancelled"));
      focusSoon(`${id}-open`);
    } catch (caught) {
      const problem = problemOf(caught);
      if (problem?.code === "offer_started") {
        setMessage(t("alreadyStarted"));
        onConflict();
      } else {
        setMessage(errorText(problem?.code));
      }
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const found = offerFormErrors(form);
    setErrors(found);
    // Offers come newest first: a scheduled version saved meanwhile refuses this save.
    const body = offerBody(form, detail.offers[0]?.id ?? null);
    if (Object.keys(found).length > 0 || !body) {
      setMessage(t("fixErrors"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await write(() =>
        apiFetch<OfferVersion>(`/api/v1/admin/businesses/${detail.id}/offers`, {
          method: "POST",
          body,
        }),
      );
      if (!saved) return;
      closeForm();
      onSaved(form.startsLater ? t("savedLater") : t("saved"));
    } catch (caught) {
      const problem = problemOf(caught);
      if (problem?.code === "offer_changed") {
        closeForm();
        onConflict();
        return;
      }
      if (problem?.fields) {
        setErrors(problem.fields as OfferErrors);
        setMessage(t("fixErrors"));
      } else {
        setMessage(errorText(problem?.code));
      }
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (field: OfferField) => {
    const rules = errors[field];
    return rules?.length ? (
      <p className="field-error" id={`${id}-${field}-error`}>
        {rules
          .map((rule) => (t.has(`rules.${rule}`) ? t(`rules.${rule}`) : t("rules.invalid")))
          .join(" ")}
      </p>
    ) : null;
  };
  const described = (field: OfferField) =>
    errors[field]?.length
      ? { "aria-invalid": true as const, "aria-describedby": `${id}-${field}-error` }
      : {};
  const pays = form ? formBusinessPaysBp(form) : null;

  const openForm = () => {
    setForm(offerForm(current, locale));
    setErrors({});
    setMessage(null);
    focusSoon(`${id}-first`);
  };

  return (
    <section className="card screen-card" aria-labelledby={`${id}-title`}>
      <div className="screen-card-head">
        <h2 id={`${id}-title`}>{t("title")}</h2>
        {form ? null : (
          <button
            type="button"
            className="button button-link"
            data-focus={`${id}-open`}
            onClick={openForm}
          >
            {current ? t("change") : t("add")}
          </button>
        )}
      </div>
      {current ? (
        <>
          <ul className="offer-tiles">
            {(
              [
                ["guestDiscountBp", "discountTile"],
                ["guideskCommissionBp", "guideskTile"],
                ["hostCommissionBp", "hostTile"],
              ] as const
            ).map(([field, label]) => (
              <li key={field}>
                <strong>{percent(current[field], locale)}</strong>
                <span className="muted">{t(label)}</span>
              </li>
            ))}
          </ul>
          <p className="muted offer-pays">
            {t("paysSince", {
              value: percent(current.businessPaysBp, locale),
              date: day(current.validFrom),
            })}
          </p>
          <p className="muted">
            {current.conditionEs}
            {current.conditionEn ? (
              <span className="offer-condition-en" lang="en">
                {" "}
                {t("inEnglish")} {current.conditionEn}
              </span>
            ) : null}
          </p>
        </>
      ) : (
        <p className="muted">{t("none")}</p>
      )}

      {scheduled ? (
        <div className="offer-scheduled">
          <p>
            <span className="badge">{t("scheduled")}</span>{" "}
            {t("startsOn", { date: when(scheduled.validFrom) })}
          </p>
          <OfferValues offer={scheduled} locale={locale} />
          <button
            type="button"
            className="button button-quiet"
            disabled={busy}
            onClick={() => void cancelScheduled()}
          >
            {t("cancelScheduled")}
          </button>
        </div>
      ) : null}

      {previous.length > 0 ? (
        <details className="offer-previous">
          <summary>{t("previous", { count: previous.length })}</summary>
          <ol>
            {previous.map((offer) => (
              <li key={offer.id}>
                <p className="muted">
                  {offer.validTo
                    ? t("range", { from: when(offer.validFrom), to: when(offer.validTo) })
                    : t("since", { date: when(offer.validFrom) })}
                </p>
                <OfferValues offer={offer} locale={locale} />
              </li>
            ))}
          </ol>
        </details>
      ) : null}

      <p role="status" className={message ? "alert alert-info" : "visually-hidden"}>
        {message}
      </p>

      {form ? (
        <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
          <p className="muted">{t("help")}</p>
          {(
            [
              ["guestDiscount", "guestDiscountBp"],
              ["guideskCommission", "guideskCommissionBp"],
              ["hostCommission", "hostCommissionBp"],
            ] as const
          ).map(([key, field]) => (
            <div className="field" key={key}>
              <label htmlFor={`${id}-${key}`}>{t(`fields.${key}`)}</label>
              <div className="input-suffix">
                <input
                  id={`${id}-${key}`}
                  data-focus={key === "guestDiscount" ? `${id}-first` : undefined}
                  inputMode="decimal"
                  autoComplete="off"
                  value={form[key]}
                  onChange={(event) => set(key, event.target.value)}
                  {...described(field)}
                />
                <span aria-hidden="true">%</span>
              </div>
              {fieldError(field)}
            </div>
          ))}
          <p className="offer-pays" aria-live="polite" {...described("commissions")}>
            {pays === null ? t("paysPending") : t("pays", { value: percent(pays, locale) })}
          </p>
          {fieldError("commissions")}

          <div className="field">
            <label htmlFor={`${id}-es`}>{t("fields.conditionEs")}</label>
            <textarea
              id={`${id}-es`}
              rows={2}
              maxLength={CONDITION_MAX}
              value={form.conditionEs}
              onChange={(event) => set("conditionEs", event.target.value)}
              {...described("conditionEs")}
            />
            {fieldError("conditionEs")}
          </div>
          <div className="field">
            <label htmlFor={`${id}-en`}>{t("fields.conditionEn")}</label>
            <textarea
              id={`${id}-en`}
              rows={2}
              lang="en"
              maxLength={CONDITION_MAX}
              aria-describedby={`${id}-en-help`}
              value={form.conditionEn}
              onChange={(event) => set("conditionEn", event.target.value)}
            />
            <p className="muted" id={`${id}-en-help`}>
              {t("conditionEnHelp")}
            </p>
          </div>

          <fieldset className="field">
            <legend>{t("fields.start")}</legend>
            <label className="checkbox">
              <input
                type="radio"
                name={`${id}-start`}
                checked={!form.startsLater}
                onChange={() => set("startsLater", false)}
              />
              {t("startNow")}
            </label>
            <label className="checkbox">
              <input
                type="radio"
                name={`${id}-start`}
                checked={form.startsLater}
                onChange={() => set("startsLater", true)}
              />
              {t("startLater")}
            </label>
            {form.startsLater ? (
              <>
                <label htmlFor={`${id}-at`}>{t("startAt")}</label>
                <input
                  id={`${id}-at`}
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(event) => set("startsAt", event.target.value)}
                  {...described("validFrom")}
                />
                {fieldError("validFrom")}
                {scheduled ? <p className="muted">{t("replacesScheduled")}</p> : null}
              </>
            ) : null}
          </fieldset>

          <div className="actions">
            <button type="submit" className="button" disabled={busy}>
              {busy ? t("saving") : t("save")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => {
                closeForm();
                setMessage(null);
              }}
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
