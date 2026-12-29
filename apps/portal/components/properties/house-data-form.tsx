"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { HouseCodeSaved, HouseData, HouseDataSaved } from "@guidesk/contracts";
import { countryOptions } from "@/lib/countries";
import {
  errorsOf,
  errorSummary,
  fieldId,
  formErrors,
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
import { FormSection } from "../form-section";
import { SaveBar } from "../save-bar";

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
  const access = useTranslations("properties.house.access");
  const supportText = useTranslations("support.house");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();
  const [saved, setSaved] = useState<HouseData | null>(null);
  const [form, setForm] = useState<HouseForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>();
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [noteWarning, setNoteWarning] = useState(false);
  /** Support writes the note without reading it: «Cambiar» opens an empty box (spec 046 B3). */
  const [changingNote, setChangingNote] = useState(false);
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
  const support = workspace.role === "support";
  const noteHidden = support && saved.checkInNoteSet && !changingNote;
  // Support never shares the password; it may keep a shared one shared, or stop sharing it (B1).
  const publicLocked = support && !saved.wifi.password?.public;
  // From the latest form: a pasted link or a location arrives after a wait, and a copy of the form
  // from when the button was pressed would undo what the host typed meanwhile.
  const set = (changes: Partial<HouseForm>) =>
    setForm((current) => (current ? { ...current, ...changes } : current));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !form || !saved || saving || readOnly) return;
    setMessage(null);
    const local = formErrors(form);
    setFieldErrors(local);
    const pin = form.pin;
    if (local || !pin) {
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setSaving(true);
    try {
      const result = await run(() =>
        workspace.api.put<HouseDataSaved>(path, houseBody({ ...form, pin }, saved, { support })),
      );
      if (!result) return;
      const { warnings, ...data } = result;
      setSaved(data);
      setForm(formFromHouse(data));
      setChangingNote(false);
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

  /**
   * Spec 044 FR-B07 («Usarlo en la llegada»): puts the one saved code of a kind in its empty slot.
   * The server picks it; the form keeps what the host typed and takes the new access method.
   */
  async function applySavedCode(slot: HouseCodeSaved["slot"]) {
    if (!workspace || readOnly) return;
    setMessage(null);
    try {
      const used = await run(() =>
        workspace.api.post<HouseCodeSaved>(`${path}/code/saved`, { slot }),
      );
      if (!used) return;
      const data = await workspace.api.get<HouseData>(path);
      setSaved(data);
      set({ accessMethod: data.accessMethod ?? "" });
      setNoteWarning(used.warnings.noteHasCode);
      setMessage({ kind: "info", text: t("savedCodeUsed") });
    } catch (error) {
      const code = problemOf(error)?.code;
      setMessage({
        kind: "error",
        text: errors(
          code && ["forbidden", "mfa_enrollment_required"].includes(code) ? code : "internal_error",
        ),
      });
    }
  }

  const left = noteLeft(form.checkInNote);
  const costaRica = form.country === "CR";
  const invalid = errorSummary(fieldErrors, costaRica);
  const hasError = (name: string) => errorsOf(fieldErrors, name, costaRica).length > 0;
  const error = (name: string) =>
    hasError(name) ? (
      <span className="field-error" id={`${fieldId(name)}-error`}>
        {errorsOf(fieldErrors, name).includes("name_required")
          ? t("health.nameRequired")
          : t("invalid")}
      </span>
    ) : null;
  const fieldName = (field: string) => {
    const key = `fields.${field.split(".")[0]}`;
    return t.has(key) ? t(key) : field;
  };
  // Spec 039 (the auditor's condition 4): the public example stay's house shows its codes to anyone.
  const publicExample = saved.publicExample ? (
    <p className="field-warning">{t("publicExample")}</p>
  ) : null;

  return (
    <form onSubmit={save} className="house-form" noValidate>
      {invalid.length > 0 ? (
        <div className="alert alert-error" role="alert" tabIndex={-1} ref={summary}>
          <p>{t("errorSummary", { count: invalid.length })}</p>
          <ul>
            {invalid.map((field) => (
              <li key={field}>
                <a href={`#${fieldId(field)}`}>{fieldName(field)}</a>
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
      {!readOnly && !support
        ? saved.savedCodes.map(({ slot, count }) => (
            <div key={slot} className="alert alert-warning saved-code">
              <p>{t(`savedCode.${slot}`, { count })}</p>
              {count === 1 ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => void applySavedCode(slot)}
                >
                  {slot === "wifi_password" ? t("useSavedWifi") : t("useSavedCode")}
                </button>
              ) : (
                <Link href={`/${locale}/properties/${propertyId}/guide/locked-fields`}>
                  {t("reviewSavedCodes")}
                </Link>
              )}
            </div>
          ))
        : null}

      <FormSection title={t("times")} description={t("sections.timesHelp")} disabled={readOnly}>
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
      </FormSection>

      <FormSection title={t("wifi")} description={t("sections.wifiHelp")} disabled={readOnly}>
        {publicExample}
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
          <span className="field-hint" id="house-wifi-password-help">
            {saved.wifi.password?.set ? t("passwordReplace") : t("passwordHelp")}
          </span>
          {error("wifi.password.value")}
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={form.wifiPublic}
            disabled={publicLocked}
            aria-describedby={publicLocked ? "house-wifi-public-help" : undefined}
            onChange={(event) => set({ wifiPublic: event.target.checked })}
          />
          {t("passwordPublic")}
        </label>
        {publicLocked ? (
          <span className="field-hint" id="house-wifi-public-help">
            {t("passwordPublicHostOnly")}
          </span>
        ) : null}
      </FormSection>

      <FormSection title={t("sections.access")} description={t("sections.accessHelp")}>
        {publicExample}
        <AccessMethodField
          method={form.accessMethod}
          onMethod={(accessMethod) => set({ accessMethod })}
          codes={form.codes}
          onCode={(code, value) => set({ codes: { ...form.codes, [code]: value } })}
          remove={form.remove}
          onRemove={(code, remove) => set({ remove: { ...form.remove, [code]: remove } })}
          saved={saved.codes}
          readOnly={readOnly}
          canRemove={!support}
          errors={fieldErrors}
        />
      </FormSection>

      <FormSection title={t("note")} disabled={readOnly}>
        {noteHidden ? (
          <p className="covered-value" id="house-checkInNote">
            <span aria-hidden="true">••••</span> {supportText("hiddenFeminine")}{" "}
            <button type="button" className="button-link" onClick={() => setChangingNote(true)}>
              {access("change")}
            </button>
          </p>
        ) : null}
        <label hidden={noteHidden}>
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
      </FormSection>

      <FormSection
        title={t("addressTitle")}
        description={t("sections.addressHelp")}
        disabled={readOnly}
      >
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
                autoComplete="address-line1"
                aria-invalid={hasError("address.line1")}
                value={form.line1}
                onChange={(event) => set({ line1: event.target.value })}
              />
              {error("address.line1")}
            </label>
            <label>
              {t("address.unit")}
              <input
                id="house-address-unit"
                maxLength={100}
                autoComplete="address-line2"
                aria-invalid={hasError("address.unit")}
                value={form.unit}
                onChange={(event) => set({ unit: event.target.value })}
              />
              {error("address.unit")}
            </label>
            <div className="field-row field-row-3">
              <label>
                {t("city")}
                <input
                  id="house-address-city"
                  maxLength={120}
                  autoComplete="address-level2"
                  aria-invalid={hasError("address.city")}
                  value={form.city}
                  onChange={(event) => set({ city: event.target.value })}
                />
                {error("address.city")}
              </label>
              <label>
                {t("region")}
                <input
                  id="house-address-region"
                  maxLength={120}
                  autoComplete="address-level1"
                  aria-invalid={hasError("address.region")}
                  value={form.region}
                  onChange={(event) => set({ region: event.target.value })}
                />
                {error("address.region")}
              </label>
              <label>
                {t("postalCode")}
                <input
                  id="house-address-postalCode"
                  maxLength={20}
                  autoComplete="postal-code"
                  aria-invalid={hasError("address.postalCode")}
                  value={form.postalCode}
                  onChange={(event) => set({ postalCode: event.target.value })}
                />
                {error("address.postalCode")}
              </label>
            </div>
          </>
        )}

        <MapPicker
          id="house-pin"
          legend={t("pin")}
          place="house"
          required
          value={form.pin}
          onChange={(pin) => set({ pin })}
          mapsKey={mapsKey}
          nonce={nonce}
          locale={locale}
          disabled={readOnly}
          error={
            errorsOf(fieldErrors, "pin").includes("pin_required")
              ? t("pinRequired")
              : hasError("pin")
                ? t("invalid")
                : undefined
          }
        />
      </FormSection>

      <FormSection title={t("health.title")} description={t("health.help")} disabled={readOnly}>
        <label>
          {t("health.name")}
          <input
            id="house-healthCenter-name"
            maxLength={80}
            value={form.healthName}
            aria-invalid={hasError("healthCenter.name")}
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
              aria-invalid={hasError("healthCenter.phone")}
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
              aria-invalid={hasError("healthCenter.hours")}
              onChange={(event) => set({ healthHours: event.target.value })}
            />
            {error("healthCenter.hours")}
          </label>
        </div>
        <MapPicker
          id="house-healthCenter-pin"
          legend={t("health.location")}
          value={form.healthPin}
          onChange={(healthPin) => set({ healthPin })}
          mapsKey={mapsKey}
          locale={locale}
          withMap={false}
          disabled={readOnly}
          error={hasError("healthCenter.pin") ? t("invalid") : undefined}
        />
      </FormSection>

      {readOnly ? null : (
        <SaveBar>
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? t("saving") : t("save")}
          </button>
        </SaveBar>
      )}
      {dialog}
    </form>
  );
}
