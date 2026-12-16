"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { AccountDetail, AccountTopUp } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import {
  EXTRA_CHOICES,
  PLAN_IDS,
  accountStatusClass,
  parseReplies,
  planBody,
  planForm,
  planFormErrors,
  type PlanFormErrors,
  type PlanFormState,
} from "@/lib/admin/accounts";
import { focusSoon } from "@/lib/admin/focus";
import { mixParts } from "@/lib/plan";
import { formatUsd } from "@/lib/provider/format";
import { useSubmissionKey } from "@/lib/admin/submission-key";
import { problemOf } from "@/lib/properties-api";
import { AccountDemo } from "./account-demo";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";

function useErrorText() {
  const errorsT = useTranslations("errors");
  return (code: string | undefined) =>
    code && errorsT.has(code) ? errorsT(code) : errorsT("internal_error");
}

/**
 * Plans and prices (spec 034a FR-015 to FR-017): each house's plan, the plan for houses after the
 * 2 Free ones, the custom reply cap and the volume prices, with a note. Blank values use the
 * plans' own. Several houses change in one save; at most 2 active houses stay Free.
 */
function PlanCard({
  account,
  onSaved,
  onConflict,
}: {
  account: AccountDetail;
  onSaved: (account: AccountDetail, message: string) => void;
  /** Someone changed the plans or their settings meanwhile: the panel reads the account again. */
  onConflict: () => void;
}) {
  const t = useTranslations("admin.accounts");
  const errorText = useErrorText();
  const write = useAdminWrite();
  const id = useId();
  const [form, setForm] = useState<PlanFormState>(() => planForm(account));
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = planFormErrors(form, account);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setMessage(t("fixErrors"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await write(() =>
        apiFetch<AccountDetail>(`/api/v1/admin/accounts/${account.workspaceId}/plan`, {
          method: "PUT",
          body: planBody(form, account),
        }),
      );
      if (!saved) return;
      setForm(planForm(saved));
      onSaved(saved, t("plan.saved"));
    } catch (caught) {
      const problem = problemOf(caught);
      if (problem?.code === "plan_changed") onConflict();
      else setMessage(errorText(problem?.code));
    } finally {
      setBusy(false);
    }
  }

  const described = (key: keyof PlanFormErrors) =>
    errors[key] ? { "aria-invalid": true as const, "aria-describedby": `${id}-${key}-error` } : {};
  const fieldError = (key: keyof PlanFormErrors, text: string) =>
    errors[key] ? (
      <span className="field-error" id={`${id}-${key}-error`}>
        {text}
      </span>
    ) : null;
  const text = (key: "aiReplies" | "proPrice" | "businessPrice" | "note") => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) =>
      setForm((previous) => ({ ...previous, [key]: event.target.value })),
    ...described(key),
  });

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t("plan.title")}</h3>
      <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset {...described("houses")}>
          <legend>{t("plan.houses")}</legend>
          <p className="muted">{t("plan.freeRule")}</p>
          {account.houses.length === 0 ? <p className="muted">{t("plan.noHouses")}</p> : null}
          <div className="field-row">
            {account.houses.map((house) => (
              <label key={house.id}>
                {house.status === "removed"
                  ? t("plan.removedHouse", { name: house.name })
                  : house.name}
                <select
                  value={form.houses[house.id]}
                  onChange={(event) => {
                    const plan = event.target.value as PlanFormState["houses"][string];
                    setForm((previous) => ({
                      ...previous,
                      houses: { ...previous.houses, [house.id]: plan },
                    }));
                  }}
                >
                  {PLAN_IDS.map((plan) => (
                    <option key={plan} value={plan}>
                      {t(`plans.${plan}`)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {fieldError("houses", t("plan.freeRule"))}
        </fieldset>
        <fieldset>
          <legend>{t("plan.extra")}</legend>
          <div className="segmented">
            {EXTRA_CHOICES.map((choice) => (
              <label key={choice} className="checkbox">
                <input
                  type="radio"
                  name={`${id}-extra`}
                  checked={form.extra === choice}
                  onChange={() => setForm((previous) => ({ ...previous, extra: choice }))}
                />
                {choice === "none" ? t("plan.extraNone") : t(`plans.${choice}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("plan.custom")}</legend>
          <p className="muted">{t("plan.customHelp")}</p>
          <div className="field-row">
            <label>
              {t("plan.replies")}
              <input
                inputMode="numeric"
                autoComplete="off"
                placeholder={t("plan.planValue")}
                {...text("aiReplies")}
              />
              {fieldError("aiReplies", t("plan.limitRule"))}
            </label>
            <label>
              {t("plan.proPrice")}
              <input inputMode="decimal" autoComplete="off" placeholder="5" {...text("proPrice")} />
              {fieldError("proPrice", t("plan.priceRule"))}
            </label>
            <label>
              {t("plan.businessPrice")}
              <input
                inputMode="decimal"
                autoComplete="off"
                placeholder="10"
                {...text("businessPrice")}
              />
              {fieldError("businessPrice", t("plan.priceRule"))}
            </label>
          </div>
        </fieldset>
        <label>
          {t("note")}
          <input maxLength={200} {...text("note")} />
          {fieldError("note", t("noteRule"))}
        </label>
        {account.planNote ? (
          <p className="muted">{t("plan.lastNote", { note: account.planNote })}</p>
        ) : null}
        <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
          {message}
        </p>
        <div className="actions">
          <button type="submit" className="button" disabled={busy}>
            {busy ? t("saving") : t("plan.save")}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Lowers what is left of one top-up (spec 027 FR-032); the record keeps the old value. */
function CorrectTopUp({
  account,
  topUp,
  onSaved,
  onCancel,
}: {
  account: AccountDetail;
  topUp: AccountTopUp;
  onSaved: (account: AccountDetail, message: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.accounts");
  const errorText = useErrorText();
  const write = useAdminWrite();
  const id = useId();
  const [remaining, setRemaining] = useState(String(topUp.remaining));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = /^\d{1,6}$/.test(remaining.trim()) ? Number(remaining.trim()) : NaN;
    if (!(value >= 0 && value < topUp.remaining) || note.trim().length === 0) {
      setMessage(t("topUps.correctRule", { remaining: topUp.remaining }));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await write(() =>
        apiFetch<AccountDetail>(
          `/api/v1/admin/accounts/${account.workspaceId}/top-ups/${topUp.id}`,
          { method: "PATCH", body: { remaining: value, note: note.trim() } },
        ),
      );
      if (!saved) return;
      onSaved(saved, t("topUps.corrected", { remaining: value }));
    } catch (caught) {
      const problem = problemOf(caught);
      setMessage(
        problem?.fields
          ? t("topUps.correctRule", { remaining: topUp.remaining })
          : errorText(problem?.code),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
      <div className="field-row">
        <label>
          {t("topUps.remaining")}
          <input
            inputMode="numeric"
            autoComplete="off"
            data-focus={`top-up-${topUp.id}-remaining`}
            value={remaining}
            onChange={(event) => setRemaining(event.target.value)}
          />
        </label>
        <label>
          {t("note")}
          <input maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
      </div>
      <p
        role="status"
        id={`${id}-status`}
        className={message ? "alert alert-error" : "visually-hidden"}
      >
        {message}
      </p>
      <div className="actions">
        <button type="submit" className="button" disabled={busy}>
          {busy ? t("saving") : t("topUps.saveCorrection")}
        </button>
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

/** «Recarga de respuestas» (spec 027 FR-032, A7): +50, +100 or another amount, with a note. */
function TopUpCard({
  account,
  locale,
  onSaved,
}: {
  account: AccountDetail;
  locale: string;
  onSaved: (account: AccountDetail, message: string) => void;
}) {
  const t = useTranslations("admin.accounts");
  const errorText = useErrorText();
  const write = useAdminWrite();
  const submission = useSubmissionKey();
  const id = useId();
  const [choice, setChoice] = useState<"50" | "100" | "other">("50");
  const [other, setOther] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Costa_Rica",
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const replies = choice === "other" ? parseReplies(other) : Number(choice);
    if (replies === null) {
      setMessage(t("topUps.amountRule"));
      return;
    }
    if (note.trim().length === 0) {
      setMessage(t("noteRule"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const body = { replies, note: note.trim() };
      // A retry after a lost answer reuses the key, so the replies are granted once.
      const saved = await write(() =>
        apiFetch<AccountDetail>(`/api/v1/admin/accounts/${account.workspaceId}/top-ups`, {
          method: "POST",
          body,
          headers: submission.headersFor(body),
        }),
      );
      if (!saved) return;
      submission.reset();
      setNote("");
      setOther("");
      onSaved(saved, t("topUps.added", { replies: number.format(replies) }));
    } catch (caught) {
      setMessage(errorText(problemOf(caught)?.code));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} tabIndex={-1} data-focus={`${id}-title`}>
        {t("topUps.title")}
      </h3>
      <p>
        {t("topUps.usage", {
          name: account.name,
          used: number.format(account.replies.used),
          limit: number.format(account.replies.limit),
        })}
      </p>
      <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset>
          <legend>{t("topUps.amount")}</legend>
          <div className="segmented">
            {(["50", "100", "other"] as const).map((value) => (
              <label key={value} className="checkbox">
                <input
                  type="radio"
                  name={`${id}-amount`}
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                />
                {value === "other" ? t("topUps.other") : `+${value}`}
              </label>
            ))}
          </div>
          {choice === "other" ? (
            <label>
              {t("topUps.otherLabel")}
              <input
                inputMode="numeric"
                autoComplete="off"
                value={other}
                onChange={(event) => setOther(event.target.value)}
              />
            </label>
          ) : null}
        </fieldset>
        <label>
          {t("note")}
          <input maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
          {message}
        </p>
        <div className="actions">
          <button type="submit" className="button" disabled={busy}>
            {busy ? t("saving") : t("topUps.add")}
          </button>
        </div>
      </form>
      <p className="muted">{t("topUps.priceTbd")}</p>
      {account.topUps.length > 0 ? (
        <>
          <h4>{t("topUps.open")}</h4>
          <ul className="top-up-list">
            {account.topUps.map((topUp) => (
              <li key={topUp.id}>
                <p>
                  {t("topUps.row", {
                    remaining: number.format(topUp.remaining),
                    granted: number.format(topUp.granted),
                    expires: date.format(new Date(topUp.expiresAt)),
                  })}
                </p>
                {correcting === topUp.id ? (
                  <CorrectTopUp
                    account={account}
                    topUp={topUp}
                    onSaved={(saved, text) => {
                      setCorrecting(null);
                      onSaved(saved, text);
                      focusSoon(`${id}-title`);
                    }}
                    onCancel={() => {
                      focusSoon(`top-up-${topUp.id}-correct`);
                      setCorrecting(null);
                    }}
                  />
                ) : topUp.remaining > 0 ? (
                  <button
                    type="button"
                    className="button button-quiet"
                    data-focus={`top-up-${topUp.id}-correct`}
                    onClick={() => {
                      setCorrecting(topUp.id);
                      focusSoon(`top-up-${topUp.id}-remaining`);
                    }}
                  >
                    {t("topUps.correct")}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

/** One account (spec 027 US6; spec 034a US2): its summary, plans and prices, and top-ups. */
export function AccountPanel({
  workspaceId,
  locale,
  onChanged,
  onDeleted,
  onClose,
}: {
  workspaceId: string;
  locale: string;
  onChanged: () => void;
  onDeleted: (message: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("admin.accounts");
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const checkAccess = useAdminAccessCheck();
  const number = new Intl.NumberFormat(locale);

  useEffect(() => {
    let live = true;
    setAccount(null);
    setFailed(false);
    apiFetch<AccountDetail>(`/api/v1/admin/accounts/${workspaceId}`)
      .then((detail) => {
        if (!live) return;
        setAccount(detail);
        heading.current?.focus();
      })
      .catch((caught: unknown) => {
        if (!live) return;
        setFailed(true);
        void checkAccess(caught);
      });
    return () => {
      live = false;
    };
  }, [workspaceId, checkAccess]);

  /** After a refused plan change: the account as it is now, and why the form changed. */
  const reloadChanged = useCallback(async () => {
    try {
      setAccount(await apiFetch<AccountDetail>(`/api/v1/admin/accounts/${workspaceId}`));
      setNotice(t("plan.changed"));
      heading.current?.focus();
    } catch (caught) {
      setFailed(true);
      await checkAccess(caught);
    }
  }, [workspaceId, t, checkAccess]);

  const saved = (detail: AccountDetail, message: string) => {
    setAccount(detail);
    setNotice(message);
    onChanged();
  };

  return (
    <section className="account-panel" aria-labelledby={`${id}-title`}>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!account && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {account ? (
        <>
          <div className="account-panel-head">
            <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
              {account.name}
            </h2>
            <button type="button" className="button button-quiet" onClick={onClose}>
              {t("close")}
            </button>
          </div>
          <p className="muted">{account.ownerEmail ?? t("noOwner")}</p>
          <p>
            <span className={accountStatusClass(account.status)}>
              {t(`statuses.${account.status}`)}
            </span>{" "}
            {t("summary", {
              mix:
                mixParts(account.mix)
                  .map(({ plan, count }) => `${count} ${t(`plans.${plan}`)}`)
                  .join(" · ") || t("noActiveHouses"),
              replies: number.format(account.limits.aiReplies),
              total: formatUsd(locale, account.totalCents),
            })}
          </p>
          <p role="status" className={notice ? "alert alert-success" : "visually-hidden"}>
            {notice}
          </p>
          <PlanCard
            key={`${account.workspaceId}-${account.changedAt ?? "never"}`}
            account={account}
            onSaved={saved}
            onConflict={() => void reloadChanged()}
          />
          <TopUpCard account={account} locale={locale} onSaved={saved} />
          {account.status === "demo" ? (
            <AccountDemo account={account} locale={locale} onDeleted={onDeleted} />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
