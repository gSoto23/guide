"use client";

import { useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";

export type CodeKind =
  "lockbox_code" | "door_code" | "gate_code" | "alarm_code" | "wifi_password" | "other";

/** The entry codes, in the order the interview offers them (spec 044 FR-B02). */
export const ENTRY_CODE_KINDS = ["lockbox_code", "door_code", "gate_code"] as const;

/** Every kind a code could be: the "we found a code" step and «Campos protegidos». */
export const ALL_CODE_KINDS = [
  "lockbox_code",
  "door_code",
  "gate_code",
  "alarm_code",
  "wifi_password",
  "other",
] as const satisfies readonly CodeKind[];

/** Kinds with a house slot: saved to the house, where the guest's Llegada and Wi-Fi blocks read them. */
export const SLOT_KINDS = new Set<CodeKind>(["lockbox_code", "gate_code", "wifi_password"]);

/**
 * The kind of a code as one choice among outlined options (spec 044 FR-B02, image 3): «Caja de
 * llaves», «Puerta», «Portón»…; radios, so arrows move between them.
 */
export function CodeKindChoice({
  name,
  kinds,
  value,
  onChange,
}: {
  name: string;
  kinds: readonly CodeKind[];
  value: CodeKind;
  onChange: (kind: CodeKind) => void;
}) {
  const t = useTranslations("guide");
  return (
    <fieldset className="code-kinds">
      <legend className="visually-hidden">{t("locked.kind")}</legend>
      {kinds.map((kind) => (
        <label key={kind} className="code-kind">
          <input
            type="radio"
            name={name}
            value={kind}
            checked={value === kind}
            onChange={() => onChange(kind)}
          />
          {t(`lockedKinds.${kind}`)}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * A code or password typed hidden, with a button to check what was typed (feature 021 FR-009).
 * It never reveals a saved value: that still needs the identity check.
 */
export function SecretInput({
  id,
  name,
  value,
  onChange,
  required = false,
  placeholder,
}: {
  id: string;
  name?: string;
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const t = useTranslations("guide.locked");
  const [visible, setVisible] = useState(false);
  return (
    <span className="code-input">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        maxLength={200}
        required={required}
        placeholder={placeholder}
        {...(onChange
          ? {
              value: value ?? "",
              onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
            }
          : {})}
      />
      <button
        type="button"
        className="button button-secondary"
        aria-pressed={visible}
        aria-controls={id}
        onClick={() => setVisible(!visible)}
      >
        {visible ? t("hide") : t("show")}
      </button>
    </span>
  );
}
