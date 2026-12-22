"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AccountCharge, AccountDetail } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { chargeOpen, chargeStateClass } from "@/lib/admin/accounts";
import { focusSoon } from "@/lib/admin/focus";
import { problemOf } from "@/lib/properties-api";
import { formatLongDay, formatMonth, formatUsd } from "@/lib/provider/format";
import { useAdminWrite } from "./admin-actions";

type Action = "retry" | "waive";

/** «Reintentar» or «Condonar» with its note; the API asks for the passkey. */
function ChargeActionForm({
  account,
  charge,
  action,
  locale,
  onSaved,
  onCancel,
}: {
  account: AccountDetail;
  charge: AccountCharge;
  action: Action;
  locale: string;
  onSaved: (account: AccountDetail) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.accounts");
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (note.trim().length === 0) {
      setMessage(t("noteRule"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await write(() =>
        apiFetch<AccountDetail>(
          `/api/v1/admin/accounts/${account.workspaceId}/charges/${charge.id}/${action}`,
          { method: "POST", body: { note: note.trim() } },
        ),
      );
      if (saved) onSaved(saved);
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "";
      setMessage(code && errorsT.has(code) ? errorsT(code) : errorsT("internal_error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
      <p>
        {t(`billing.${action}Help`, {
          month: formatMonth(locale, charge.month),
          amount: formatUsd(locale, charge.totalCents),
        })}
      </p>
      <label>
        {t("note")}
        <input
          maxLength={200}
          data-focus={`charge-${charge.id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
        {message}
      </p>
      <div className="actions">
        <button
          type="submit"
          className={action === "waive" ? "button button-danger" : "button"}
          disabled={busy}
        >
          {busy ? t("saving") : t(`billing.${action}`)}
        </button>
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

/**
 * The account's card and its months (spec 034b US5, FR-023; spec 039 drawing 08): brand and last
 * digits, never a token, with «Ver cobros»; each charge with its state, tries and receipt; an
 * unpaid month can be tried again or waived. The months show at once when one is unpaid.
 */
export function AccountBilling({
  account,
  locale,
  onSaved,
}: {
  account: AccountDetail;
  locale: string;
  onSaved: (account: AccountDetail, message: string) => void;
}) {
  const t = useTranslations("admin.accounts");
  const id = useId();
  const [open, setOpen] = useState<{ charge: string; action: Action } | null>(null);
  const { card, charges } = account.billing;
  const [shown, setShown] = useState(() => charges.some((charge) => chargeOpen(charge.state)));

  const detail = (charge: AccountCharge) =>
    [
      charge.reason ? t(`billing.reasons.${charge.reason}`) : null,
      t("billing.attempts", { count: charge.attempts }),
      charge.nextAttemptOn && chargeOpen(charge.state)
        ? t("billing.next", { date: formatLongDay(locale, charge.nextAttemptOn) })
        : null,
      charge.reference ? t("billing.reference", { reference: charge.reference }) : null,
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <section className="account-billing" aria-labelledby={`${id}-title`}>
      <div className="account-line">
        <div>
          <h3
            id={`${id}-title`}
            className="account-line-title"
            tabIndex={-1}
            data-focus={`${id}-title`}
          >
            {t("billing.title")}
          </h3>
          <p className="muted">
            {card
              ? t("billing.card", { last4: card.last4, brand: card.brand })
              : t("billing.noCard")}
          </p>
        </div>
        <button
          type="button"
          className="button button-link"
          aria-expanded={shown}
          aria-controls={`${id}-charges`}
          onClick={() => setShown(!shown)}
        >
          {shown ? t("billing.hide") : t("billing.show")}
        </button>
      </div>
      <div id={`${id}-charges`} hidden={!shown}>
        {charges.length === 0 ? <p className="muted">{t("billing.none")}</p> : null}
        <ul className="top-up-list">
          {charges.map((charge) => {
            const month = formatMonth(locale, charge.month);
            return (
              <li key={charge.id} data-charge={charge.month}>
                <p>
                  <strong>
                    {t("billing.row", { month, amount: formatUsd(locale, charge.totalCents) })}
                  </strong>{" "}
                  <span className={chargeStateClass(charge.state)}>
                    {t(`billing.states.${charge.state}`)}
                  </span>
                </p>
                <p className="muted">{detail(charge)}</p>
                {open?.charge === charge.id ? (
                  <ChargeActionForm
                    key={open.action}
                    account={account}
                    charge={charge}
                    action={open.action}
                    locale={locale}
                    onSaved={(saved) => {
                      onSaved(
                        saved,
                        t(open.action === "retry" ? "billing.retried" : "billing.waived"),
                      );
                      setOpen(null);
                      focusSoon(`${id}-title`);
                    }}
                    onCancel={() => {
                      focusSoon(`charge-${charge.id}-${open.action}`);
                      setOpen(null);
                    }}
                  />
                ) : chargeOpen(charge.state) ? (
                  <div className="actions">
                    {(["retry", "waive"] as const).map((action) => (
                      <button
                        key={action}
                        type="button"
                        className="button button-quiet"
                        aria-label={t("billing.forMonth", {
                          action: t(`billing.${action}`),
                          month,
                        })}
                        data-focus={`charge-${charge.id}-${action}`}
                        onClick={() => {
                          setOpen({ charge: charge.id, action });
                          focusSoon(`charge-${charge.id}-note`);
                        }}
                      >
                        {t(`billing.${action}`)}
                      </button>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
