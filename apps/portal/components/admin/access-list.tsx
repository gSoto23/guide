"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BusinessAccess, BusinessAccessAdded, BusinessDetail } from "@guidesk/contracts";
import { BUSINESS_ACCESS_ROLES, type BusinessAccessRole } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { focusSoon } from "@/lib/admin/focus";
import { formatDay } from "@/lib/plan";
import { problemOf } from "@/lib/properties-api";
import { Avatar } from "../avatar";
import { RowMenu } from "../row-menu";
import { useAdminWrite } from "./admin-actions";

/**
 * «Quién entra al panel» (spec 027 US4, FR-026, FR-027; spec 039 drawing 03): one access per
 * email per business, as Dueño or Caja. Pending until the first panel visit, then active with the
 * last visit (spec 029); blocked while the business is out of the network. Adding one emails the
 * address the way in, and «Reenviar correo» sends it again while it is pending (spec 045 US4). The
 * role and «Quitar» are in each row's «…»; «Quitar» asks first.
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const base = `/api/v1/admin/businesses/${detail.id}/accesses`;

  function failed(caught: unknown) {
    const code = problemOf(caught)?.code ?? "";
    if (code === "access_not_pending") setMessage(t("notPending"));
    else setMessage(errorsT.has(code) ? errorsT(code) : errorsT("internal_error"));
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email.trim())) {
      setEmailError(t("invalidEmail"));
      return;
    }
    setBusy(true);
    setEmailError(null);
    setMessage(null);
    try {
      const done = await write(() =>
        apiFetch<BusinessAccessAdded>(base, {
          method: "POST",
          body: { email: email.trim(), role },
        }),
      );
      if (!done) return;
      setAdding(false);
      setEmail("");
      // FR-D04: say an email went out only when one did (a limit stops only the email).
      onChanged(done.emailSent ? t("addedEmailed", { email: done.email }) : t("added"));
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

  async function resend(access: BusinessAccess) {
    setBusy(true);
    setMessage(null);
    try {
      const done = await write(async () => {
        await apiFetch(`${base}/${access.id}/resend`, { method: "POST" });
        return true;
      });
      if (!done) return;
      onChanged(t("resent", { email: access.email }));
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
      onChanged(t("removed", { email: access.email }));
      focusSoon(`${id}-add`);
    } catch (caught) {
      failed(caught);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card screen-card" aria-labelledby={`${id}-title`}>
      <div className="screen-card-head">
        <h2 id={`${id}-title`}>{t("title")}</h2>
        {adding ? null : (
          <button
            type="button"
            className="button button-link"
            data-focus={`${id}-add`}
            onClick={() => {
              setAdding(true);
              focusSoon(`${id}-email`);
            }}
          >
            {t("add")}
          </button>
        )}
      </div>
      {detail.accesses.length === 0 ? <p className="muted">{t("none")}</p> : null}
      <ul className="home-rows access-list">
        {detail.accesses.map((access) => (
          <li key={access.id} className="home-task access-row">
            <Avatar name={null} email={access.email} size={40} />
            <span className="home-task-text">
              {/* FR-110: one line, the whole address on hover and to screen readers; the state
                  goes under it, so the address keeps the row's width. */}
              <span className="access-email truncate-name" title={access.email}>
                {access.email}
              </span>
              <AccessState access={access} />
              <span className="home-task-detail">
                {t("roleLine", {
                  role: t(`roles.${access.role}`),
                  help: t(`roleHelp.${access.role}`),
                })}
                {access.lastSeenAt && !access.blocked
                  ? ` · ${t("lastSeen", { date: formatDay(locale, access.lastSeenAt) })}`
                  : null}
              </span>
            </span>
            <RowMenu
              label={t("moreActions", { email: access.email })}
              items={[
                // FR-D06: first, while the access waits for its first visit and isn't blocked.
                ...(access.status === "pending" && !access.blocked
                  ? [{ label: t("resend"), disabled: busy, onSelect: () => resend(access) }]
                  : []),
                ...BUSINESS_ACCESS_ROLES.filter((value) => value !== access.role).map((value) => ({
                  label: t("makeRole", { role: t(`roles.${value}`) }),
                  disabled: busy,
                  onSelect: () => changeRole(access, value),
                })),
                {
                  label: t("remove"),
                  danger: true,
                  disabled: busy,
                  confirm: {
                    title: t("removeTitle", { email: access.email }),
                    body: t("removeBody"),
                    action: t("removeConfirm"),
                  },
                  onSelect: () => remove(access),
                },
              ]}
            />
          </li>
        ))}
      </ul>
      <p className="muted access-help">{t("help")}</p>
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
      ) : null}
    </section>
  );
}

/** An access's state: «Pendiente» until the first visit, then «Activo», or «Bloqueado». */
function AccessState({ access }: { access: BusinessAccess }) {
  const t = useTranslations("admin.accesses");
  return (
    <span
      className={
        access.blocked
          ? "badge badge-neutral"
          : access.status === "active"
            ? "badge badge-success"
            : "badge badge-waiting"
      }
    >
      {access.blocked ? t("blocked") : access.status === "active" ? t("active") : t("pending")}
    </span>
  );
}
