"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { ProviderPendingValidation, ProviderPurchases } from "@guidesk/contracts";
import { camera, Icon, qr } from "@guidesk/ui";
import { apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { canReadQr, codeFromQr, readQr } from "@/lib/provider/scan";
import { useProvider } from "./provider-context";
import { PendingRows } from "./pending-rows";

/** What may go in the result page's path: letters, digits and dashes, at most 40. */
export function codeForPath(input: string): string {
  return input
    .replace(/[^A-Za-z0-9-]+/g, "")
    .toUpperCase()
    .slice(0, 40);
}

/**
 * The result page, by a full page load: it is where the purchase is registered, and its location
 * policy applies only to a document loaded there (spec 029 C18).
 */
function openResult(locale: string, code: string) {
  window.location.assign(`/${locale}/provider/validate/${code}`);
}

/**
 * Validar (spec 029 P2, FR-009, FR-010; spec 039 mockups): the scan card and «Escanear código»,
 * the typed code, and the validated codes whose purchase is still to register.
 */
export function CodeEntry() {
  const t = useTranslations("provider.validate");
  const { locale, business } = useProvider();
  const [value, setValue] = useState("");
  const [missing, setMissing] = useState(false);
  const out = business.status === "out";

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = codeForPath(value);
    if (!code) {
      setMissing(true);
      return;
    }
    openResult(locale, code);
  }

  return (
    <div className="provider-column provider-validate">
      <h1>{t("title")}</h1>
      <div className="provider-scan-card" aria-hidden="true">
        <span className="provider-scan-frame">
          <Icon data={qr} size={74} />
        </span>
      </div>
      <ScanButton disabled={out} />
      <form className="card provider-code-form" onSubmit={submit} noValidate>
        <label htmlFor="provider-code">{t("field")}</label>
        <div className="provider-code-row">
          <input
            id="provider-code"
            className="provider-code-input"
            type="text"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={40}
            value={value}
            disabled={out}
            aria-invalid={missing || undefined}
            aria-describedby={missing ? "provider-code-error" : undefined}
            onChange={(event) => {
              setValue(event.target.value);
              setMissing(false);
            }}
          />
          <button type="submit" className="button button-secondary" disabled={out}>
            {t("submit")}
          </button>
        </div>
        {missing ? (
          <p id="provider-code-error" className="field-error" role="alert">
            {t("required")}
          </p>
        ) : null}
      </form>
      {out ? null : <PendingPurchases />}
    </div>
  );
}

/**
 * «Escanear código»: the phone's camera through a file input, then the browser's QR reader. Where
 * the browser has none, the button says to use the phone camera's own reader instead.
 */
function ScanButton({ disabled }: { disabled: boolean }) {
  const t = useTranslations("provider.validate");
  const { locale } = useProvider();
  const input = useRef<HTMLInputElement>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void canReadQr().then((value) => {
      if (live) setSupported(value);
    });
    return () => {
      live = false;
    };
  }, []);

  async function read(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    const code = codeFromQr((await readQr(file)) ?? "");
    if (code) {
      openResult(locale, codeForPath(code));
      return;
    }
    setBusy(false);
    setNote(t("scanFailed"));
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          void read(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        className="button button-primary provider-scan-button"
        disabled={disabled || busy}
        onClick={() => {
          setNote(null);
          // The click opens the camera only within the tap, so support is known beforehand.
          if (supported) input.current?.click();
          else setNote(t("scanWithCamera"));
        }}
      >
        <Icon data={camera} size={20} />
        {busy ? t("scanning") : t("scan")}
      </button>
      {note ? (
        <p className="provider-scan-note" role="status">
          {note}
        </p>
      ) : null}
    </>
  );
}

/** «Falta registrar la compra»: today's validations still waiting for their purchase. */
function PendingPurchases() {
  const t = useTranslations("provider.validate");
  const { business } = useProvider();
  const [pending, setPending] = useState<ProviderPendingValidation[]>([]);

  useEffect(() => {
    let live = true;
    apiFetch<ProviderPurchases>(businessPath(business.businessId, "/purchases"))
      .then((data) => {
        if (live) setPending(data.pendingValidations);
      })
      // Validar works without the list; Compras says when it can't load.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [business.businessId]);

  if (pending.length === 0) return null;
  return (
    <section aria-labelledby="provider-pending-title">
      <h2 id="provider-pending-title" className="provider-section-title">
        {t("pendingTitle")}
      </h2>
      <PendingRows items={pending} />
    </section>
  );
}
