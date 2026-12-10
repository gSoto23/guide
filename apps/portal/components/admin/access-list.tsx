"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BusinessAccess, BusinessDetail } from "@guidesk/contracts";
import { BUSINESS_ACCESS_ROLES, type BusinessAccessRole } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { focusSoon } from "@/lib/admin/focus";
import { formatDay } from "@/lib/plan";
import { problemOf } from "@/lib/properties-api";
import { useAdminWrite } from "./admin-actions";

/** Confirms removing an access (spec 027 US4 scenario 4). */
function RemoveDialog({
  access,
  busy,
  onConfirm,
  onCancel,
}: {
  access: BusinessAccess;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.accesses");
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="card status-dialog" role="dialog" aria-labelledby={`${id}-title`}>
      <h4 id={`${id}-title`} ref={heading} tabIndex={-1}>
        {t("removeTitle", { email: access.email })}
      </h4>
      <p>{t("removeBody")}</p>
      <div className="actions">
        <button type="button" className="button button-danger" disabled={busy} onClick={onConfirm}>
          {t("removeConfirm")}
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={onCancel}
        >
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

/**
 * «Accesos al panel» (spec 027 US4, FR-026, FR-027): one access per email per business, as Dueño
 * or Caja. Pending until the first panel visit, then active with the last visit (spec 029); blocked
 * while the business is out of the network.
 */
export function AccessList({
  detail,
  onChanged,
}: {
  detail: BusinessDetail;
  onChanged: (message: string) => void;
}) {
  const t = useTranslations("admin.accesses");
  const locale = useLocale();
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<BusinessAccessRole>("owner");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<BusinessAccess | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const base = `/api/v1/admin/businesses/${detail.id}/accesses`;

  function failed(caught: unknown) {
    const code = problemOf(caught)?.code ?? "";
    setMessage(errorsT.has(code) ? errorsT(code) : errorsT("internal_error"));
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEmailError(t("invalidEmail"));
      return;
    }
    setBusy(true);
    setEmailError(null);
    setMessage(null);
    try {
      const done = await write(() =>
        apiFetch<BusinessAccess>(base, { method: "POST", body: { email: email.trim(), role } }),
      );
      if (!done) return;
      setAdding(false);
      setEmail("");
      onChanged(t("added"));
      focusSoon(`${id}-add`);
    } catch (caught) {
      const problem = problemOf(caught);
      if (problem?.code === "access_exists") setEmailError(t("exists"));
      else if (problem?.code === "validation_failed") setEmailError(t("invalidEmail"));
      else failed(caught);
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(access: BusinessAccess, next: BusinessAccessRole) {
    setBusy(true);
    setMessage(null);
    try {
      const done = await write(() =>
        apiFetch<BusinessAccess>(`${base}/${access.id}`, {
          method: "PATCH",
          body: { role: next },
        }),
      );
      if (!done) return;
      onChanged(t("roleChanged", { email: access.email }));
    } catch (caught) {
      failed(caught);
    } finally {
      setBusy(false);
    }
  }

  async function remove(access: BusinessAccess) {
    setBusy(true);
    setMessage(null);
    try {
      const done = await write(async () => {
        await apiFetch(`${base}/${access.id}`, { method: "DELETE" });
        return true;
      });
      if (!done) return;
      setRemoving(null);
      onChanged(t("removed", { email: access.email }));
      focusSoon(`${id}-add`);
    } catch (caught) {
      failed(caught);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t("title")}</h3>
      <p className="muted">{t("pendingHelp")}</p>
      {detail.accesses.length === 0 ? <p className="muted">{t("none")}</p> : null}
      <ul className="access-list">
        {detail.accesses.map((access) => (
          <li key={access.id} className="access-row">
            <span className="access-email">{access.email}</span>
            <label>
              <span className="visually-hidden">{t("roleOf", { email: access.email })}</span>
              <select
                value={access.role}
                disabled={busy}
                onChange={(event) =>
                  void changeRole(access, event.target.value as BusinessAccessRole)
                }
              >
                {BUSINESS_ACCESS_ROLES.map((value) => (
                  <option key={value} value={value}>
                    {t(`roles.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <span
              className={
                access.blocked
                  ? "badge"
                  : access.status === "active"
                    ? "badge badge-success"
                    : "badge badge-warning-status"
              }
            >
              {access.blocked
                ? t("blocked")
                : access.status === "active"
                  ? access.lastSeenAt
                    ? t("lastSeen", { date: formatDay(locale, access.lastSeenAt) })
                    : t("active")
                  : t("pending")}
            </span>
            <button
              type="button"
              className="button button-quiet"
              disabled={busy}
              data-focus={`${id}-remove-${access.id}`}
              onClick={() => setRemoving(access)}
            >
              {t("remove")}
              <span className="visually-hidden"> {access.email}</span>
            </button>
          </li>
        ))}
      </ul>
      {removing ? (
        <RemoveDialog
          access={removing}
          busy={busy}
          onConfirm={() => void remove(removing)}
          onCancel={() => {
            setRemoving(null);
            focusSoon(`${id}-remove-${removing.id}`);
          }}
        />
      ) : null}
      <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
        {message}
      </p>
      {adding ? (
        <form className="access-form" onSubmit={(event) => void add(event)} noValidate>
          <label>
            {t("email")}
            <input
              type="email"
              autoComplete="off"
              data-focus={`${id}-email`}
              maxLength={254}
              value={email}
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? `${id}-email-error` : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            {emailError ? (
              <span className="field-error" id={`${id}-email-error`}>
                {emailError}
              </span>
            ) : null}
          </label>
          <fieldset>
            <legend>{t("role")}</legend>
            {BUSINESS_ACCESS_ROLES.map((value) => (
              <label key={value} className="checkbox">
                <input
                  type="radio"
                  name={`${id}-role`}
                  checked={role === value}
                  onChange={() => setRole(value)}
                />
                {t(`roles.${value}`)}
                <span className="muted"> · {t(`roleHelp.${value}`)}</span>
              </label>
            ))}
          </fieldset>
          <div className="actions">
            <button type="submit" className="button" disabled={busy}>
              {t("addConfirm")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => {
                setAdding(false);
                setEmailError(null);
                focusSoon(`${id}-add`);
              }}
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="button button-secondary"
          data-focus={`${id}-add`}
          onClick={() => {
            setAdding(true);
            focusSoon(`${id}-email`);
          }}
        >
          {t("add")}
        </button>
      )}
    </section>
  );
}
