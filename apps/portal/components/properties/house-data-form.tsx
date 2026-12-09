"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { HouseData, HouseDataSaved } from "@guidesk/contracts";
import { countryOptions } from "@/lib/countries";
import {
  errorSummary,
  fieldId,
  formFromHouse,
  houseBody,
  NOTE_LIMIT,
  noteLeft,
  type HouseForm,
} from "@/lib/house-data";
import { problemOf } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { AccessMethodField } from "./access-method-field";
import { AddressFields } from "./address-fields";
import { MapPicker } from "./map-picker";

/**
 * «Editar datos de la casa» (spec 026 US2, FR-016 to FR-021): times, Wi-Fi, the access method and
 * its codes, the check-in note, the address, the pin and the nearest health center, saved at once.
 * Errors show by the field and in a summary at the top. Read-only for «Invitado».
 */
export function HouseDataForm({
  locale,
  propertyId,
  mapsKey,
  nonce,
}: {
  locale: string;
  propertyId: string;
  mapsKey: string | null;
  nonce?: string;
}) {
  const t = useTranslations("properties.house");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();
  const [saved, setSaved] = useState<HouseData | null>(null);
  const [form, setForm] = useState<HouseForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>();
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [noteWarning, setNoteWarning] = useState(false);
  const [saving, setSaving] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  const path = `/properties/${propertyId}/house`;

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api.get<HouseData>(path, controller.signal).then(
      (data) => {
        setSaved(data);
        setForm(formFromHouse(data));
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const code = problemOf(error)?.code;
        setMessage({
          kind: "error",
          text: errors(code === "not_found" ? "not_found" : "internal_error"),
        });
      },
    );
    return () => controller.abort();
  }, [workspace, path, errors]);

  if (!workspace || (!form && !message)) return <LoadingSkeleton label={t("loading")} />;
  if (!form || !saved) return <p className="alert alert-error">{message?.text}</p>;
  const readOnly = !workspace.canManage;
  const set = (changes: Partial<HouseForm>) => setForm({ ...form, ...changes });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !form || !saved || saving || readOnly) return;
    setSaving(true);
    setMessage(null);
    setFieldErrors(undefined);
    try {
      const result = await run(() =>
        workspace.api.put<HouseDataSaved>(path, houseBody(form, saved)),
      );
      if (!result) return;
      const { warnings, ...data } = result;
      setSaved(data);
      setForm(formFromHouse(data));
      setNoteWarning(warnings.noteHasCode);
      setMessage({ kind: "info", text: t("saved") });
    } catch (error) {
      const problem = problemOf(error);
      if (problem?.code === "validation_failed" && problem.fields) {
        setFieldErrors(problem.fields);
        requestAnimationFrame(() => summary.current?.focus());
      } else if (problem?.code === "unknown_district") {
        setFieldErrors({ "address.districtCode": ["unknown_district"] });
        requestAnimationFrame(() => summary.current?.focus());
      } else {
        setMessage({
          kind: "error",
          text:
            problem?.code === "version_conflict"
              ? t("conflict")
              : errors(
                  problem && ["forbidden", "mfa_enrollment_required"].includes(problem.code)
                    ? problem.code
                    : "internal_error",
                ),
        });
      }
    } finally {
      setSaving(false);
    }
  }

  const invalid = errorSummary(fieldErrors);
  const error = (name: string) =>
    fieldErrors?.[name]?.length ? (
      <span className="field-error" id={`${fieldId(name)}-error`}>
        {t("invalid")}
      </span>
    ) : null;
  const left = noteLeft(form.checkInNote);
  const costaRica = form.country === "CR";

  return (
    <form onSubmit={save} className="house-form" noValidate>
      {invalid.length > 0 ? (
        <div className="alert alert-error" role="alert" tabIndex={-1} ref={summary}>
          <p>{t("errorSummary", { count: invalid.length })}</p>
          <ul>
            {invalid.map((field) => (
              <li key={field}>
                <a href={`#${fieldId(field)}`}>{t(`fields.${field.split(".")[0]}`)}</a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {message ? (
        <p
          className={`alert ${message.kind === "error" ? "alert-error" : "alert-info"}`}
          role="status"
        >
          {message.text}
        </p>
      ) : null}
      {readOnly ? <p className="muted">{t("readOnly")}</p> : null}

      <fieldset disabled={readOnly}>
        <legend>{t("times")}</legend>
        <div className="field-row">
          <label>
            {t("checkIn")}
            <input
              id="house-checkInTime"
              type="time"
              value={form.checkInTime}
              onChange={(event) => set({ checkInTime: event.target.value })}
            />
            {error("checkInTime")}
          </label>
          <label>
            {t("checkout")}
            <input
              id="house-checkoutTime"
              type="time"
              value={form.checkoutTime}
              onChange={(event) => set({ checkoutTime: event.target.value })}
            />
            {error("checkoutTime")}
          </label>
        </div>
      </fieldset>

      <fieldset disabled={readOnly}>
        <legend>{t("wifi")}</legend>
        <label>
          {t("network")}
          <input
            id="house-wifi-network"
            maxLength={64}
            autoComplete="off"
            value={form.wifiNetwork}
            onChange={(event) => set({ wifiNetwork: event.target.value })}
          />
          {error("wifi.network")}
        </label>
        <label>
          {t("password")}
          {saved.wifi.password?.set ? <span className="muted"> · {t("passwordSaved")}</span> : null}
          <input
            id="house-wifi-password-value"
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder={saved.wifi.password?.set ? "••••" : undefined}
            aria-describedby="house-wifi-password-help"
            value={form.codes.wifi}
            onChange={(event) => set({ codes: { ...form.codes, wifi: event.target.value } })}
          />
          <span className="muted" id="house-wifi-password-help">
            {saved.wifi.password?.set ? t("passwordReplace") : t("passwordHelp")}
          </span>
          {error("wifi.password.value")}
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={form.wifiPublic}
            onChange={(event) => set({ wifiPublic: event.target.checked })}
          />
          {t("passwordPublic")}
        </label>
      </fieldset>

      <AccessMethodField
        method={form.accessMethod}
        onMethod={(accessMethod) => set({ accessMethod })}
        codes={form.codes}
        onCode={(code, value) => set({ codes: { ...form.codes, [code]: value } })}
        saved={saved.codes}
        readOnly={readOnly}
        errors={fieldErrors}
      />

      <fieldset disabled={readOnly}>
        <legend>{t("note")}</legend>
        <label>
          <span className="visually-hidden">{t("note")}</span>
          <textarea
            id="house-checkInNote"
            rows={3}
            value={form.checkInNote}
            aria-describedby="house-checkInNote-count house-checkInNote-help"
            aria-invalid={left < 0 || Boolean(fieldErrors?.checkInNote)}
            onChange={(event) => {
              setNoteWarning(false);
              set({ checkInNote: event.target.value });
            }}
          />
        </label>
        <span className="muted" id="house-checkInNote-help">
          {t("noteHelp")}
        </span>{" "}
        <span
          id="house-checkInNote-count"
          className={left < 0 ? "field-error" : "muted"}
          aria-live="polite"
        >
          {t("noteLeft", { count: left, limit: NOTE_LIMIT })}
        </span>
        {noteWarning ? (
          <p className="field-warning" role="status">
            {t("noteHasCode")}
          </p>
        ) : null}
        {error("checkInNote")}
      </fieldset>

      <fieldset disabled={readOnly}>
        <legend>{t("addressTitle")}</legend>
        <label>
          {t("country")}
          <select
            id="house-address-country"
            value={form.country}
            onChange={(event) => set({ country: event.target.value })}
          >
            <option value="">—</option>
            {countryOptions(locale).map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </label>
        {costaRica ? (
          <AddressFields
            value={form}
            onChange={(next) => set(next)}
            errors={fieldErrors}
            disabled={readOnly}
          />
        ) : (
          <>
            <label>
              {t("line1")}
              <input
                id="house-address-line1"
                maxLength={200}
                value={form.line1}
                onChange={(event) => set({ line1: event.target.value })}
              />
            </label>
            <div className="field-row field-row-3">
              <label>
                {t("city")}
                <input
                  id="house-address-city"
                  maxLength={120}
                  value={form.city}
                  onChange={(event) => set({ city: event.target.value })}
                />
              </label>
              <label>
                {t("region")}
                <input
                  id="house-address-region"
                  maxLength={120}
                  value={form.region}
                  onChange={(event) => set({ region: event.target.value })}
                />
              </label>
              <label>
                {t("postalCode")}
                <input
                  id="house-address-postalCode"
                  maxLength={20}
                  value={form.postalCode}
                  onChange={(event) => set({ postalCode: event.target.value })}
                />
              </label>
            </div>
          </>
        )}
      </fieldset>

      <MapPicker
        id="house-pin"
        legend={t("pin")}
        value={form.pin}
        onChange={(pin) => set({ pin })}
        mapsKey={mapsKey}
        nonce={nonce}
        locale={locale}
        disabled={readOnly}
      />

      <fieldset disabled={readOnly}>
        <legend>{t("health.title")}</legend>
        <p className="muted">{t("health.help")}</p>
        <label>
          {t("health.name")}
          <input
            id="house-healthCenter-name"
            maxLength={80}
            value={form.healthName}
            onChange={(event) => set({ healthName: event.target.value })}
          />
          {error("healthCenter.name")}
        </label>
        <div className="field-row">
          <label>
            {t("health.phone")}
            <input
              id="house-healthCenter-phone"
              type="tel"
              maxLength={30}
              value={form.healthPhone}
              onChange={(event) => set({ healthPhone: event.target.value })}
            />
            {error("healthCenter.phone")}
          </label>
          <label>
            {t("health.hours")}
            <input
              id="house-healthCenter-hours"
              maxLength={80}
              value={form.healthHours}
              onChange={(event) => set({ healthHours: event.target.value })}
            />
          </label>
        </div>
      </fieldset>
      <MapPicker
        id="house-healthCenter-pin"
        legend={t("health.location")}
        value={form.healthPin}
        onChange={(healthPin) => set({ healthPin })}
        mapsKey={mapsKey}
        locale={locale}
        withMap={false}
        disabled={readOnly}
      />

      {readOnly ? null : (
        <button type="submit" className="button button-primary" disabled={saving}>
          {saving ? t("saving") : t("save")}
        </button>
      )}
      {dialog}
    </form>
  );
}
