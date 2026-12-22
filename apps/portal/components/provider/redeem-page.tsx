"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  ProviderRedemptionResult,
  ProviderSouvenirs,
  ProviderValidationView,
} from "@guidesk/contracts";
import { check, Icon, plus } from "@guidesk/ui";
import { ApiError, apiFetch, type Problem } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { purchaseHref } from "@/lib/provider/purchase";
import { BackLink } from "../shell/back-link";
import { useProvider } from "./provider-context";
import { SumRows } from "./sum-rows";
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
 * Canjear puntos (spec 029 P4, FR-030 to FR-032; spec 039 mockups): «Tiene 84 puntos», the shop's
 * catalog with a − 1 + stepper against the code's balance, «No alcanza» on what no longer fits,
 * «Va a usar» and «Le quedan», and the delivery note once registered. A redemption lists each
 * souvenir once, so the stepper stops at 1.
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

  // A full page load to the purchase form, so its location policy applies (spec 029 C18).
  const purchaseLink = purchaseHref(locale, state.view.code ?? "", state.view.validationId);
  if (state.kind === "done") {
    const { result, view } = state;
    return (
      <div className="provider-column provider-done">
        <div className="provider-done-head">
          <span className="provider-done-icon" aria-hidden="true">
            <Icon data={check} size={34} />
          </span>
          <h1 id={`${id}-done`} ref={doneHeading} tabIndex={-1}>
            {t("done")}
          </h1>
          <p className="provider-code-text">{view.code}</p>
        </div>
        <SumRows
          className="card"
          rows={[
            ...result.items.map((item) => ({
              label: item.name,
              value: provider("points", { count: item.points }),
            })),
            { label: t("leftLabel"), value: provider("points", { count: result.balance }) },
          ]}
        />
        <div className="alert alert-info">
          <p>
            <strong>{t("deliverTitle")}</strong>
          </p>
          <p>{t("deliverBody")}</p>
        </div>
        <Link className="button button-primary" href={`/${locale}/provider`}>
          {provider("result.another")}
        </Link>
        {resultActions(view, business.status === "out").register ? (
          <a className="button button-secondary" href={purchaseLink}>
            {t("alsoBought")}
          </a>
        ) : null}
      </div>
    );
  }

  const { view, catalog } = state;
  const byId = new Map(catalog.souvenirs.map((item) => [item.souvenirId, item]));
  const spent = chosen.reduce((sum, souvenirId) => sum + (byId.get(souvenirId)?.points ?? 0), 0);
  const left = catalog.balance - spent;

  // One of each souvenir per redemption (a redemption lists a souvenir once).
  function choose(souvenirId: string, take: boolean) {
    setMessage(null);
    setChosen((current) =>
      take
        ? [...current.filter((item) => item !== souvenirId), souvenirId]
        : current.filter((item) => item !== souvenirId),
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
    <div className="provider-column provider-redeem">
      {resultActions(view, business.status === "out").register ? (
        <a className="back-link" href={purchaseLink}>
          {t("back")}
        </a>
      ) : (
        <BackLink href={`/${locale}/provider`} label={provider("purchase.another")} />
      )}
      <h1>{t("title")}</h1>
      <SumRows
        className="card"
        rows={[{ label: t("has"), value: provider("points", { count: catalog.balance }) }]}
      />
      <form className="provider-redeem-form" onSubmit={(event) => void submit(event)} noValidate>
        {catalog.souvenirs.length === 0 ? <p className="muted">{t("empty")}</p> : null}
        <ul className="card provider-catalog" aria-label={t("catalog")}>
          {catalog.souvenirs.map((item) => {
            const count = chosen.includes(item.souvenirId) ? 1 : 0;
            const fits = count > 0 || item.points <= left;
            return (
              <li key={item.souvenirId} className={`souvenir-option${fits ? "" : " is-disabled"}`}>
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt="" width={54} height={54} />
                ) : (
                  <span className="souvenir-option-blank" aria-hidden="true" />
                )}
                <span className="souvenir-option-text">
                  <span className="souvenir-option-name">{item.name}</span>
                  <span className="souvenir-option-points">
                    {provider("points", { count: item.points })}
                  </span>
                </span>
                {fits ? (
                  <span className="souvenir-stepper">
                    <button
                      type="button"
                      disabled={busy || count === 0}
                      onClick={() => choose(item.souvenirId, false)}
                    >
                      <span aria-hidden="true">−</span>
                      <span className="visually-hidden">{t("less", { name: item.name })}</span>
                    </button>
                    <output aria-label={t("count", { name: item.name })}>{count}</output>
                    <button
                      type="button"
                      disabled={busy || count === 1}
                      onClick={() => choose(item.souvenirId, true)}
                    >
                      <Icon data={plus} size={18} />
                      <span className="visually-hidden">{t("more", { name: item.name })}</span>
                    </button>
                  </span>
                ) : (
                  <span className="souvenir-option-state">{t("notEnough")}</span>
                )}
              </li>
            );
          })}
        </ul>
        <div role="status">
          <SumRows
            className="card"
            rows={[
              { label: t("using"), value: provider("points", { count: spent }) },
              { label: t("leftLabel"), value: provider("points", { count: left }) },
            ]}
          />
        </div>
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
        <p className="provider-foot">{t("confirmNote")}</p>
      </form>
    </div>
  );
}
