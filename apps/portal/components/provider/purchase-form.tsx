"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderPurchaseView,
  ProviderSouvenir,
  ProviderSouvenirs,
  ProviderValidationView,
} from "@guidesk/contracts";
import { guestPaysCrc, purchasePoints } from "@guidesk/domain";
import { check, gift, Icon } from "@guidesk/ui";
import { ApiError, apiFetch } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { formatColones, formatTime } from "@/lib/provider/format";
import { locationPermission, readLocation } from "@/lib/provider/location";
import {
  parseColones,
  refusalKey,
  sendPurchase,
  type PurchaseDraft,
} from "@/lib/provider/purchase";
import { keptReason } from "@/lib/provider/queue";
import { rememberReturnTo } from "@/lib/sign-in-email";
import { BackLink } from "../shell/back-link";
import { CorrectionSheet } from "./correction-sheet";
import { InvoicePhotoInput, type InvoicePhoto } from "./invoice-photo-input";
import { LocationGate, type LocationState } from "./location-gate";
import { useProvider } from "./provider-context";
import { useQueue } from "./queue-context";
import { SumRows } from "./sum-rows";
import { CodeStats, resultActions, ValidBanner } from "./validation-result";

/**
 * The code and its purchase together (spec 029 P3, FR-015 to FR-018, FR-023; spec 039 mockups):
 * «Código válido» with the discount and the guest's points, the total before the discount with
 * what the guest pays and earns, the receipt photo when there is one (FR-030) and the phone's
 * location, then «Registrar compra» and, at a shop, «Canjear puntos». The send id is made once,
 * so tapping again after a lost answer gets the same purchase back (FR-028). Only without an
 * answer, or when the session ended, is the purchase kept on the phone and sent from there (US4,
 * FR-024); a server error says so and leaves the form as it was.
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
  const banner = useRef<HTMLDivElement>(null);
  const actions = resultActions(view, business.status === "out");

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

  // The answer replaces «Validando…»: focus moves to it so a screen reader reads it.
  useEffect(() => banner.current?.focus(), [view.validationId]);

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
    setErrors(
      total.trim() === ""
        ? { total: t("totalRequired") }
        : totalCrc === null
          ? { total: t("totalRange") }
          : {},
    );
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
        setMessage(t(refusalKey(problem.code)));
      }
    } finally {
      setBusy(false);
    }
  }

  // A purchase kept on the phone and sent while this page is open reads as registered.
  const registered = done ?? (queued ? queue.delivered[queued.draft.sendId] : null) ?? null;

  if (queued && !registered) {
    return <QueuedPurchase draft={queued.draft} reason={queued.reason} view={view} />;
  }
  if (registered) {
    return (
      <PurchaseDone
        purchase={registered}
        onChanged={(next) => {
          if (!next.cancelled) {
            setDone(next);
            return;
          }
          // Cancelled: the code is free again, and a new purchase needs a new send id.
          sendId.current = null;
          setQueued(null);
          setDone(null);
        }}
      />
    );
  }

  const totalCrc = parseColones(total);
  const offer = view.offer;
  const redeemHref = `/${locale}/provider/validate/${encodeURIComponent(view.code ?? "")}/redeem?v=${view.validationId}`;
  return (
    <div className="provider-register">
      <BackLink href={`/${locale}/provider`} label={t("another")} />
      <h1 className="provider-register-title">{t("title")}</h1>
      <div className="provider-register-side">
        <ValidBanner view={view} locale={locale} timeZone={business.timeZone} bannerRef={banner} />
        <CodeStats view={view} locale={locale} />
        {actions.redeem ? <Affordable validationId={view.validationId} /> : null}
      </div>
      <form className="provider-register-main" onSubmit={(event) => void submit(event)} noValidate>
        <div className="card provider-total-card">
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
              aria-describedby={errors.total ? `${id}-total-error` : undefined}
              onChange={(event) => {
                setTotal(event.target.value);
                setErrors((current) => ({ ...current, total: undefined }));
              }}
            />
          </div>
          {errors.total ? (
            <p id={`${id}-total-error`} className="field-error" role="alert">
              {errors.total}
            </p>
          ) : null}
          <div aria-live="polite">
            <SumRows
              rows={[
                {
                  label: t("guestPays"),
                  value:
                    offer && totalCrc !== null
                      ? formatColones(locale, guestPaysCrc(totalCrc, offer.guestDiscountBp))
                      : "—",
                },
                {
                  label: t("earns"),
                  value:
                    totalCrc !== null
                      ? provider("points", { count: purchasePoints(totalCrc) })
                      : "—",
                },
              ]}
            />
          </div>
        </div>

        <div className="card provider-checks">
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
          <LocationGate state={location} onRequest={() => void locate()} />
        </div>

        {message ? (
          <p className="alert alert-error" role="alert">
            {message}
          </p>
        ) : null}
        <div className="provider-register-actions">
          <button
            type="submit"
            className="button button-primary"
            disabled={busy || location.kind === "blocked" || location.kind === "checking"}
          >
            {busy ? t("submitting") : t("submit")}
          </button>
          {actions.redeem ? (
            <Link className="button button-secondary" href={redeemHref}>
              <Icon data={gift} size={20} />
              {provider("result.redeem")}
            </Link>
          ) : null}
        </div>
      </form>
    </div>
  );
}

/** «Le alcanza para» on a computer: the souvenirs the guest's points reach (spec 039 mockups). */
function Affordable({ validationId }: { validationId: string }) {
  const t = useTranslations("provider.purchase");
  const provider = useTranslations("provider");
  const { business } = useProvider();
  const [catalog, setCatalog] = useState<ProviderSouvenirs | null>(null);

  useEffect(() => {
    let live = true;
    apiFetch<ProviderSouvenirs>(
      businessPath(business.businessId, `/souvenirs?validationId=${validationId}`),
    )
      .then((data) => {
        if (live) setCatalog(data);
      })
      // A computer's extra: without it, «Canjear puntos» still lists the catalog.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [business.businessId, validationId]);

  const fits = catalog?.souvenirs.filter((item) => item.points <= catalog.balance) ?? [];
  if (!catalog || fits.length === 0) return null;
  return (
    <section className="card provider-affordable" aria-labelledby="provider-affordable-title">
      <h2 id="provider-affordable-title">{t("fits")}</h2>
      <ul>
        {fits.slice(0, 3).map((item: ProviderSouvenir) => (
          <li key={item.souvenirId}>
            {item.imageUrl ? <img src={item.imageUrl} alt="" width={46} height={46} /> : null}
            <span>
              <strong>{item.name}</strong>
              <span className="provider-list-detail">
                {t("fitsPoints", {
                  points: item.points,
                  balance: provider("points", { count: catalog.balance }),
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * «Compra registrada» (spec 039 mockups): what to charge, the total, the points and the photo;
 * «Validar otro código», the main action at the till (V1 FD 31), and «Corregir» while the
 * purchase's 30 minutes last (FR-020).
 */
function PurchaseDone({
  purchase,
  onChanged,
}: {
  purchase: ProviderPurchaseView;
  onChanged: (view: ProviderPurchaseView) => void;
}) {
  const t = useTranslations("provider.purchase");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [correcting, setCorrecting] = useState(false);

  useEffect(() => heading.current?.focus(), [purchase.purchaseId]);

  return (
    <div className="provider-column provider-done">
      <div className="provider-done-head">
        <span className="provider-done-icon" aria-hidden="true">
          <Icon data={check} size={34} />
        </span>
        <h1 id={`${id}-done`} ref={heading} tabIndex={-1}>
          {t("done")}
        </h1>
      </div>
      <SumRows
        className="card"
        rows={[
          { label: t("charge"), value: formatColones(locale, purchase.guestPaysCrc) },
          { label: t("totalBefore"), value: formatColones(locale, purchase.totalCrc) },
          { label: t("earned"), value: provider("points", { count: purchase.points }) },
          { label: t("photoShort"), value: purchase.hasPhoto ? t("withPhoto") : t("noPhoto") },
        ]}
      />
      <Link className="button button-primary" href={`/${locale}/provider`}>
        {provider("result.another")}
      </Link>
      {purchase.correctableUntil ? (
        <>
          <button
            type="button"
            className="button button-secondary"
            aria-haspopup="dialog"
            onClick={() => setCorrecting(true)}
          >
            {t("correct")}
          </button>
          <p className="provider-foot">
            {t("correctUntil", {
              time: formatTime(locale, purchase.correctableUntil, business.timeZone),
            })}
          </p>
        </>
      ) : null}
      {correcting ? (
        <CorrectionSheet
          purchase={purchase}
          onClose={() => setCorrecting(false)}
          onSaved={(next) => {
            setCorrecting(false);
            onChanged(next);
          }}
        />
      ) : null}
    </div>
  );
}

/** «Guardada en el teléfono» (US4): the purchase waits on the phone and is sent from there. */
function QueuedPurchase({
  draft,
  reason,
  view,
}: {
  draft: PurchaseDraft;
  reason: "offline" | "signed_out";
  view: ProviderValidationView;
}) {
  const t = useTranslations("provider.purchase");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const queue = useQueue();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const signedOut = reason === "signed_out";
  const kept = queue.records.find((item) => item.validationId === view.validationId);

  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="provider-column provider-done">
      <div className="provider-done-head">
        <h1 id={`${id}-done`} ref={heading} tabIndex={-1}>
          {t("queued")}
        </h1>
        <p className="provider-code-text">{view.code}</p>
      </div>
      <SumRows
        className="card"
        rows={[
          { label: t("totalBefore"), value: formatColones(locale, draft.totalCrc) },
          { label: t("madeAt"), value: formatTime(locale, draft.deviceTime, business.timeZone) },
        ]}
      />
      {kept?.state === "refused" ? (
        <p className="field-error" role="alert">
          {provider("purchases.refused", { reason: t(refusalKey(kept.reason ?? "")) })}
        </p>
      ) : (
        <p className="provider-foot">{signedOut ? t("queuedSignedOut") : t("queuedBody")}</p>
      )}
      {signedOut ? (
        <Link
          className="button button-primary"
          href={`/${locale}/provider/sign-in`}
          onClick={() => rememberReturnTo(`/${locale}/provider/purchases`)}
        >
          {t("signInAgain")}
        </Link>
      ) : null}
      <Link
        className={`button ${signedOut ? "button-secondary" : "button-primary"}`}
        href={`/${locale}/provider`}
      >
        {provider("result.another")}
      </Link>
    </div>
  );
}
