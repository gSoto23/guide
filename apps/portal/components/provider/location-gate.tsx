"use client";

import { useTranslations } from "next-intl";
import { Icon, pin } from "@guidesk/ui";

export type LocationState =
  | { kind: "checking" }
  | { kind: "ask" }
  | { kind: "locating" }
  | { kind: "ready" }
  | { kind: "blocked"; reason: "denied" | "unavailable" | "timeout" };

/**
 * The location a purchase needs (spec 029 C18, FR-017; spec 039 mockups): a row «Ubicación · Se
 * guarda con la compra» with «Lista», or «Permitir» before the phone asks. When it is denied,
 * unavailable or too slow, «Registrar compra» stays blocked and this says how to turn it on in
 * iPhone and Android, with «Reintentar». The amount and the photo stay filled in.
 */
export function LocationGate({
  state,
  onRequest,
}: {
  state: LocationState;
  onRequest: () => void;
}) {
  const t = useTranslations("provider.purchase");
  return (
    <div className="provider-step">
      <div className="provider-step-row">
        <span className="provider-step-icon" aria-hidden="true">
          <Icon data={pin} size={20} />
        </span>
        <span className="provider-step-text">
          <span className="provider-step-title">{t("location")}</span>
          <span className="provider-step-detail">{t("locationDetail")}</span>
        </span>
        <span role="status" className="provider-step-state">
          {state.kind === "ready" ? (
            <span className="badge badge-success">{t("locationReady")}</span>
          ) : null}
          {state.kind === "locating" || state.kind === "checking" ? (
            <span className="badge badge-neutral">{t("locating")}</span>
          ) : null}
          {state.kind === "blocked" ? (
            <span className="badge badge-danger">{t("locationBlockedShort")}</span>
          ) : null}
        </span>
        {state.kind === "ask" ? (
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={onRequest}
          >
            {t("locationAllow")}
          </button>
        ) : null}
      </div>
      {state.kind === "blocked" ? (
        <div className="alert alert-warning provider-location" role="alert">
          <p>
            <strong>{t("locationBlocked")}</strong>
          </p>
          <p>{state.reason === "denied" ? t("locationDenied") : t("locationUnavailable")}</p>
          <p>{t("locationIos")}</p>
          <p>{t("locationAndroid")}</p>
          <button type="button" className="button button-secondary" onClick={onRequest}>
            {t("locationRetry")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
