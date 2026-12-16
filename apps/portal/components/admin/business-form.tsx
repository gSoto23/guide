"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AdminZone, BusinessDetail } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import {
  businessBody,
  businessFieldErrors,
  CATEGORIES,
  emptyBusinessForm,
  formFromDetail,
  zoneOfPin,
  type BusinessCategory,
  type BusinessFormState,
} from "@/lib/admin/businesses";
import { focusSoon } from "@/lib/admin/focus";
import { useSubmissionKey } from "@/lib/admin/submission-key";
import { problemOf } from "@/lib/properties-api";
import { AddressFields } from "../properties/address-fields";
import { MapPicker } from "../properties/map-picker";
import { useAdminWrite } from "./admin-actions";
import { HoursEditor } from "./hours-editor";

/** Today in Costa Rica, the latest contract date (the API checks it too). */
function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
}

/**
 * «Nuevo comercio» and «Editar comercio» (spec 027 US2, FR-014, FR-015): category, zone, contract
 * date, the written address and pin (the 026 fields shared with «Editar datos de la casa»), hours,
 * links and booking settings. Errors show by their field and in a summary at the top.
 */
export function BusinessForm({
  locale,
  mapsKey,
  nonce,
  detail,
  onSaved,
  onCancel,
  onConflict,
  focusOnOpen = false,
}: {
  locale: string;
  mapsKey: string | null;
  nonce?: string;
  /** The business being edited; none for a new one. */
  detail?: BusinessDetail;
  onSaved: (saved: BusinessDetail) => void;
  onCancel?: () => void;
  /** Someone else saved the business meanwhile: the page reloads it and says so. */
  onConflict?: () => void;
  /** Opened from «Editar»: focus goes to the first field once the form shows. */
  focusOnOpen?: boolean;
}) {
  const t = useTranslations("admin.businesses.form");
  const errors = useTranslations("errors");
  const common = useTranslations("common");
  const write = useAdminWrite();
  const submission = useSubmissionKey();
  const [zones, setZones] = useState<AdminZone[] | null>(null);
  const [form, setForm] = useState<BusinessFormState | null>(
    detail ? formFromDetail(detail) : null,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [zonesTry, setZonesTry] = useState(0);
  const firstField = useRef<HTMLInputElement>(null);
  const ready = Boolean(form && zones);

  useEffect(() => {
    if (ready && focusOnOpen) firstField.current?.focus();
  }, [ready, focusOnOpen]);

  useEffect(() => {
    let cancelled = false;
    apiFetch<AdminZone[]>("/api/v1/admin/zones").then(
      (list) => {
        if (cancelled) return;
        setZones(list);
        setForm((current) => current ?? emptyBusinessForm());
      },
      () => {
        if (!cancelled) setMessage(errors("internal_error"));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [errors, zonesTry]);

  if (!form || !zones) {
    return message ? (
      <div className="alert alert-error" role="alert">
        <p>{message}</p>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setMessage(null);
            setZonesTry((count) => count + 1);
          }}
        >
          {common("retry")}
        </button>
      </div>
    ) : (
      <p className="muted" role="status">
        {t("loading")}
      </p>
    );
  }

  const set = (patch: Partial<BusinessFormState>) =>
    setForm((current) => (current ? { ...current, ...patch } : current));
  const errorOf = (name: string) => fieldErrors?.[name]?.[0];
  const fieldError = (name: string) => {
    const code = errorOf(name);
    return code ? (
      <span className="field-error" id={`business-${name.replace(/\./g, "-")}-error`}>
        {t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.invalid")}
      </span>
    ) : null;
  };
  const described = (name: string) =>
    errorOf(name) ? `business-${name.replace(/\./g, "-")}-error` : undefined;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setMessage(null);
    setFieldErrors(undefined);
    try {
      const body = businessBody(form);
      const saved = await write(() =>
        detail
          ? apiFetch<BusinessDetail>(`/api/v1/admin/businesses/${detail.id}`, {
              method: "PUT",
              body: { ...body, revision: detail.revision },
            })
          : // A retry of the same new business reuses its key, so it is made once.
            apiFetch<BusinessDetail>("/api/v1/admin/businesses", {
              method: "POST",
              body,
              headers: submission.headersFor(body),
            }),
      );
      if (!saved) return;
      submission.reset();
      onSaved(saved);
    } catch (caught) {
      const problem = problemOf(caught);
      const fields = businessFieldErrors(problem);
      if (fields) {
        setFieldErrors(fields);
        setMessage(t("fixErrors"));
        focusSoon("business-form-summary");
      } else if (problem?.code === "version_conflict" && onConflict) {
        onConflict();
      } else if (problem?.code === "version_conflict") {
        setMessage(t("conflict"));
      } else {
        const code = problem?.code ?? "internal_error";
        setMessage(errors.has(code) ? errors(code) : errors("internal_error"));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="business-form" onSubmit={(event) => void save(event)} noValidate>
      {message ? (
        <p
          className="alert alert-error"
          role="alert"
          tabIndex={-1}
          data-focus="business-form-summary"
        >
          {message}
        </p>
      ) : null}

      <fieldset>
        <legend>{t("basics")}</legend>
        <label>
          {t("name")}
          <input
            id="business-name"
            ref={firstField}
            required
            maxLength={80}
            value={form.name}
            aria-invalid={Boolean(errorOf("name"))}
            aria-describedby={described("name")}
            onChange={(event) => set({ name: event.target.value })}
          />
          {fieldError("name")}
        </label>
        <div className="field-row">
          <label>
            {t("category")}
            <select
              id="business-category"
              value={form.category}
              aria-invalid={Boolean(errorOf("category"))}
              aria-describedby={described("category")}
              onChange={(event) => set({ category: event.target.value as BusinessCategory })}
            >
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t(`categories.${category}`)}
                </option>
              ))}
            </select>
            {fieldError("category")}
          </label>
        </div>
        <label>
          {t("contract")}
          <input
            id="business-contractSignedOn"
            className="field-short"
            type="date"
            max={today()}
            value={form.contractSignedOn}
            aria-invalid={Boolean(errorOf("contractSignedOn"))}
            aria-describedby={described("contractSignedOn")}
            onChange={(event) => set({ contractSignedOn: event.target.value })}
          />
          {fieldError("contractSignedOn")}
        </label>
      </fieldset>

      <fieldset>
        <legend>{t("address")}</legend>
        <AddressFields
          value={form}
          onChange={(next) =>
            set({
              districtCode: next.districtCode,
              line1: next.line1,
              postalCode: next.postalCode,
            })
          }
          errors={fieldErrors}
          withUnit={false}
        />
      </fieldset>

      <MapPicker
        id="business-pin"
        legend={t("pin")}
        value={form.pin}
        onChange={(pin) => set({ pin })}
        mapsKey={mapsKey}
        nonce={nonce}
        locale={locale}
        error={
          errorOf("pin") || errorOf("pin.latitude") || errorOf("pin.longitude")
            ? t("errors.invalid")
            : undefined
        }
      />
      {/* Spec 028 FR-007: the zone comes from the pin when the business is saved. */}
      <p className="muted" id="business-zone" aria-live="polite">
        {t("zone", {
          name: zoneOfPin(zones, form.pin, detail?.demo ?? false)?.name ?? t("noZone"),
        })}
      </p>

      <HoursEditor
        value={form.hours}
        onChange={(hours) => set({ hours })}
        serverErrors={fieldErrors}
      />

      <fieldset>
        <legend>{t("links")}</legend>
        <p className="field-hint">{t("linksHelp")}</p>
        {(["instagram", "tiktok", "website"] as const).map((kind) => (
          <label key={kind}>
            {t(`link.${kind}`)}
            <input
              id={`business-links-${kind}`}
              type="url"
              inputMode="url"
              maxLength={300}
              placeholder={t(`linkPlaceholder.${kind}`)}
              value={form[kind]}
              aria-invalid={Boolean(errorOf(`links.${kind}`))}
              aria-describedby={described(`links.${kind}`)}
              onChange={(event) => set({ [kind]: event.target.value })}
            />
            {fieldError(`links.${kind}`)}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>{t("booking")}</legend>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.bookingEnabled}
            onChange={(event) => set({ bookingEnabled: event.target.checked })}
          />
          {t("bookingEnabled")}
        </label>
        <label>
          {t("whatsapp")}
          <input
            id="business-booking-whatsapp"
            className="field-short"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            maxLength={30}
            value={form.whatsapp}
            aria-invalid={Boolean(errorOf("booking.whatsapp"))}
            aria-describedby={["business-whatsapp-help", described("booking.whatsapp")]
              .filter(Boolean)
              .join(" ")}
            onChange={(event) => set({ whatsapp: event.target.value })}
          />
          <span className="field-hint" id="business-whatsapp-help">
            {t("whatsappHelp")}
          </span>
          {fieldError("booking.whatsapp")}
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.asksTime}
            onChange={(event) => set({ asksTime: event.target.checked })}
          />
          {t("asksTime")}
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.asksParty}
            onChange={(event) => set({ asksParty: event.target.checked })}
          />
          {t("asksParty")}
        </label>
      </fieldset>

      {detail ? null : <p className="muted">{t("photosLater")}</p>}

      <div className="actions">
        {/* Spec 036a FR-035 (D-21): the form's one filled button. */}
        <button type="submit" className="button button-primary" disabled={saving}>
          {saving ? t("saving") : detail ? t("save") : t("create")}
        </button>
        {onCancel ? (
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        ) : null}
      </div>
    </form>
  );
}
