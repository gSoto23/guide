"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { copy, Icon } from "@guidesk/ui";
import type { ShareStay, StayLinkCopy } from "@guidesk/contracts";
import { formatStay } from "@/lib/dates";
import { problemOf } from "@/lib/properties-api";
import { useStepUp } from "@/lib/use-step-up";
import { useWorkspace } from "@/lib/use-workspace";
import { formatMoment } from "@/lib/plan";
import { useConfirm } from "@/components/confirm-dialog";
import { RowMenu, type RowMenuItem } from "@/components/row-menu";
import { SettingRow, Switch } from "@/components/settings/setting-rows";
import { StayMessage } from "./stay-message";

/**
 * A link's state in one word, and since when and where a guest has it open (spec 038 FR-024). An
 * Airbnb booking no guest opened yet is ready: the automated message opens it (spec 040 FR-H11).
 */
function StayState({ locale, stay }: { locale: string; stay: ShareStay }) {
  const t = useTranslations("share.stays");
  const link = stay.link;
  const opened = link.devices > 0;
  if (stay.opensWithReservation && !opened && link.status !== "revoked") {
    return (
      <>
        <span className="badge badge-success">{t("status.ready")}</span>
        <span className="muted stay-row-detail">{t("withReservation")}</span>
      </>
    );
  }
  const state =
    link.status === "revoked" || link.status === "ended" || link.status === "device_limit"
      ? link.status
      : opened
        ? "opened"
        : "unopened";
  const look = { opened: "success", device_limit: "waiting", revoked: "danger" } as const;
  const detail = opened
    ? [
        link.firstOpenedAt
          ? t("firstOpened", {
              date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(
                new Date(link.firstOpenedAt),
              ),
            })
          : null,
        t("devices", { count: link.devices }),
        t("valuesShown", { count: link.valuesShown }),
      ]
        .filter(Boolean)
        .join(" · ")
    : link.status === "not_created"
      ? t("notCopied")
      : null;
  return (
    <>
      <span
        className={`badge badge-${state in look ? look[state as keyof typeof look] : "neutral"}`}
      >
        {t(`status.${state}`)}
      </span>
      {detail && <span className="muted stay-row-detail">{detail}</span>}
    </>
  );
}

/**
 * «Reservas» (feature 004 US2, FR-041, FR-042; spec 038 FR-024, FR-025; spec 040 FR-H11): one row
 * per upcoming stay to copy its link (after a recent sign-in, because it shows codes), write its
 * message, or replace or revoke the link; and whether guests give a confirmation code. An Airbnb
 * booking that opens with the automated message keeps those actions in its menu. Owners and admins
 * only.
 */
export function StaysCard({
  locale,
  propertyId,
  stays,
  requireConfirmationCode,
  onConfirmationChange,
  onChange,
}: {
  locale: string;
  propertyId: string;
  stays: ShareStay[];
  requireConfirmationCode: boolean;
  onConfirmationChange: (required: boolean) => Promise<void>;
  onChange: () => Promise<void>;
}) {
  const t = useTranslations("share");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();
  const [copied, setCopied] = useState<Record<string, StayLinkCopy>>({});
  const [writing, setWriting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/properties/${propertyId}/share/stays`;

  const instant = (iso: string) => formatMoment(locale, iso);

  async function act(stay: ShareStay, action: "copy" | "regenerate" | "revoke") {
    if (!workspace) return;
    if (action !== "copy") {
      const confirmed = await ask({
        title: t(action === "revoke" ? "stays.revokeConfirm" : "stays.regenerateConfirm"),
        action: t(action === "revoke" ? "stays.revoke" : "stays.regenerate"),
        danger: true,
      });
      if (!confirmed) return;
    }
    setError(null);
    try {
      if (action === "revoke") {
        await workspace.api.post(`${base}/${stay.stayId}/link/revoke`);
      } else {
        const path = `${base}/${stay.stayId}/link${action === "regenerate" ? "/regenerate" : ""}`;
        const result = await run(() => workspace.api.post<StayLinkCopy>(path));
        if (!result) return;
        await navigator.clipboard?.writeText(result.url).catch(() => undefined);
        setCopied((current) => ({ ...current, [stay.stayId]: result }));
      }
      await onChange();
    } catch (cause) {
      const code = problemOf(cause)?.code;
      setError(
        errors(
          code === "stay_not_eligible" || code === "guide_not_published" ? code : "internal_error",
        ),
      );
    }
  }

  function closeMessage(stayId: string) {
    setWriting(null);
    document.getElementById(`stay-message-${stayId}-open`)?.focus();
  }

  return (
    <div className="card share-stays">
      <h2>{t("stays.title")}</h2>
      <p className="muted">{t("stays.body")}</p>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {stays.length === 0 && <p>{t("stays.empty")}</p>}
      <ul className="list-plain">
        {stays.map((stay) => {
          const link = copied[stay.stayId];
          const usable = stay.link.status !== "ended";
          const dates = formatStay(stay.checkInDate, stay.checkoutDate, locale);
          const message = `stay-message-${stay.stayId}`;
          // Spec 035 R1/R2: the rarer actions in the row's menu; spec 040 FR-H11: all of them for a
          // booking the automated message opens.
          const inMenu = usable && stay.opensWithReservation;
          const more: RowMenuItem[] = [
            ...(inMenu
              ? [
                  { label: t("stays.copy"), onSelect: () => act(stay, "copy") },
                  {
                    label: t("message.open"),
                    onSelect: () => setWriting(writing === stay.stayId ? null : stay.stayId),
                  },
                ]
              : []),
            ...(usable && stay.link.status !== "not_created"
              ? [{ label: t("stays.regenerate"), onSelect: () => act(stay, "regenerate") }]
              : []),
            // Spec 039: the public example's link is only changed, never turned off.
            ...((stay.link.status === "active" || stay.link.status === "device_limit") &&
            !stay.publicExample
              ? [{ label: t("stays.revoke"), danger: true, onSelect: () => act(stay, "revoke") }]
              : []),
          ];
          return (
            <li key={stay.stayId} className="stay-row">
              <p className="stay-row-who">
                <strong>{dates}</strong>
                <span className="muted">
                  {[
                    stay.guestName,
                    stay.channel,
                    stay.mayBeBlock ? t("stays.mayBeBlock") : null,
                    stay.publicExample ? t("stays.publicExample") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </p>
              <p className="stay-row-state">
                <StayState locale={locale} stay={stay} />
              </p>
              <div className="stay-row-actions">
                {usable && !inMenu && (
                  <>
                    <button
                      type="button"
                      className="button button-tint"
                      aria-label={t(link ? "stays.copiedFor" : "stays.copyFor", { dates })}
                      onClick={() => void act(stay, "copy")}
                    >
                      <Icon data={copy} />
                      {link ? t("stays.copied") : t("stays.copy")}
                    </button>
                    <button
                      type="button"
                      id={`${message}-open`}
                      className="button button-secondary"
                      aria-label={t("message.openFor", { dates })}
                      aria-expanded={writing === stay.stayId}
                      aria-controls={writing === stay.stayId ? message : undefined}
                      onClick={() => setWriting(writing === stay.stayId ? null : stay.stayId)}
                    >
                      {t("message.open")}
                    </button>
                  </>
                )}
                {more.length > 0 && <RowMenu label={t("stays.more", { dates })} items={more} />}
              </div>
              {stay.link.lockedUntil && (
                <p className="alert alert-info stay-row-wide">
                  {t("stays.locked", { time: instant(stay.link.lockedUntil) })}
                </p>
              )}
              {link && (
                <p className="share-url stay-row-wide" role="status">
                  <span className="visually-hidden">{t("stays.copied")}</span>
                  <code>{link.url}</code>
                  {link.confirmationCode && (
                    <span>{t("stays.code", { code: link.confirmationCode })}</span>
                  )}
                </p>
              )}
              {writing === stay.stayId && (
                <StayMessage
                  id={message}
                  locale={locale}
                  propertyId={propertyId}
                  stayId={stay.stayId}
                  onClose={() => closeMessage(stay.stayId)}
                />
              )}
            </li>
          );
        })}
        <SettingRow
          title={t("confirmation.toggle")}
          value={t("confirmation.body")}
          action={
            <Switch
              label={t("confirmation.toggle")}
              checked={requireConfirmationCode}
              onChange={(checked) => void onConfirmationChange(checked)}
            />
          }
        />
      </ul>
      {dialog}
    </div>
  );
}
