"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { AccountDetail, WorkspaceDeletionResponse } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { problemOf } from "@/lib/properties-api";
import { Modal } from "../modal";
import { useAdminWrite } from "./admin-actions";

/**
 * «Eliminar demo» (spec 037 FR-010), on demo accounts only: staff delete a partner's demo workspace
 * after a dialog that names it, its owner and its houses. The owner can restore it for 30 days.
 */
export function AccountDemo({
  account,
  locale,
  onDeleted,
}: {
  account: AccountDetail;
  locale: string;
  onDeleted: (message: string) => void;
}) {
  const t = useTranslations("admin.accounts.demo");
  const accounts = useTranslations("admin.accounts");
  const errors = useTranslations("errors");
  const write = useAdminWrite();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await write(() =>
        apiFetch<WorkspaceDeletionResponse>(`/api/v1/admin/accounts/${account.workspaceId}/demo`, {
          method: "DELETE",
        }),
      );
      if (!result) return;
      const date = new Date(result.purgeAfter).toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "America/Costa_Rica",
      });
      onDeleted(t("deleted", { name: account.name, date }));
    } catch (caught) {
      const code = problemOf(caught)?.code ?? "internal_error";
      if (t.has(`errors.${code}`)) setMessage(t(`errors.${code}`));
      else setMessage(errors.has(code) ? errors(code) : errors("internal_error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t("title")}</h3>
      <p>{t("help")}</p>
      <button
        type="button"
        className="button button-danger"
        onClick={() => {
          setMessage(null);
          setOpen(true);
        }}
      >
        {t("open")}
      </button>
      {open ? (
        <Modal titleId={`${id}-dialog`} onClose={() => setOpen(false)} className="danger-zone">
          <h2 id={`${id}-dialog`} tabIndex={-1}>
            {t("confirmTitle", { name: account.name })}
          </h2>
          <p>{t("owner", { email: account.ownerEmail ?? accounts("noOwner") })}</p>
          {account.houses.length > 0 ? (
            <>
              <p>{t("houses")}</p>
              <ul>
                {account.houses.map((house) => (
                  <li key={house.id}>
                    {house.status === "active"
                      ? house.name
                      : t("removedHouse", { name: house.name })}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{t("noHouses")}</p>
          )}
          <p>{t("restore")}</p>
          {message ? (
            <p className="alert alert-error" role="alert">
              {message}
            </p>
          ) : null}
          <div className="actions">
            <button
              type="button"
              className="button button-danger"
              disabled={busy}
              onClick={() => void remove()}
            >
              {busy ? t("deleting") : t("confirm")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setOpen(false)}
            >
              {accounts("cancel")}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
