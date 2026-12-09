"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { CrProvince } from "@guidesk/domain/cr-divisions";
import {
  cantonsOf,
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
 * the line the guide prints.
 */
export function AddressFields({
  value,
  onChange,
  errors,
  disabled,
}: {
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  errors?: Record<string, readonly string[]>;
  disabled?: boolean;
}) {
  const t = useTranslations("properties.house.address");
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

  const error = (name: string) =>
    errors?.[name]?.length ? (
      <span className="field-error" id={`house-${name.replace(/\./g, "-")}-error`}>
        {t(`errors.${errors[name]![0] === "unknown_district" ? "unknownDistrict" : "invalid"}`)}
      </span>
    ) : null;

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
          <select
            id="house-address-districtCode"
            value={value.districtCode}
            disabled={disabled || !canton}
            autoComplete="address-level3"
            aria-invalid={Boolean(errors?.["address.districtCode"])}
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
          {error("address.districtCode")}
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
          aria-describedby="house-address-signs-help"
          value={value.line1}
          onChange={(event) => onChange({ ...value, line1: event.target.value })}
        />
        <span className="muted" id="house-address-signs-help">
          {t("signsHelp")}
        </span>
        {error("address.line1")}
      </label>
      <div className="field-row">
        <label>
          {t("unit")}
          <input
            id="house-address-unit"
            maxLength={100}
            disabled={disabled}
            autoComplete="address-line2"
            value={value.unit}
            onChange={(event) => onChange({ ...value, unit: event.target.value })}
          />
        </label>
        <label>
          {t("postalCode")}
          <input
            id="house-address-postalCode"
            maxLength={20}
            inputMode="numeric"
            disabled={disabled}
            autoComplete="postal-code"
            value={value.postalCode}
            onChange={(event) => onChange({ ...value, postalCode: event.target.value })}
          />
          {error("address.postalCode")}
        </label>
      </div>
      <p className="address-preview" aria-live="polite">
        <span className="muted">{t("preview")}</span> {preview ?? t("previewEmpty")}
      </p>
    </div>
  );
}
