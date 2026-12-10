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
 * The purchase page (spec 029 P3): reads the validation in `?v=` and shows the form only while
 * it can still take a purchase; otherwise the result says why (registered, window closed, out).
 */
export function PurchasePage({ validationId }: { validationId?: string }) {
  const t = useTranslations("provider.validate");
  const { locale, business } = useProvider();
  const [state, setState] = useState<State>({ kind: "loading" });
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
      setState({ kind: "view", view });
    } catch (error) {
      setState({
        kind: "problem",
        problem: error instanceof ApiError ? error.problem : { status: 0, code: "network" },
      });
    }
  }, [business.businessId, validationId]);

  useEffect(() => {
    const key = `${business.businessId}:${validationId ?? ""}`;
    if (started.current === key) return;
    started.current = key;
    void load();
  }, [business.businessId, load, validationId]);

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
  if (!resultActions(state.view, out).register) {
    return (
      <ValidationResult view={state.view} locale={locale} timeZone={business.timeZone} out={out} />
    );
  }
  return <PurchaseForm view={state.view} />;
}
