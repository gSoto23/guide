"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { CrProvince } from "@guidesk/domain/cr-divisions";
import {
  cantonsOf,
  crAddressErrors,
  districtsOf,
  postalAfterDistrict,
  previewLine,
  selectionOf,
} from "@/lib/house-data";

export interface AddressValue {
  districtCode: string;
  line1: string;
  unit: string;
  postalCode: string;
  /** Set from the list with the distrito: its cantón and provincia. */
  city?: string;
  region?: string;
}

/**
 * A Costa Rica address (spec 026, FR-020): provincia, cantón and distrito from the official list,
 * loaded on demand; otras señas; the postal code filled from the distrito and still editable; and
 * the line the guide prints. Errors use the house data names (`address.line1`…) and show by the
 * field; the cantón's and provincia's show by the distrito.
 */
export function AddressFields({
  value,
  onChange,
  errors,
  disabled,
  onBlur,
  withUnit = true,
  required = false,
}: {
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  errors?: Record<string, readonly string[]>;
  disabled?: boolean;
  /** Feature 002: the duplicate-address check, after the distrito, otras señas or unit. */
  onBlur?: () => void;
  /** False for a business (spec 027): no house, apartment or local number. */
  withUnit?: boolean;
  /** Spec 028 FR-008a: a Costa Rica house needs its distrito; a business's stays optional. */
  required?: boolean;
}) {
  const t = useTranslations("address");
  const [provinces, setProvinces] = useState<readonly CrProvince[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [province, setProvince] = useState(selectionOf(value.districtCode).province);
  const [canton, setCanton] = useState(selectionOf(value.districtCode).canton);

  useEffect(() => {
    let cancelled = false;
    import("@guidesk/domain/cr-divisions").then(
      (module) => {
        if (!cancelled) setProvinces(module.CR_PROVINCES);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const messages = crAddressErrors(errors, value.districtCode);
  const errorId = (name: keyof typeof messages) => `house-address-${name}-error`;
  // Shown inside the label but read as the field's description, not as part of its name.
  const error = (name: keyof typeof messages) =>
    messages[name] ? (
      <span className="field-error" id={errorId(name)} aria-hidden="true">
        {t(`errors.${messages[name]}`)}
      </span>
    ) : null;
  const describedBy = (name: keyof typeof messages, help?: string) =>
    [help, messages[name] ? errorId(name) : undefined].filter(Boolean).join(" ") || undefined;

  if (failed) return <p className="alert alert-error">{t("listFailed")}</p>;
  if (!provinces) return <p className="muted">{t("loading")}</p>;
  const cantons = cantonsOf(provinces, province);
  const districts = districtsOf(provinces, canton);
  const preview = previewLine(provinces, value);

  return (
    <div className="address-fields">
      <div className="field-row field-row-3">
        <label>
          {t("province")}
          <select
            id="house-address-province"
            value={province}
            disabled={disabled}
            autoComplete="address-level1"
            onChange={(event) => {
              setProvince(event.target.value);
              setCanton("");
              onChange({ ...value, districtCode: "" });
            }}
          >
            <option value="">{t("choose")}</option>
            {provinces.map((row) => (
              <option key={row.code} value={row.code}>
                {row.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("canton")}
          <select
            id="house-address-canton"
            value={canton}
            disabled={disabled || !province}
            autoComplete="address-level2"
            onChange={(event) => {
              setCanton(event.target.value);
              onChange({ ...value, districtCode: "" });
            }}
          >
            <option value="">{t("choose")}</option>
            {cantons.map((row) => (
              <option key={row.code} value={row.code}>
                {row.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("district")}
          {required ? <span aria-hidden="true"> *</span> : null}
          <select
            id="house-address-districtCode"
            value={value.districtCode}
            // Not the native `required`: the forms show their own message by the field (B3).
            aria-required={required || undefined}
            disabled={disabled || !canton}
            autoComplete="address-level3"
            aria-invalid={Boolean(messages.districtCode)}
            aria-describedby={describedBy("districtCode")}
            onBlur={onBlur}
            onChange={(event) => {
              const provinceRow = provinces.find((row) => row.code === province);
              const cantonRow = cantons.find((row) => row.code === canton);
              onChange({
                ...value,
                districtCode: event.target.value,
                postalCode: postalAfterDistrict(
                  value.districtCode,
                  event.target.value,
                  value.postalCode,
                ),
                city: cantonRow?.name ?? "",
                region: provinceRow?.name ?? "",
              });
            }}
          >
            <option value="">{t("choose")}</option>
            {districts.map((row) => (
              <option key={row.code} value={row.code}>
                {row.name}
              </option>
            ))}
          </select>
          {error("districtCode")}
        </label>
      </div>
      <label>
        {t("signs")}
        <textarea
          id="house-address-line1"
          rows={2}
          maxLength={200}
          disabled={disabled}
          autoComplete="address-line1"
          aria-describedby={describedBy("line1", "house-address-signs-help")}
          aria-invalid={Boolean(messages.line1)}
          value={value.line1}
          onChange={(event) => onChange({ ...value, line1: event.target.value })}
          onBlur={onBlur}
        />
        <span className="muted" id="house-address-signs-help">
          {t("signsHelp")}
        </span>
        {error("line1")}
      </label>
      <div className="field-row">
        {withUnit ? (
          <label>
            {t("unit")}
            <input
              id="house-address-unit"
              maxLength={100}
              disabled={disabled}
              autoComplete="address-line2"
              aria-invalid={Boolean(messages.unit)}
              aria-describedby={describedBy("unit")}
              value={value.unit}
              onChange={(event) => onChange({ ...value, unit: event.target.value })}
              onBlur={onBlur}
            />
            {error("unit")}
          </label>
        ) : null}
        <label>
          {t("postalCode")}
          <input
            id="house-address-postalCode"
            maxLength={20}
            inputMode="numeric"
            disabled={disabled}
            autoComplete="postal-code"
            aria-invalid={Boolean(messages.postalCode)}
            aria-describedby={describedBy("postalCode")}
            value={value.postalCode}
            onChange={(event) => onChange({ ...value, postalCode: event.target.value })}
          />
          {error("postalCode")}
        </label>
      </div>
      {/* Not a live region: it changes with every keystroke in otras señas. */}
      <p className="address-preview">
        <span className="muted">{t("preview")}</span> {preview ?? t("previewEmpty")}
      </p>
    </div>
  );
}
