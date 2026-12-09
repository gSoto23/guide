"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AccessMethod, HouseData } from "@guidesk/contracts";
import { requiredCodes } from "@guidesk/domain";

const METHODS: readonly AccessMethod[] = [
  "keybox",
  "gate",
  "gate_keybox",
  "in_person",
  "reception",
];

/**
 * The access method (spec 026, FR-017, FR-018): five radio cards and a code field for each code
 * the method needs. A saved code stays covered; «Cambiar» opens an empty field. Saving a code asks
 * for the identity check. «Invitado» sees the method and covered codes only.
 */
export function AccessMethodField({
  method,
  onMethod,
  codes,
  onCode,
  saved,
  readOnly,
  errors,
}: {
  method: AccessMethod | "";
  onMethod: (method: AccessMethod | "") => void;
  codes: { gate: string; lockbox: string };
  onCode: (code: "gate" | "lockbox", value: string) => void;
  saved: HouseData["codes"];
  readOnly: boolean;
  errors?: Record<string, readonly string[]>;
}) {
  const t = useTranslations("properties.house.access");
  const [changing, setChanging] = useState<Record<"gate" | "lockbox", boolean>>({
    gate: false,
    lockbox: false,
  });
  const needed = requiredCodes(method || null);

  return (
    <fieldset className="access-method" id="house-accessMethod">
      <legend>{t("legend")}</legend>
      <div className="choices" role="radiogroup" aria-label={t("legend")}>
        {METHODS.map((option) => (
          <label key={option} className="choice">
            <input
              type="radio"
              name="accessMethod"
              value={option}
              checked={method === option}
              disabled={readOnly}
              onChange={() => onMethod(option)}
            />
            <span>{t(`method.${option}`)}</span>
          </label>
        ))}
      </div>
      {needed.map((code) => {
        const field = code === "gate" ? "gateCode" : "lockboxCode";
        const isSet = Boolean(saved[code]?.set);
        const editing = !isSet || changing[code];
        return (
          <div key={code} className="access-code">
            <label htmlFor={`house-${field}`}>{t(`code.${code}`)}</label>
            {readOnly ? (
              <p className="covered-value" id={`house-${field}`}>
                {isSet ? "••••" : t("notSet")}
              </p>
            ) : editing ? (
              <>
                <input
                  id={`house-${field}`}
                  value={codes[code]}
                  maxLength={200}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={`house-${field}-help`}
                  aria-invalid={Boolean(errors?.[field])}
                  onChange={(event) => onCode(code, event.target.value)}
                />
                <span className="muted" id={`house-${field}-help`}>
                  {isSet ? t("replaceHelp") : t("codeHelp")}
                </span>
              </>
            ) : (
              <p className="covered-value">
                <span id={`house-${field}`}>••••</span> {t("saved")}{" "}
                <button
                  type="button"
                  className="button-link"
                  onClick={() => setChanging({ ...changing, [code]: true })}
                >
                  {t("change")}
                </button>
              </p>
            )}
            {errors?.[field]?.length ? (
              <span className="field-error">{t("codeInvalid")}</span>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
