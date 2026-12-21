"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { ProviderPurchaseView, ProviderValidationView } from "@guidesk/contracts";
import { guestPaysCrc } from "@guidesk/domain";
import { check, Icon } from "@guidesk/ui";
import { ApiError } from "@/lib/api";
import { formatColones, formatPercent, formatShortDay, formatTime } from "@/lib/provider/format";
import { locationPermission, readLocation } from "@/lib/provider/location";
import { parseColones, sendPurchase, type PurchaseDraft } from "@/lib/provider/purchase";
import { keptReason } from "@/lib/provider/queue";
import { rememberReturnTo } from "@/lib/sign-in-email";
import { InvoicePhotoInput, type InvoicePhoto } from "./invoice-photo-input";
import { LocationGate, type LocationState } from "./location-gate";
import { useProvider } from "./provider-context";
import { useQueue } from "./queue-context";

/** The refusals that end this purchase; anything else may be tried again. */
export function refusalMessage(code: string, t: ReturnType<typeof useTranslations>): string {
  if (code === "already_registered") return t("alreadyRegistered");
  if (code === "validation_expired") return t("expired");
  return t("failed");
}

/**
 * «Registrar compra» (spec 029 P3, FR-015 to FR-018, FR-023): the total before the discount, the
 * invoice photo when there is one (spec 039 FR-030) and the phone's location, then one purchase for
 * this validation. The send id is made once, so tapping again after a lost answer gets the same
 * purchase back (FR-028). Only
 * without an answer, or when the session ended, is the purchase kept on the phone and sent from
 * there (US4, FR-024); a server error says so and leaves the form as it was.
 */
export function PurchaseForm({ view }: { view: ProviderValidationView }) {
  const t = useTranslations("provider.purchase");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const queue = useQueue();
  const id = useId();
  const [total, setTotal] = useState("");
  const [photo, setPhoto] = useState<InvoicePhoto | null>(null);
  const [location, setLocation] = useState<LocationState>({ kind: "checking" });
  const [errors, setErrors] = useState<{ total?: string; photo?: string }>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<ProviderPurchaseView | null>(null);
  const [queued, setQueued] = useState<{
    draft: PurchaseDraft;
    reason: "offline" | "signed_out";
  } | null>(null);
  const sendId = useRef<string | null>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    void locationPermission().then((state) => {
      if (!live) return;
      setLocation(
        state === "granted"
          ? { kind: "ready" }
          : state === "denied"
            ? { kind: "blocked", reason: "denied" }
            : { kind: "ask" },
      );
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (done || queued) doneHeading.current?.focus();
  }, [done, queued]);

  // This page says where its own purchase is, so the tabs' banner leaves it out meanwhile.
  const { setOnPage } = queue;
  const queuedHere = queued ? view.validationId : null;
  useEffect(() => {
    setOnPage(queuedHere);
    return () => setOnPage(null);
  }, [queuedHere, setOnPage]);

  async function locate() {
    setLocation({ kind: "locating" });
    const reading = await readLocation();
    setLocation(reading.ok ? { kind: "ready" } : { kind: "blocked", reason: reading.reason });
    return reading;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const deviceTime = new Date().toISOString();
    const totalCrc = parseColones(total);
    const next = {
      ...(total.trim() === ""
        ? { total: t("totalRequired") }
        : totalCrc === null
          ? { total: t("totalRange") }
          : {}),
    };
    setErrors(next);
    setMessage(null);
    // Spec 039 FR-030: the photo is optional; the location stays required (`locate`).
    if (totalCrc === null) return;
    setBusy(true);
    const reading = await locate();
    if (!reading.ok) {
      setBusy(false);
      return;
    }
    sendId.current ??= crypto.randomUUID();
    const draft: PurchaseDraft = {
      businessId: business.businessId,
      validationId: view.validationId,
      sendId: sendId.current,
      totalCrc,
      photo: photo?.blob ?? null,
      latitude: reading.latitude,
      longitude: reading.longitude,
      accuracyM: reading.accuracyM,
      deviceTime,
    };
    try {
      setDone(await sendPurchase(draft));
    } catch (error) {
      const problem = error instanceof ApiError ? error.problem : { status: 500, code: "internal" };
      const reason = keptReason(error);
      if (reason) {
        const kept = await queue
          .add({ ...draft, code: view.code ?? "" })
          .catch(() => "full" as const);
        if (kept === "queued") setQueued({ draft, reason });
        else setMessage(t("queueFull", { count: queue.records.length }));
      } else if (problem.code === "validation_failed" && problem.fields?.photoId) {
        setPhoto(null);
        setErrors({ photo: t("photoError") });
      } else {
        setMessage(refusalMessage(problem.code, t));
      }
    } finally {
      setBusy(false);
    }
  }

  // A purchase kept on the phone and sent while this page is open reads as registered.
  const registered = done ?? (queued ? queue.delivered[queued.draft.sendId] : null) ?? null;
  // V1 FD 31: at the till the next guest is next, so validating another code is the main action.
  const nextSteps = (
    <div className="provider-actions">
      <Link className="button button-primary" href={`/${locale}/provider`}>
        {provider("result.another")}
      </Link>
      <Link className="button button-secondary" href={`/${locale}/provider/purchases`}>
        {t("toPurchases")}
      </Link>
    </div>
  );

  if (queued && !registered) {
    const signedOut = queued.reason === "signed_out";
    const kept = queue.records.find((item) => item.validationId === view.validationId);
    return (
      <div className="provider-column">
        <section className="card provider-result" aria-labelledby={`${id}-done`}>
          <h1 key="title" id={`${id}-done`} ref={doneHeading} tabIndex={-1}>
            {t("queued")}
          </h1>
          <p className="provider-result-code">{view.code}</p>
          <p>
            {formatColones(locale, queued.draft.totalCrc)} ·{" "}
            {formatTime(locale, queued.draft.deviceTime, business.timeZone)}
          </p>
          {kept?.state === "refused" ? (
            <p className="field-error" role="alert">
              {provider("purchases.refused", { reason: refusalMessage(kept.reason ?? "", t) })}
            </p>
          ) : (
            <p className="muted">{signedOut ? t("queuedSignedOut") : t("queuedBody")}</p>
          )}
        </section>
        {signedOut ? (
          <div className="provider-actions">
            <Link
              className="button button-primary"
              href={`/${locale}/provider/sign-in`}
              onClick={() => rememberReturnTo(`/${locale}/provider/purchases`)}
            >
              {t("signInAgain")}
            </Link>
            <Link className="button button-secondary" href={`/${locale}/provider`}>
              {provider("result.another")}
            </Link>
          </div>
        ) : (
          nextSteps
        )}
      </div>
    );
  }

  if (registered) {
    return (
      <div className="provider-column">
        <section className="card provider-result is-valid" aria-labelledby={`${id}-done`}>
          <span className="provider-result-icon" aria-hidden="true">
            <Icon data={check} />
          </span>
          <h1 key="title" id={`${id}-done`} ref={doneHeading} tabIndex={-1}>
            {t("done")}
          </h1>
          <p className="provider-result-code">{registered.code}</p>
          <p>
            {formatColones(locale, registered.totalCrc)} ·{" "}
            {formatTime(locale, registered.deviceTime, business.timeZone)}
          </p>
          <p>{t("donePoints", { points: provider("points", { count: registered.points }) })}</p>
          {registered.correctableUntil ? (
            <p className="muted">
              {t("correctUntil", {
                time: formatTime(locale, registered.correctableUntil, business.timeZone),
              })}
            </p>
          ) : null}
        </section>
        {nextSteps}
      </div>
    );
  }

  const totalCrc = parseColones(total);
  const offer = view.offer;
  return (
    <div className="provider-column">
      <h1>{t("title")}</h1>
      <dl className="card provider-purchase-code">
        <div>
          <dt>{t("code")}</dt>
          <dd className="provider-result-code">{view.code}</dd>
          {view.validUntil ? (
            <dd>{t("validUntil", { date: formatShortDay(locale, view.validUntil) })}</dd>
          ) : null}
        </div>
      </dl>
      <form
        className="card provider-purchase-form"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <label htmlFor={`${id}-total`}>{t("total")}</label>
        <div className="provider-money-input">
          <span aria-hidden="true">₡</span>
          <input
            id={`${id}-total`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            value={total}
            aria-invalid={errors.total ? true : undefined}
            aria-describedby={`${id}-total-help${errors.total ? ` ${id}-total-error` : ""}`}
            onChange={(event) => {
              setTotal(event.target.value);
              setErrors((current) => ({ ...current, total: undefined }));
            }}
          />
        </div>
        <p id={`${id}-total-help`} className="muted">
          {t("totalHelp")}
        </p>
        {errors.total ? (
          <p id={`${id}-total-error`} className="field-error" role="alert">
            {errors.total}
          </p>
        ) : null}
        {offer && totalCrc !== null ? (
          <p className="provider-guest-pays" aria-live="polite">
            {t("guestPays", {
              percent: formatPercent(locale, offer.guestDiscountBp),
              amount: formatColones(locale, guestPaysCrc(totalCrc, offer.guestDiscountBp)),
            })}
          </p>
        ) : null}

        <InvoicePhotoInput
          photo={photo}
          onPhoto={(next) => {
            setPhoto(next);
            setErrors((current) => ({ ...current, photo: undefined }));
          }}
          error={errors.photo ?? null}
          locale={locale}
          timeZone={business.timeZone}
        />

        <p className="muted">{t("locationNote")}</p>
        <LocationGate state={location} onRequest={() => void locate()} />

        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <button
          type="submit"
          className="button button-primary"
          disabled={busy || location.kind === "blocked" || location.kind === "checking"}
        >
          {busy ? t("submitting") : t("submit")}
        </button>
        <p className="muted">{t("pointsRule")}</p>
      </form>
    </div>
  );
}
