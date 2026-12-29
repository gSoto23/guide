"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { chevron, close, house as houseIcon, Icon } from "@guidesk/ui";
import type { AccountDetail, AccountTopUp } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import {
  EXTRA_CHOICES,
  PLAN_IDS,
  accountStatusClass,
  parseReplies,
  planBody,
  planForm,
  planFormChanged,
  planFormErrors,
  type PlanFormErrors,
  type PlanFormState,
} from "@/lib/admin/accounts";
import { focusSoon } from "@/lib/admin/focus";
import { costaRicaToday } from "@/lib/money";
import { formatMonthName, formatUsd } from "@/lib/provider/format";
import { useSubmissionKey } from "@/lib/admin/submission-key";
import { problemOf } from "@/lib/properties-api";
import { AccountBilling } from "./account-billing";
import { AccountHouseSheetView } from "./account-house-sheet";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";
import { SupportEntryDialog } from "./support-entry-dialog";

function useErrorText() {
  const errorsT = useTranslations("errors");
  return (code: string | undefined) =>
    code && errorsT.has(code) ? errorsT(code) : errorsT("internal_error");
}

/**
 * Plans and prices (spec 034a FR-015 to FR-017; spec 039 drawing 08): each house's plan on its own
 * line, then «Tope y precio propios» (the plan for houses after the 2 Free ones, the custom reply
 * cap and the volume prices) behind «Cambiar». The note and «Guardar planes» appear once something
 * changes. Blank values use the plans' own; several houses change in one save; at most 2 active
 * houses stay Free.
 */
function PlanCard({
  account,
  locale,
  onSaved,
  onConflict,
  onOpenHouse,
  onAddHouse,
}: {
  account: AccountDetail;
  locale: string;
  onSaved: (account: AccountDetail, message: string) => void;
  /** Someone changed the plans or their settings meanwhile: the panel reads the account again. */
  onConflict: () => void;
  /** Spec 046 FR-B02: a house's name opens its read-only sheet. */
  onOpenHouse: (propertyId: string) => void;
  /** Spec 046 FR-C30: «Agregar casa» opens the support entry. */
  onAddHouse: () => void;
}) {
  const t = useTranslations("admin.accounts");
  const houseT = useTranslations("admin.accounts.house");
  const errorText = useErrorText();
  const write = useAdminWrite();
  const id = useId();
  const [form, setForm] = useState<PlanFormState>(() => planForm(account));
  const [custom, setCustom] = useState(false);
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const changed = planFormChanged(form, account);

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
      setCustom(false);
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

  /** «Límite y precios de lista», or the account's own, then where houses past the 2 Free go. */
  const ownLine = [
    account.custom.aiReplies === null &&
    account.prices.proCents === null &&
    account.prices.businessCents === null
      ? t("plan.listValues")
      : [
          account.custom.aiReplies === null
            ? null
            : t("plan.ownCap", {
                replies: new Intl.NumberFormat(locale).format(account.custom.aiReplies),
              }),
          account.prices.proCents === null
            ? null
            : t("plan.ownPrice", {
                plan: t("plans.pro"),
                price: formatUsd(locale, account.prices.proCents),
              }),
          account.prices.businessCents === null
            ? null
            : t("plan.ownPrice", {
                plan: t("plans.business"),
                price: formatUsd(locale, account.prices.businessCents),
              }),
        ]
          .filter(Boolean)
          .join(" · "),
    account.extraPropertyPlan
      ? t("plan.newHouses", { plan: t(`plans.${account.extraPropertyPlan}`) })
      : t("plan.noNewHouses"),
  ].join(" · ");

  return (
    <section className="account-plans" aria-labelledby={`${id}-title`}>
      <div className="account-section-head">
        <h3 id={`${id}-title`}>{t("housesTitle")}</h3>
        <button type="button" className="button button-link account-add-house" onClick={onAddHouse}>
          {t("support.addHouse")}
        </button>
      </div>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="account-houses" {...described("houses")}>
          <legend className="visually-hidden">{t("plan.houses")}</legend>
          {account.houses.length === 0 ? <p className="muted">{t("plan.noHouses")}</p> : null}
          {account.houses.map((house) => (
            <div key={house.id} className="account-line account-house">
              {house.photoUrl ? (
                <img className="account-house-photo" src={house.photoUrl} alt="" />
              ) : (
                <span className="account-house-photo account-house-photo-empty" aria-hidden="true">
                  <Icon data={houseIcon} size={20} />
                </span>
              )}
              <div className="account-house-text">
                {house.status === "removed" ? (
                  <span className="account-line-title">
                    {t("plan.removedHouse", { name: house.name })}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="button button-link account-house-name"
                    onClick={() => onOpenHouse(house.id)}
                  >
                    <span>{house.name}</span>
                    <Icon data={chevron} size={16} />
                  </button>
                )}
                <span className="muted">
                  {[
                    house.zone,
                    houseT(
                      house.guide === "published"
                        ? "guidePublished"
                        : house.guide
                          ? "guideUnpublished"
                          : "noGuide",
                    ),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <label htmlFor={`${id}-house-${house.id}`} className="visually-hidden">
                {t("plan.houseSelect", { name: house.name })}
              </label>
              <select
                id={`${id}-house-${house.id}`}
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
            </div>
          ))}
          {fieldError("houses", t("plan.freeRule"))}
        </fieldset>
        <div className="account-line">
          <div>
            <p className="account-line-title">{t("plan.custom")}</p>
            <p className="muted">{ownLine}</p>
          </div>
          <button
            type="button"
            className="button button-link"
            aria-expanded={custom}
            aria-controls={`${id}-custom`}
            onClick={() => setCustom(!custom)}
          >
            {custom ? t("plan.closeCustom") : t("plan.change")}
          </button>
        </div>
        <div id={`${id}-custom`} className="account-custom" hidden={!custom}>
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
          <p className="muted">{t("plan.customHelp")}</p>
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
          {account.planNote ? (
            <p className="muted">{t("plan.lastNote", { note: account.planNote })}</p>
          ) : null}
        </div>
        {changed || custom ? (
          <div className="account-save">
            <label>
              {t("note")}
              <input maxLength={200} {...text("note")} />
              {fieldError("note", t("noteRule"))}
            </label>
            <div className="actions">
              <button type="submit" className="button" disabled={busy}>
                {busy ? t("saving") : t("plan.save")}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setForm(planForm(account));
                  setErrors({});
                  setMessage(null);
                  setCustom(false);
                }}
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : null}
        <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
          {message}
        </p>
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

/**
 * «Regalar respuestas» (spec 027 FR-032; spec 039 drawing 08): replies given to make up for a
 * problem. «+100» opens the form with 100 chosen (+50 or another amount also), with a note; the
 * open top-ups below can be lowered.
 */
function GiftReplies({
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
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<"50" | "100" | "other">("100");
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
      setOpen(false);
      onSaved(saved, t("topUps.added", { replies: number.format(replies) }));
      focusSoon(`${id}-open`);
    } catch (caught) {
      setMessage(errorText(problemOf(caught)?.code));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-gift" aria-labelledby={`${id}-title`}>
      <div className="account-line">
        <div>
          <h3
            id={`${id}-title`}
            className="account-line-title"
            tabIndex={-1}
            data-focus={`${id}-title`}
          >
            {t("topUps.title")}
          </h3>
          <p className="muted">{t("topUps.help")}</p>
        </div>
        <button
          type="button"
          className="button button-secondary button-small"
          aria-expanded={open}
          aria-controls={`${id}-form`}
          data-focus={`${id}-open`}
          onClick={() => {
            setOpen(!open);
            setChoice("100");
            setMessage(null);
          }}
        >
          {t("topUps.quick")}
          <span className="visually-hidden"> {t("topUps.quickFor", { name: account.name })}</span>
        </button>
      </div>
      <form
        id={`${id}-form`}
        className="offer-form"
        hidden={!open}
        onSubmit={(event) => void submit(event)}
        noValidate
      >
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
          <button type="button" className="button button-secondary" onClick={() => setOpen(false)}>
            {t("cancel")}
          </button>
        </div>
      </form>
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

/** Spec 046 FR-A02: «Equipo», the members by role and the pending invitations, by email. */
function TeamList({ account }: { account: AccountDetail }) {
  const t = useTranslations("admin.accounts.team");
  const id = useId();
  return (
    <section className="account-team" aria-labelledby={`${id}-team`}>
      <div className="account-section-head">
        <h3 id={`${id}-team`}>{t("title")}</h3>
      </div>
      {account.team.length === 0 ? <p className="muted">{t("empty")}</p> : null}
      <ul className="account-team-list">
        {account.team.map((member) => (
          <li key={`${member.pending ? "i" : "m"}-${member.email}`} className="account-line">
            <span className="account-team-avatar" aria-hidden="true">
              {member.email.charAt(0).toLocaleUpperCase()}
            </span>
            <span className="account-team-text">
              <span className="account-line-title account-team-email">{member.email}</span>
              <span className="muted">
                {member.pending ? t("pending") : t(`roles.${member.role}`)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One account beside the table (spec 027 US6; spec 034a US2; spec 039 drawing 08): what it pays a
 * month and its replies of the month, each house's plan, its own cap and prices, its card and
 * charges (spec 034b US5) behind «Ver cobros», and «Regalar respuestas».
 */
export function AccountPanel({
  workspaceId,
  initialHouse,
  locale,
  onChanged,
  onClose,
}: {
  workspaceId: string;
  /** Spec 047 FR-A02: the house whose sheet opens first (the Admin guide view's back link). */
  initialHouse?: string;
  locale: string;
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("admin.accounts");
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Spec 046 FR-B05: the house whose sheet replaces the account's view, if any. */
  const [houseId, setHouseId] = useState<string | null>(initialHouse ?? null);
  /** Spec 046 FR-C30: the support entry, for a house or for «Agregar casa» (null). */
  const [entering, setEntering] = useState<{ propertyId: string | null } | null>(null);
  const checkAccess = useAdminAccessCheck();
  const number = new Intl.NumberFormat(locale);

  useEffect(() => {
    let live = true;
    setAccount(null);
    setFailed(false);
    setEntering(null);
    apiFetch<AccountDetail>(`/api/v1/admin/accounts/${workspaceId}`)
      .then((detail) => {
        if (!live) return;
        setAccount(detail);
        // With a house's sheet open, the sheet's name takes the focus instead.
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

  const entry =
    account && entering ? (
      <SupportEntryDialog
        workspaceId={account.workspaceId}
        accountName={account.name}
        propertyId={entering.propertyId}
        locale={locale}
        onCancel={() => setEntering(null)}
      />
    ) : null;

  if (account && houseId) {
    return (
      <section className="account-panel card" aria-label={account.name}>
        <AccountHouseSheetView
          workspaceId={account.workspaceId}
          propertyId={houseId}
          accountName={account.name}
          locale={locale}
          onBack={() => {
            setHouseId(null);
            focusSoon(`${id}-title`);
          }}
          onClose={onClose}
          actions={
            <button
              type="button"
              className="button button-primary house-sheet-guide"
              onClick={() => setEntering({ propertyId: houseId })}
            >
              {t("support.editHouse")}
            </button>
          }
        />
        {entry}
      </section>
    );
  }

  return (
    <section className="account-panel card" aria-labelledby={`${id}-title`}>
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!account && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {account ? (
        <>
          <div className="account-panel-head">
            <div>
              <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
                {account.name}
              </h2>
              <p className="muted truncate-name" title={account.ownerEmail ?? undefined}>
                {account.ownerEmail ?? t("noOwner")}
              </p>
            </div>
            <button type="button" className="button button-quiet account-close" onClick={onClose}>
              <Icon data={close} size={20} />
              <span className="visually-hidden">{t("closeAccount", { name: account.name })}</span>
            </button>
          </div>
          {account.status !== "ok" ? (
            <p>
              <span className={accountStatusClass(account.status)}>
                {t(`statuses.${account.status}`)}
              </span>
            </p>
          ) : null}
          <ul className="account-figures">
            <li>
              <span className="account-figure">{formatUsd(locale, account.totalCents)}</span>
              <span className="muted">{t("perMonth")}</span>
            </li>
            <li>
              <span className="account-figure">
                {t("repliesValue", {
                  used: number.format(account.replies.used),
                  limit: number.format(account.replies.limit),
                })}
              </span>
              <span className="muted">
                {t("repliesOf", { month: formatMonthName(locale, costaRicaToday().slice(0, 7)) })}
              </span>
            </li>
          </ul>
          <p role="status" className={notice ? "alert alert-success" : "visually-hidden"}>
            {notice}
          </p>
          <PlanCard
            key={`${account.workspaceId}-${account.changedAt ?? "never"}`}
            account={account}
            locale={locale}
            onSaved={saved}
            onConflict={() => void reloadChanged()}
            onOpenHouse={setHouseId}
            onAddHouse={() => setEntering({ propertyId: null })}
          />
          <TeamList account={account} />
          <AccountBilling account={account} locale={locale} onSaved={saved} />
          <GiftReplies account={account} locale={locale} onSaved={saved} />
        </>
      ) : null}
      {entry}
    </section>
  );
}
