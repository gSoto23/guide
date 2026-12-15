"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderRedemptionResult,
  ProviderSouvenirs,
  ProviderValidationView,
} from "@guidesk/contracts";
import { check, Icon } from "@guidesk/ui";
import { ApiError, apiFetch, type Problem } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { formatShortDay } from "@/lib/provider/format";
import { useProvider } from "./provider-context";
import { resultActions, ValidationProblem, ValidationResult } from "./validation-result";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State =
  | { kind: "loading" }
  | { kind: "problem"; problem: Problem }
  | { kind: "result"; view: ProviderValidationView }
  | { kind: "ready"; view: ProviderValidationView; catalog: ProviderSouvenirs }
  | { kind: "done"; view: ProviderValidationView; result: ProviderRedemptionResult };

const REFUSALS: Record<string, string> = {
  not_enough_points: "notEnoughPoints",
  already_redeemed: "alreadyRedeemed",
  souvenir_unavailable: "unavailable",
  not_a_shop: "notAShop",
};

/**
 * Canjear puntos (spec 029 P4, FR-030 to FR-032): the shop's catalog as checkbox cards against the
 * code's balance, «No alcanza» on what no longer fits, and the delivery note once registered.
 */
export function RedeemPage({ validationId }: { validationId?: string }) {
  const t = useTranslations("provider.redeem");
  const provider = useTranslations("provider");
  const { locale, business } = useProvider();
  const id = useId();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const started = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!validationId || !UUID.test(validationId)) {
      setState({ kind: "problem", problem: { status: 404, code: "not_found" } });
      return;
    }
    setState({ kind: "loading" });
    try {
      const view = await apiFetch<ProviderValidationView>(
        businessPath(business.businessId, `/validations/${validationId}`),
      );
      if (!resultActions(view, business.status === "out").redeem) {
        setState({ kind: "result", view });
        return;
      }
      const catalog = await apiFetch<ProviderSouvenirs>(
        businessPath(business.businessId, `/souvenirs?validationId=${validationId}`),
      );
      setState({ kind: "ready", view, catalog });
    } catch (error) {
      setState({
        kind: "problem",
        problem: error instanceof ApiError ? error.problem : { status: 0, code: "network" },
      });
    }
  }, [business.businessId, business.status, validationId]);

  useEffect(() => {
    const key = `${business.businessId}:${validationId ?? ""}`;
    if (started.current === key) return;
    started.current = key;
    void load();
  }, [business.businessId, load, validationId]);

  useEffect(() => {
    if (state.kind === "done") doneHeading.current?.focus();
  }, [state.kind]);

  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {provider("validate.validating")}
      </p>
    );
  }
  if (state.kind === "problem") {
    if (state.problem.code === "not_a_shop") {
      return (
        <div className="provider-column">
          <p className="alert alert-warning">{t("notAShop")}</p>
          <Link className="button button-secondary" href={`/${locale}/provider`}>
            {provider("result.another")}
          </Link>
        </div>
      );
    }
    return (
      <ValidationProblem
        problem={state.problem}
        locale={locale}
        timeZone={business.timeZone}
        onRetry={() => void load()}
      />
    );
  }
  if (state.kind === "result") {
    return (
      <ValidationResult
        view={state.view}
        locale={locale}
        timeZone={business.timeZone}
        out={business.status === "out"}
      />
    );
  }

  const purchaseHref = `/${locale}/provider/validate/${encodeURIComponent(state.view.code ?? "")}/purchase?v=${state.view.validationId}`;
  if (state.kind === "done") {
    const { result, view } = state;
    return (
      <div className="provider-column">
        <section className="card provider-result is-valid" aria-labelledby={`${id}-done`}>
          <span className="provider-result-icon" aria-hidden="true">
            <Icon data={check} />
          </span>
          <h1 id={`${id}-done`} ref={doneHeading} tabIndex={-1}>
            {t("done")}
          </h1>
          <p className="provider-result-code">{view.code}</p>
          <ul className="provider-redeemed">
            {result.items.map((item) => (
              <li key={item.name}>
                {item.name} · {provider("points", { count: item.points })}
              </li>
            ))}
          </ul>
          <p>{t("left", { points: provider("points", { count: result.balance }) })}</p>
        </section>
        <div className="alert alert-info">
          <p>
            <strong>{t("deliverTitle")}</strong>
          </p>
          <p>{t("deliverBody")}</p>
        </div>
        <div className="provider-actions">
          <Link className="button button-primary" href={`/${locale}/provider`}>
            {provider("result.another")}
          </Link>
          {resultActions(view, business.status === "out").register ? (
            // A full page load, so the purchase page's geolocation policy applies (C18).
            <a className="button button-secondary" href={purchaseHref}>
              {t("alsoBought")}
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  const { view, catalog } = state;
  const byId = new Map(catalog.souvenirs.map((item) => [item.souvenirId, item]));
  const spent = chosen.reduce((sum, souvenirId) => sum + (byId.get(souvenirId)?.points ?? 0), 0);
  const left = catalog.balance - spent;

  function toggle(souvenirId: string) {
    setMessage(null);
    setChosen((current) =>
      current.includes(souvenirId)
        ? current.filter((item) => item !== souvenirId)
        : [...current, souvenirId],
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (chosen.length === 0 || left < 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiFetch<ProviderRedemptionResult>(
        businessPath(business.businessId, "/redemptions"),
        { method: "POST", body: { validationId: view.validationId, souvenirIds: chosen } },
      );
      setState({
        kind: "done",
        view: { ...view, redemption: { redemptionId: result.redemptionId, points: result.points } },
        result,
      });
    } catch (error) {
      const code = error instanceof ApiError ? error.problem.code : "network";
      setMessage(t(REFUSALS[code] ?? "failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="provider-redeem">
      <header className="provider-redeem-header">
        <h1>{t("title")}</h1>
        <p className="provider-result-code">{view.code}</p>
      </header>
      <dl className="card provider-redeem-balance">
        <div>
          <dt>{t("available")}</dt>
          <dd className="provider-redeem-points">
            {provider("points", { count: catalog.balance })}
          </dd>
          <dd className="muted">
            {t("validUntil", { date: formatShortDay(locale, catalog.validUntil) })}
          </dd>
        </div>
      </dl>
      <form className="provider-redeem-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="provider-catalog">
          <legend>{t("catalog")}</legend>
          {catalog.souvenirs.length === 0 ? <p className="muted">{t("empty")}</p> : null}
          <ul>
            {catalog.souvenirs.map((item) => {
              const selected = chosen.includes(item.souvenirId);
              const fits = selected || item.points <= left;
              return (
                <li key={item.souvenirId}>
                  <label className={`souvenir-option${fits ? "" : " is-disabled"}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={!fits || busy}
                      onChange={() => toggle(item.souvenirId)}
                    />
                    {item.imageUrl ? <img src={item.imageUrl} alt="" /> : null}
                    <span className="souvenir-option-text">
                      <span className="souvenir-option-name">{item.name}</span>
                      <span className="souvenir-option-meta">
                        <span className="souvenir-option-points">
                          {provider("points", { count: item.points })}
                        </span>
                        {fits ? null : (
                          <span className="badge badge-neutral">{t("notEnough")}</span>
                        )}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
        <div className="card provider-redeem-summary">
          <p role="status">
            {t("summary", {
              items: t("items", { count: chosen.length }),
              points: provider("points", { count: spent }),
              left: provider("points", { count: left }),
            })}
          </p>
          {message ? (
            <p className="alert alert-error" role="alert">
              {message}
            </p>
          ) : null}
          <button
            type="submit"
            className="button button-primary"
            disabled={busy || chosen.length === 0}
          >
            {busy ? t("submitting") : t("submit", { points: provider("points", { count: spent }) })}
          </button>
          <p className="muted">{t("confirmNote")}</p>
        </div>
      </form>
    </div>
  );
}
