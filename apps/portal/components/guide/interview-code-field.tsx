"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { HouseCodeSaved, LockedFieldView } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useWorkspace } from "@/lib/use-workspace";
import { CodeKindChoice, SecretInput, SLOT_KINDS, type CodeKind } from "./code-kind";

/**
 * A code saved from inside the interview (feature 020 FR-001, spec 044 FR-B01 to FR-B08, image 3).
 * The kind is one choice («Caja de llaves», «Puerta», «Portón»…) and the field's label follows it;
 * the Wi-Fi asks «Nombre de la red» and «Contraseña» together, the network prefilled. A gate or
 * keybox code and the Wi-Fi go to the house, where the guest's Llegada and Wi-Fi blocks read them
 * (`POST …/house/code`); any other code becomes a protected field with a block naming it in its
 * section's draft, so guests see it after the next publish. Both ask who you are first. Owners and
 * admins only; others see why.
 */
export function InterviewCodeField({
  propertyId,
  sectionKind,
  kinds,
  wifi,
  secondary,
  onSaved,
}: {
  propertyId: string;
  sectionKind: string;
  /** The kinds to choose from; the first is selected. One kind shows no choice. */
  kinds: readonly CodeKind[];
  /** The Wi-Fi as the house has it: the network to prefill, and whether a password is saved. */
  wifi?: { network: string | null; passwordSet: boolean };
  /** The button beside «Guardar y seguir»: «Saltar», or «Seguir sin guardarla». */
  secondary: { label: string; onClick: () => void; disabled?: boolean };
  /** After a save; the warning when the arrival note holds the code. */
  onSaved: (warning: string | null) => Promise<void>;
}) {
  const t = useTranslations("guide");
  const house = useTranslations("properties.house");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();
  const [kind, setKind] = useState<CodeKind>(kinds[0] ?? "other");
  const [purpose, setPurpose] = useState("");
  const [network, setNetwork] = useState(wifi?.network ?? "");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!workspace) return null;
  if (!workspace.canManage) {
    return (
      <>
        <p className="alert alert-info">{t("interview.codeAgent")}</p>
        <div className="interview-bar">
          <button
            type="button"
            className="button button-secondary"
            disabled={secondary.disabled}
            onClick={secondary.onClick}
          >
            {secondary.label}
          </button>
        </div>
      </>
    );
  }

  const isWifi = kind === "wifi_password";
  /** With a password already saved, the Wi-Fi form may change the network alone. */
  const valueOptional = isWifi && wifi?.passwordSet === true;
  const ready =
    (value.length > 0 || valueOptional) &&
    (!isWifi || network.trim().length > 0) &&
    (kind !== "other" || purpose.trim().length > 0);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !ready) return;
    setBusy(true);
    setError(null);
    try {
      let warning: string | null = null;
      if (SLOT_KINDS.has(kind)) {
        const saved = await run(() =>
          workspace.api.post<HouseCodeSaved>(`/properties/${propertyId}/house/code`, {
            slot: kind,
            ...(value ? { value } : {}),
            ...(isWifi ? { network: network.trim() } : {}),
          }),
        );
        // A cancelled identity check saves nothing and keeps the form filled.
        if (!saved) return;
        if (saved.warnings.noteHasCode) warning = house("noteHasCode");
      } else {
        const created = await run(() =>
          workspace.api.post<LockedFieldView>(
            `/properties/${propertyId}/guide/locked-fields`,
            {
              kind,
              // Other kinds take the guide's own name, in its main language.
              ...(kind === "other" ? { label: purpose.trim() } : {}),
              value,
              sectionKind,
              placeInDraft: true,
            },
            { idempotent: true },
          ),
        );
        if (!created) return;
      }
      setValue("");
      setPurpose("");
      await onSaved(warning);
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "internal_error";
      setError(errors.has(code) ? errors(code) : errors("internal_error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="interview-code" onSubmit={(event) => void save(event)}>
      {kinds.length > 1 ? (
        <CodeKindChoice name="interview-code-kind" kinds={kinds} value={kind} onChange={setKind} />
      ) : null}
      {kind === "other" ? (
        <div>
          <label htmlFor="interview-code-purpose">{t("codeOtherWhat")}</label>
          <input
            id="interview-code-purpose"
            value={purpose}
            maxLength={80}
            required
            onChange={(event) => setPurpose(event.target.value)}
          />
        </div>
      ) : null}
      {isWifi ? (
        <div>
          <label htmlFor="interview-wifi-network">{t("interview.wifiNetwork")}</label>
          <input
            id="interview-wifi-network"
            value={network}
            maxLength={64}
            required
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setNetwork(event.target.value)}
          />
        </div>
      ) : null}
      <div>
        <label htmlFor="interview-code-value">{t(`codeField.${kind}`)}</label>
        <SecretInput
          id="interview-code-value"
          value={value}
          onChange={setValue}
          required={!valueOptional}
          {...(valueOptional ? { placeholder: t("interview.wifiPasswordSaved") } : {})}
        />
        <p className="field-hint">{isWifi ? t("interview.wifiHint") : t("interview.codeTyped")}</p>
      </div>
      <p className="muted">{t("interview.codeHint")}</p>
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="interview-bar">
        <button type="submit" className="button button-primary" disabled={busy || !ready}>
          {t("interview.codeSave")}
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy || secondary.disabled}
          onClick={secondary.onClick}
        >
          {secondary.label}
        </button>
      </div>
      {dialog}
    </form>
  );
}
