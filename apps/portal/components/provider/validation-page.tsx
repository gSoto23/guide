"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { ProviderValidationView } from "@guidesk/contracts";
import { ApiError, apiFetch, type Problem } from "@/lib/api";
import { businessPath } from "@/lib/provider/api";
import { PurchaseForm } from "./purchase-form";
import { useProvider } from "./provider-context";
import { resultActions, ValidationProblem, ValidationResult } from "./validation-result";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State =
  | { kind: "loading" }
  | { kind: "view"; view: ProviderValidationView }
  | { kind: "problem"; problem: Problem };

/**
 * The result page (spec 029 P2): validates the code in the path once, then keeps `?v=` in the
 * address so a reload reads the same validation instead of making another (FR-013). While the
 * validation can take a purchase, the purchase form is on this same page (spec 039 mockups, «Código
 * y compra, juntos»); otherwise the result says why (registered, window closed, out, refused).
 */
export function ValidationPage({ code, validationId }: { code: string; validationId?: string }) {
  const t = useTranslations("provider.validate");
  const { locale, business } = useProvider();
  const [state, setState] = useState<State>({ kind: "loading" });
  const started = useRef<string | null>(null);
  const known = validationId && UUID.test(validationId) ? validationId : null;

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const view = known
        ? await apiFetch<ProviderValidationView>(
            businessPath(business.businessId, `/validations/${known}`),
          )
        : await apiFetch<ProviderValidationView>(
            businessPath(business.businessId, "/validations"),
            {
              method: "POST",
              body: { code },
            },
          );
      if (!known) {
        const path = `/${locale}/provider/validate/${encodeURIComponent(view.code ?? code)}`;
        window.history.replaceState(null, "", `${path}?v=${view.validationId}`);
      }
      setState({ kind: "view", view });
    } catch (error) {
      setState({
        kind: "problem",
        problem: error instanceof ApiError ? error.problem : { status: 0, code: "network" },
      });
    }
  }, [business.businessId, code, known, locale]);

  useEffect(() => {
    const key = `${business.businessId}:${code}:${known ?? ""}`;
    if (started.current === key) return;
    started.current = key;
    void load();
  }, [business.businessId, code, known, load]);

  if (state.kind === "loading") {
    return (
      <p className="muted" role="status">
        {t("validating")}
      </p>
    );
  }
  if (state.kind === "problem") {
    return (
      <ValidationProblem
        problem={state.problem}
        locale={locale}
        timeZone={business.timeZone}
        onRetry={() => void load()}
      />
    );
  }
  const out = business.status === "out";
  if (resultActions(state.view, out).register) return <PurchaseForm view={state.view} />;
  return (
    <ValidationResult view={state.view} locale={locale} timeZone={business.timeZone} out={out} />
  );
}
