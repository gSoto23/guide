"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useProvider } from "./provider-context";

/** What may go in the result page's path: letters, digits and dashes, at most 40. */
export function codeForPath(input: string): string {
  return input
    .replace(/[^A-Za-z0-9-]+/g, "")
    .toUpperCase()
    .slice(0, 40);
}

/** A phone pointing at a QR: the panel has no scanner, the phone's own camera does it (Q2). */
function ScanDrawing({ label }: { label: string }) {
  return (
    <svg className="provider-scan-drawing" viewBox="0 0 120 96" role="img" aria-label={label}>
      <rect
        x="8"
        y="10"
        width="44"
        height="76"
        rx="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <rect x="22" y="16" width="16" height="3" rx="1.5" fill="currentColor" />
      <path
        d="M58 48h12"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="2 5"
      />
      <rect
        x="76"
        y="26"
        width="40"
        height="40"
        rx="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <rect x="82" y="32" width="10" height="10" fill="currentColor" />
      <rect x="100" y="32" width="10" height="10" fill="currentColor" />
      <rect x="82" y="50" width="10" height="10" fill="currentColor" />
      <rect x="100" y="50" width="4" height="4" fill="currentColor" />
      <rect x="106" y="56" width="4" height="4" fill="currentColor" />
    </svg>
  );
}

/** Validar (spec 029 P2, FR-009, FR-010): the camera hint and the typed code. */
export function CodeEntry() {
  const t = useTranslations("provider.validate");
  const router = useRouter();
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
    router.push(`/${locale}/provider/validate/${code}`);
  }

  return (
    <div className="provider-column">
      <h1>{t("title")}</h1>
      <section className="card provider-scan" aria-labelledby="provider-scan-title">
        <ScanDrawing label={t("scanDrawing")} />
        <div>
          <h2 id="provider-scan-title">{t("scanTitle")}</h2>
          <p className="muted">{t("scanBody")}</p>
        </div>
      </section>
      <p className="provider-or">{t("or")}</p>
      <form className="card provider-code-form" onSubmit={submit} noValidate>
        <label htmlFor="provider-code">{t("field")}</label>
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
          aria-describedby={
            missing ? "provider-code-help provider-code-error" : "provider-code-help"
          }
          onChange={(event) => {
            setValue(event.target.value);
            setMissing(false);
          }}
        />
        <p id="provider-code-help" className="muted">
          {t("fieldHelp")}
        </p>
        {missing ? (
          <p id="provider-code-error" className="field-error" role="alert">
            {t("required")}
          </p>
        ) : null}
        <button type="submit" className="button button-primary" disabled={out}>
          {t("submit")}
        </button>
      </form>
      <p className="muted provider-footnote">{t("footnote")}</p>
    </div>
  );
}
