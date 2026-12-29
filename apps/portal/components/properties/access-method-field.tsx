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

const CODES = ["gate", "lockbox"] as const;
type Code = (typeof CODES)[number];

/**
 * The access method (spec 026, FR-017, FR-018): five radio cards and a code field for each code
 * the method needs. A saved code stays covered; «Cambiar» opens an empty field. A saved code the
 * method no longer uses can be deleted on save. Saving a code asks for the identity check.
 * «Invitado» sees the method and covered codes only.
 */
export function AccessMethodField({
  method,
  onMethod,
  codes,
  onCode,
  remove,
  onRemove,
  saved,
  readOnly,
  canRemove = true,
  errors,
}: {
  method: AccessMethod | "";
  onMethod: (method: AccessMethod | "") => void;
  codes: { gate: string; lockbox: string };
  onCode: (code: Code, value: string) => void;
  remove: Record<Code, boolean>;
  onRemove: (code: Code, remove: boolean) => void;
  saved: HouseData["codes"];
  readOnly: boolean;
  /** False in a support access: support replaces codes, never deletes them (spec 046 FR-C15). */
  canRemove?: boolean;
  errors?: Record<string, readonly string[]>;
}) {
  const t = useTranslations("properties.house.access");
  const [changing, setChanging] = useState<Record<Code, boolean>>({
    gate: false,
    lockbox: false,
  });
  const needed = requiredCodes(method || null);
  const unused = CODES.filter((code) => !needed.includes(code) && saved[code]?.set);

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
        const editing = !readOnly && (!isSet || changing[code]);
        const invalid = Boolean(errors?.[field]?.length);
        const error = invalid ? (
          <span className="field-error" id={`house-${field}-error`}>
            {t("codeInvalid")}
          </span>
        ) : null;
        if (editing) {
          return (
            <div key={code} className="access-code">
              <label htmlFor={`house-${field}`}>{t(`code.${code}`)}</label>
              <input
                id={`house-${field}`}
                value={codes[code]}
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={`house-${field}-help${invalid ? ` house-${field}-error` : ""}`}
                aria-invalid={invalid}
                onChange={(event) => onCode(code, event.target.value)}
              />
              <span className="muted" id={`house-${field}-help`}>
                {isSet ? t("replaceHelp") : t("codeHelp")}
              </span>
              {error}
            </div>
          );
        }
        // Read-only or saved: no input, so the name is text, not a label (WCAG 1.3.1).
        return (
          <div key={code} className="access-code">
            <p className="access-code-label" id={`house-${field}-label`}>
              {t(`code.${code}`)}
            </p>
            <p className="covered-value" id={`house-${field}`}>
              {isSet ? (
                <>
                  <span aria-hidden="true">••••</span> {t("saved")}
                </>
              ) : (
                t("notSet")
              )}{" "}
              {readOnly ? null : (
                <button
                  type="button"
                  className="button-link"
                  aria-describedby={`house-${field}-label`}
                  onClick={() => setChanging({ ...changing, [code]: true })}
                >
                  {t("change")}
                </button>
              )}
            </p>
            {error}
          </div>
        );
      })}
      {readOnly || !canRemove
        ? null
        : unused.map((code) => (
            <div key={code} className="access-code">
              <p className="muted" id={`house-${code}-unused`}>
                {t("unused", { code: t(`code.${code}`) })}
              </p>
              <label className="choice">
                <input
                  type="checkbox"
                  aria-describedby={`house-${code}-unused`}
                  checked={remove[code]}
                  onChange={(event) => onRemove(code, event.target.checked)}
                />
                {t("removeUnused")}
              </label>
            </div>
          ))}
    </fieldset>
  );
}
