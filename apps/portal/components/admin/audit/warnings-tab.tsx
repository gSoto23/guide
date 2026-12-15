"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AuditCounts, AuditWarningRow, AuditWarningsPage } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { auditHref } from "@/lib/admin/audit";
import { Modal } from "../../modal";
import { useAdminWrite } from "../admin-actions";
import { DemoBadge } from "../demo";
import { AuditWarningCard } from "./audit-warning-card";
import { TextDialog, useAuditProblemText } from "./audit-dialogs";
import { useAuditPage } from "./use-audit-page";

type Dialog = { kind: "review" | "lift"; warning: AuditWarningRow } | null;

/**
 * «Avisos» (spec 033 US2; FR-014 to FR-016, FR-020): open warnings newest first or the reviewed
 * ones, and «Comercios que no registran» this month. Warnings only warn: nobody suspends a code.
 */
export function WarningsTab({
  locale,
  includeDemo,
  onCounts,
}: {
  locale: string;
  includeDemo: boolean;
  onCounts: (counts: AuditCounts) => void;
}) {
  const t = useTranslations("admin.audit");
  const write = useAdminWrite();
  const problemText = useAuditProblemText();
  const [status, setStatus] = useState<"open" | "reviewed">("open");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, items, failed, reload, more } = useAuditPage<AuditWarningRow, AuditWarningsPage>(
    `/api/v1/admin/warnings?status=${status}`,
    includeDemo,
    onCounts,
  );

  async function review(warning: AuditWarningRow, note: string) {
    const done = await write(() =>
      apiFetch<AuditWarningRow>(`/api/v1/admin/warnings/${warning.id}/review`, {
        method: "POST",
        body: { note },
      }),
    );
    if (!done) return;
    setDialog(null);
    await reload();
  }

  async function lift(warning: AuditWarningRow) {
    const businessId = warning.businesses[0]?.id;
    if (!businessId) return;
    try {
      const done = await write(() =>
        apiFetch(`/api/v1/admin/businesses/${businessId}/pause/lift`, { method: "POST" }),
      );
      if (!done) return;
      setDialog(null);
      setNotice(t("warnings.lifted"));
      await reload();
    } catch (caught) {
      setDialog(null);
      setNotice(problemText(caught));
      await reload();
    }
  }

  return (
    <section aria-labelledby="audit-warnings">
      <h2 id="audit-warnings">{t("warnings.title")}</h2>
      <p className="muted">{t("warnings.help")}</p>
      <div className="segmented" role="group" aria-label={t("filters.label")}>
        {(["open", "reviewed"] as const).map((value) => (
          <button
            key={value}
            type="button"
            className="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
          >
            {t(`filters.${value}`)}
          </button>
        ))}
      </div>
      {notice ? (
        <p className="alert alert-info" role="status">
          {notice}
        </p>
      ) : null}
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!data && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {data && items.length === 0 ? (
        <p className="muted">
          {status === "open" ? t("warnings.empty") : t("warnings.emptyReviewed")}
        </p>
      ) : null}
      <ul className="audit-list">
        {items.map((warning) => (
          <li key={warning.id}>
            <AuditWarningCard
              locale={locale}
              warning={warning}
              onReview={() => setDialog({ kind: "review", warning })}
              onLift={() => setDialog({ kind: "lift", warning })}
            />
          </li>
        ))}
      </ul>
      {more ? (
        <button type="button" className="button button-secondary" onClick={() => void more()}>
          {t("loadMore")}
        </button>
      ) : null}
      {status === "open" && data ? (
        <section className="card" aria-labelledby="not-registering-title" id="not-registering">
          <h3 id="not-registering-title">{t("notRegistering.title")}</h3>
          <p className="muted">{t("notRegistering.help")}</p>
          {data.notRegistering.length === 0 ? (
            <p className="muted">{t("notRegistering.empty")}</p>
          ) : (
            <ul className="home-list">
              {data.notRegistering.map((row) => (
                <li key={row.business.id}>
                  <Link href={auditHref(locale, "all", { businessId: row.business.id })}>
                    {t("notRegistering.row", {
                      name: row.business.name,
                      validations: row.validations,
                      bookings: row.bookings,
                    })}
                  </Link>
                  {row.business.demo ? <DemoBadge /> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {dialog?.kind === "review" ? (
        <TextDialog
          title={t("note.title")}
          label={t("note.label")}
          help={t("note.help")}
          confirm={t("note.confirm")}
          cancel={t("note.cancel")}
          onSubmit={(note) => review(dialog.warning, note)}
          onCancel={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "lift" ? (
        <LiftDialog
          name={dialog.warning.businesses[0]?.name ?? ""}
          onConfirm={() => lift(dialog.warning)}
          onCancel={() => setDialog(null)}
        />
      ) : null}
    </section>
  );
}

/** «Levantar pausa» (FR-016): confirmed here; the API asks for the passkey within 10 minutes. */
function LiftDialog({
  name,
  onConfirm,
  onCancel,
}: {
  name: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations("admin.audit");
  const [busy, setBusy] = useState(false);
  return (
    <Modal titleId="lift-pause-title" onClose={onCancel} busy={busy}>
      <h2 id="lift-pause-title" tabIndex={-1}>
        {t("warnings.liftTitle", { name })}
      </h2>
      <p>{t("warnings.liftBody")}</p>
      <div className="actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onConfirm().finally(() => setBusy(false));
          }}
        >
          {t("warnings.lift")}
        </button>
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t("note.cancel")}
        </button>
      </div>
    </Modal>
  );
}
