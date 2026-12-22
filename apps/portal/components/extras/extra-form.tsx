"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ExtraCurrency, ExtraInput } from "@guidesk/contracts";
import { camera, Icon } from "@guidesk/ui";
import { MediaUploadButton } from "@/components/guide/media-upload";
import { SaveBar } from "@/components/save-bar";
import { BackLink } from "@/components/shell/back-link";
import { CURRENCIES, LEAD_TIMES, type ExtraPick } from "@/lib/extras";
import { formatMoney } from "@/lib/provider/format";
import type { House } from "./house-filter";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const MAX_PER_STAY = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const blankExtra = (language: "es" | "en"): ExtraInput => ({
  sourceLanguage: language,
  name: {},
  description: {},
  price: 0,
  currency: "USD",
  leadTimeHours: 24,
  weekdays: [...WEEKDAYS],
  needsDate: true,
  needsTime: false,
  dateRange: "stay",
  maxPerStay: 1,
  preApproved: false,
  turnover: null,
  visible: true,
});

interface Fields {
  sourceLanguage: "es" | "en";
  name: { es: string; en: string };
  description: { es: string; en: string };
  price: string;
  currency: ExtraCurrency;
  leadTimeHours: number;
  weekdays: number[];
  pick: ExtraPick;
  turnover: "early_check_in" | "late_checkout";
  turnoverTime: boolean;
  dateRange: ExtraInput["dateRange"];
  maxPerStay: number;
  preApproved: boolean;
  visible: boolean;
}

const pickOf = (input: ExtraInput): ExtraPick =>
  input.turnover ? "turnover" : input.needsTime ? "dateTime" : input.needsDate ? "date" : "none";

const fieldsOf = (input: ExtraInput): Fields => ({
  sourceLanguage: input.sourceLanguage,
  name: { es: input.name.es ?? "", en: input.name.en ?? "" },
  description: { es: input.description.es ?? "", en: input.description.en ?? "" },
  price: String(input.price),
  currency: input.currency,
  leadTimeHours: input.leadTimeHours,
  weekdays: input.weekdays,
  pick: pickOf(input),
  turnover: input.turnover ?? "late_checkout",
  turnoverTime: input.turnover !== null && input.needsTime,
  dateRange: input.dateRange,
  maxPerStay: input.maxPerStay,
  preApproved: input.preApproved,
  visible: input.visible,
});

type FieldError = "name" | "price" | "weekdays";

/** Validates like the API's schema and returns the body, or the fields that need fixing. */
export function toInput(fields: Fields): { input: ExtraInput } | { errors: FieldError[] } {
  const errors: FieldError[] = [];
  const name = { es: fields.name.es.trim(), en: fields.name.en.trim() };
  if (!name[fields.sourceLanguage] || name.es.length > 80 || name.en.length > 80) {
    errors.push("name");
  }
  const price = Number(fields.price.replace(",", "."));
  if (
    fields.price.trim() === "" ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > 100_000 ||
    Math.round(price * 100) !== price * 100
  ) {
    errors.push("price");
  }
  if (fields.weekdays.length === 0) errors.push("weekdays");
  if (errors.length > 0) return { errors };
  const turnover = fields.pick === "turnover" ? fields.turnover : null;
  const text = (value: string) => value.trim();
  const description = { es: text(fields.description.es), en: text(fields.description.en) };
  return {
    input: {
      sourceLanguage: fields.sourceLanguage,
      name: { ...(name.es ? { es: name.es } : {}), ...(name.en ? { en: name.en } : {}) },
      description: {
        ...(description.es ? { es: description.es } : {}),
        ...(description.en ? { en: description.en } : {}),
      },
      price,
      currency: fields.currency,
      leadTimeHours: fields.leadTimeHours,
      weekdays: [...fields.weekdays].sort((a, b) => a - b),
      needsDate: fields.pick === "date" || fields.pick === "dateTime",
      needsTime: fields.pick === "dateTime" || (turnover !== null && fields.turnoverTime),
      dateRange: turnover ? "stay" : fields.dateRange,
      maxPerStay: turnover ? 1 : fields.maxPerStay,
      preApproved: fields.preApproved,
      turnover,
      visible: fields.visible,
    },
  };
}

/** A radio among the form's choices, with its title and a line under it. */
function Choice({
  name,
  checked,
  onChange,
  title,
  hint,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="extra-choice">
      <label>
        <input type="radio" name={name} checked={checked} onChange={onChange} />
        <span>
          <strong>{title}</strong>
          {hint ? <span className="muted">{hint}</span> : null}
        </span>
      </label>
      {checked && children ? <div className="extra-choice-more">{children}</div> : null}
    </div>
  );
}

/** A setting with its line under the name, and its switch at the end (spec 039, drawing 20). */
function SwitchRow({
  id,
  title,
  hint,
  checked,
  onChange,
}: {
  id: string;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="extra-rule">
      <div>
        <label htmlFor={id}>{title}</label>
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.checked)}
      />
    </div>
  );
}

/**
 * The extra's page (feature 008 FR-001, FR-002, FR-006; spec 039, drawings 20 and 22): «Qué
 * ofreces» (photo, name, description, the other language, price), «Qué elige el huésped», «Reglas»
 * (notice, most per stay, days, approval without asking, visible in the guide) and, from 1200 px,
 * the card as the guest sees it. «Guardar» sits at the title's end from 1024 px and at the foot of
 * the screen on a phone.
 */
export function ExtraForm({
  locale,
  title,
  initial,
  media,
  house,
  houses,
  back,
  busy,
  error,
  wide,
  onSave,
}: {
  locale: string;
  title: string;
  initial: ExtraInput;
  media: { url: string; smallUrl: string | null } | null;
  /** The house it belongs to; a new extra can move to another of `houses`. */
  house: House;
  houses: House[] | null;
  back: { href: string; label: string };
  busy: boolean;
  /** What went wrong when saving, from the page. */
  error: string | null;
  wide: boolean;
  onSave: (input: ExtraInput, propertyId: string) => void;
}) {
  const t = useTranslations("extras");
  const id = useId();
  const [fields, setFields] = useState<Fields>(() => fieldsOf(initial));
  const [propertyId, setPropertyId] = useState(house.id);
  const [photo, setPhoto] = useState<{ id: string | null; url: string | null }>(() => ({
    id: initial.mediaId ?? null,
    url: media?.url ?? null,
  }));
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const source = fields.sourceLanguage;
  const other = source === "es" ? "en" : "es";
  const [translating, setTranslating] = useState(false);
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) =>
    setFields((current) => ({ ...current, [key]: value }));
  const setText = (key: "name" | "description", language: "es" | "en", value: string) =>
    setFields((current) => ({ ...current, [key]: { ...current[key], [language]: value } }));
  const chosen = houses?.find((item) => item.id === propertyId) ?? house;

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = toInput(fields);
    if ("errors" in result) {
      setErrors(result.errors);
      document.getElementById(`${id}-${result.errors[0]}`)?.focus();
      return;
    }
    setErrors([]);
    onSave({ ...result.input, mediaId: photo.id }, propertyId);
  }

  const fieldError = (field: FieldError) =>
    errors.includes(field) ? (
      <p className="field-error" id={`${id}-${field}-error`}>
        {t(`errorsForm.${field}`)}
      </p>
    ) : null;
  const describedBy = (field: FieldError) =>
    errors.includes(field) ? `${id}-${field}-error` : undefined;
  // The main fields are in the language it was written in; plain «Nombre» when that is the page's.
  const plain = source === (locale === "en" ? "en" : "es");
  const label = (key: "name" | "description", language: "es" | "en") =>
    plain && language === source
      ? t(`fields.${key}`)
      : t(`fields.${key}${language === "es" ? "Es" : "En"}`);
  const shownName = fields.name[source].trim() || title;
  const amount = Number(fields.price.replace(",", "."));
  const shownPrice =
    fields.price.trim() === "" || !Number.isFinite(amount)
      ? ""
      : amount === 0
        ? t("free")
        : formatMoney(locale, amount, fields.currency);
  const save = (
    <button type="submit" className="button button-primary" disabled={busy}>
      {busy ? t("saving") : t("save")}
    </button>
  );

  return (
    <form className="extra-page" aria-labelledby={`${id}-title`} onSubmit={submit} noValidate>
      <header className="extra-page-header">
        <div>
          <BackLink href={back.href} label={back.label} />
          <h1 id={`${id}-title`}>{title}</h1>
          <p className="muted">{chosen.name}</p>
        </div>
        {wide ? (
          <div className="extra-page-actions">
            <Link className="button button-secondary" href={back.href}>
              {t("cancel")}
            </Link>
            {save}
          </div>
        ) : null}
      </header>
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="extra-page-grid">
        <section className="extra-section extra-offer" aria-labelledby={`${id}-offer`}>
          <h2 id={`${id}-offer`}>{t("form.offer")}</h2>
          {houses && houses.length > 1 ? (
            <>
              <label htmlFor={`${id}-house`}>{t("fields.property")}</label>
              <select
                id={`${id}-house`}
                value={propertyId}
                onChange={(event) => setPropertyId(event.target.value)}
              >
                {houses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </>
          ) : null}
          <div className="extra-photo-frame">
            {photo.url ? (
              <img src={photo.url} alt="" width={640} height={360} />
            ) : (
              <span className="extra-photo-none">
                <Icon data={camera} size={28} />
              </span>
            )}
            <MediaUploadButton
              propertyId={propertyId}
              kind="image"
              label={photo.id ? t("fields.photoChange") : t("fields.photoAdd")}
              disabled={busy}
              onError={setPhotoError}
              onReady={async (ready) =>
                setPhoto({ id: ready.id, url: ready.urls.large ?? ready.urls.small ?? null })
              }
            />
          </div>
          {photoError ? (
            <p className="field-error" role="alert">
              {photoError}
            </p>
          ) : null}
          {photo.id ? (
            <button
              type="button"
              className="button-link extra-photo-remove"
              onClick={() => setPhoto({ id: null, url: null })}
            >
              {t("fields.photoRemove")}
            </button>
          ) : null}

          <label htmlFor={`${id}-name`}>{label("name", source)}</label>
          <input
            id={`${id}-name`}
            value={fields.name[source]}
            maxLength={80}
            aria-invalid={errors.includes("name") || undefined}
            aria-describedby={describedBy("name")}
            onChange={(event) => setText("name", source, event.target.value)}
          />
          {fieldError("name")}
          <label htmlFor={`${id}-description`}>{label("description", source)}</label>
          <textarea
            id={`${id}-description`}
            value={fields.description[source]}
            maxLength={500}
            rows={3}
            onChange={(event) => setText("description", source, event.target.value)}
          />

          <div className="extra-translation">
            <div>
              <strong>{t(`fields.in.${other}`)}</strong>
              <span className="muted">{fields.name[other].trim() || t("fields.untranslated")}</span>
            </div>
            <button
              type="button"
              className="button-link"
              aria-expanded={translating}
              aria-controls={`${id}-translation`}
              onClick={() => setTranslating(!translating)}
            >
              {t.rich("fields.translate", {
                h: (chunks) => <span className="visually-hidden">{chunks}</span>,
                language: t(`fields.in.${other}`),
              })}
            </button>
          </div>
          <div id={`${id}-translation`} hidden={!translating}>
            <label htmlFor={`${id}-name-other`}>{label("name", other)}</label>
            <input
              id={`${id}-name-other`}
              value={fields.name[other]}
              maxLength={80}
              aria-describedby={`${id}-other-hint`}
              onChange={(event) => setText("name", other, event.target.value)}
            />
            <label htmlFor={`${id}-description-other`}>{label("description", other)}</label>
            <textarea
              id={`${id}-description-other`}
              value={fields.description[other]}
              maxLength={500}
              rows={3}
              aria-describedby={`${id}-other-hint`}
              onChange={(event) => setText("description", other, event.target.value)}
            />
            <p className="field-hint" id={`${id}-other-hint`}>
              {t("fields.nameHint")}
            </p>
          </div>

          <label htmlFor={`${id}-price`}>{t("fields.price")}</label>
          <div className="extra-price-fields">
            <label className="visually-hidden" htmlFor={`${id}-currency`}>
              {t("fields.currency")}
            </label>
            <select
              id={`${id}-currency`}
              value={fields.currency}
              onChange={(event) => set("currency", event.target.value as ExtraCurrency)}
            >
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
            <input
              id={`${id}-price`}
              inputMode="decimal"
              value={fields.price}
              aria-invalid={errors.includes("price") || undefined}
              aria-describedby={describedBy("price")}
              onChange={(event) => set("price", event.target.value)}
            />
          </div>
          {fieldError("price")}
        </section>

        <div className="extra-page-middle">
          <fieldset className="extra-section extra-picks">
            <legend>
              <h2>{t("form.picks")}</h2>
            </legend>
            <Choice
              name={`${id}-pick`}
              checked={fields.pick === "dateTime"}
              onChange={() => set("pick", "dateTime")}
              title={t("picks.dateTime")}
              hint={t("picks.dateTimeHint")}
            >
              <DateRange id={id} fields={fields} set={set} />
            </Choice>
            <Choice
              name={`${id}-pick`}
              checked={fields.pick === "date"}
              onChange={() => set("pick", "date")}
              title={t("picks.date")}
              hint={t("picks.dateHint")}
            >
              <DateRange id={id} fields={fields} set={set} />
            </Choice>
            <Choice
              name={`${id}-pick`}
              checked={fields.pick === "turnover"}
              onChange={() => set("pick", "turnover")}
              title={t("picks.turnover")}
              hint={t("picks.turnoverHint")}
            >
              <fieldset className="choices">
                <legend className="visually-hidden">{t("fields.turnoverDay")}</legend>
                {(["early_check_in", "late_checkout"] as const).map((value) => (
                  <label key={value} className="checkbox">
                    <input
                      type="radio"
                      name={`${id}-turnover`}
                      checked={fields.turnover === value}
                      onChange={() => set("turnover", value)}
                    />
                    {t(value === "early_check_in" ? "fields.whenEarly" : "fields.whenLate")}
                  </label>
                ))}
              </fieldset>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={fields.turnoverTime}
                  onChange={(event) => set("turnoverTime", event.target.checked)}
                />
                {t("fields.timeWithTurnover")}
              </label>
            </Choice>
            <Choice
              name={`${id}-pick`}
              checked={fields.pick === "none"}
              onChange={() => set("pick", "none")}
              title={t("picks.none")}
              hint={t("picks.noneHint")}
            />
          </fieldset>

          <section className="extra-section extra-rules-card" aria-labelledby={`${id}-rules`}>
            <h2 id={`${id}-rules`}>{t("form.rules")}</h2>
            <div className="extra-rule">
              <label htmlFor={`${id}-lead`}>{t("fields.leadTime")}</label>
              <select
                id={`${id}-lead`}
                value={fields.leadTimeHours}
                onChange={(event) => set("leadTimeHours", Number(event.target.value))}
              >
                {[...new Set<number>([...LEAD_TIMES, fields.leadTimeHours])]
                  .sort((a, b) => a - b)
                  .map((hours) => (
                    <option key={hours} value={hours}>
                      {t("fields.leadOption", { hours })}
                    </option>
                  ))}
              </select>
            </div>
            {fields.pick === "turnover" ? null : (
              <div className="extra-rule">
                <label htmlFor={`${id}-max`}>{t("fields.maxPerStay")}</label>
                <select
                  id={`${id}-max`}
                  value={fields.maxPerStay}
                  onChange={(event) => set("maxPerStay", Number(event.target.value))}
                >
                  {MAX_PER_STAY.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <fieldset className="extra-days" aria-describedby={describedBy("weekdays")}>
              <legend>{t("fields.weekdays")}</legend>
              <div>
                {WEEKDAYS.map((day, index) => (
                  <label key={day}>
                    <input
                      id={index === 0 ? `${id}-weekdays` : undefined}
                      type="checkbox"
                      checked={fields.weekdays.includes(day)}
                      onChange={(event) =>
                        set(
                          "weekdays",
                          event.target.checked
                            ? [...fields.weekdays, day]
                            : fields.weekdays.filter((value) => value !== day),
                        )
                      }
                    />
                    <span className="extra-day">{t(`weekdayLetters.${day}`)}</span>
                    <span className="visually-hidden">, {t(`weekdayLong.${day}`)}</span>
                  </label>
                ))}
              </div>
              {fieldError("weekdays")}
            </fieldset>
            <SwitchRow
              id={`${id}-pre`}
              title={t("fields.preApproved")}
              hint={t("fields.preApprovedHint")}
              checked={fields.preApproved}
              onChange={(value) => set("preApproved", value)}
            />
            <SwitchRow
              id={`${id}-visible`}
              title={t("fields.visible")}
              hint={t("fields.visibleHint")}
              checked={fields.visible}
              onChange={(value) => set("visible", value)}
            />
            <p className="field-hint extra-policy">{t("policy")}</p>
          </section>
        </div>

        <section className="extra-preview" aria-labelledby={`${id}-preview`}>
          <h2 id={`${id}-preview`}>{t("form.preview")}</h2>
          <div className="extra-preview-card">
            {photo.url ? <img src={photo.url} alt="" width={640} height={300} /> : null}
            <div>
              <p className="extra-preview-title">
                <strong>{shownName}</strong>
                <strong>{shownPrice}</strong>
              </p>
              {fields.description[source].trim() ? (
                <p className="muted">{fields.description[source].trim()}</p>
              ) : null}
              <span className="extra-preview-ask" aria-hidden="true">
                {t("form.ask")}
              </span>
            </div>
          </div>
        </section>
      </div>
      {wide ? null : <SaveBar>{save}</SaveBar>}
    </form>
  );
}

/** For a date: within the stay, or from today until arrival (arrival services). */
function DateRange({
  id,
  fields,
  set,
}: {
  id: string;
  fields: Fields;
  set: <K extends keyof Fields>(key: K, value: Fields[K]) => void;
}) {
  const t = useTranslations("extras");
  return (
    <fieldset className="choices">
      <legend>{t("fields.dateRange")}</legend>
      {(["stay", "before_arrival"] as const).map((value) => (
        <label key={value} className="checkbox">
          <input
            type="radio"
            name={`${id}-range`}
            checked={fields.dateRange === value}
            onChange={() => set("dateRange", value)}
          />
          {t(value === "stay" ? "fields.dateRangeStay" : "fields.dateRangeBefore")}
        </label>
      ))}
    </fieldset>
  );
}
