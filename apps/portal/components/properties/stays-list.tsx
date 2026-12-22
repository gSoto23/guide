"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Stay, StayList } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { useOnline } from "@/lib/use-online";
import { useWorkspace } from "@/lib/use-workspace";
import { RowMenu, type RowMenuItem } from "@/components/row-menu";
import { PlatformMark } from "@guidesk/ui";
import { StayForm } from "./stay-form";
import { LoadingSkeleton } from "../loading-skeleton";

const DISMISSED_KEY = "guidesk.overlap-dismissed.";

function isDismissed(stayId: string): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY + stayId) === "1";
  } catch {
    return false;
  }
}

function dismiss(stayId: string): void {
  try {
    window.localStorage.setItem(DISMISSED_KEY + stayId, "1");
  } catch {
    // Blocked storage: the warning comes back on the next visit, which is harmless.
  }
}

export interface StaysListProps {
  propertyId: string;
  checkInTime: string | null;
  checkoutTime: string | null;
  /** Changes when a feed was added, removed, or refreshed, so the list reloads. */
  version?: number;
  /** Called after a stay is added, edited, hidden or cancelled here. */
  onChanged?: () => void;
}

/**
 * The property's upcoming stays (FR-021 to FR-024, FR-052 to FR-054, T079), in its time zone. Each
 * row as drawn for spec 040 item 16: the platform's mark, «24–28 dic · Daniel», then the platform,
 * the guests and the stay's own times when they differ from the house's; "may be a block" with
 * Hide, overlap and "possibly out of date" notices, stays added by hand, and removing a guest's
 * name on request. Agents only read.
 */
export function StaysList(props: StaysListProps) {
  const t = useTranslations("properties.stays");
  const errors = useTranslations("errors");
  const locale = useLocale();
  const workspace = useWorkspace();
  const online = useOnline();
  const [stays, setStays] = useState<Stay[] | null>(null);
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [form, setForm] = useState<"new" | Stay | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  // A change can add or clear the overlap of other stays: the list is read again after each one.
  const [reload, setReload] = useState(0);
  const { propertyId, version } = props;
  const api = workspace?.api;

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    api
      .get<StayList>(`/properties/${propertyId}/stays`, controller.signal)
      .then((list) => {
        setStays(list.items);
        setDismissed(new Set(list.items.filter((s) => isDismissed(s.id)).map((s) => s.id)));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage({ kind: "error", text: errors("internal_error") });
        }
      });
    return () => controller.abort();
  }, [api, propertyId, version, reload, errors]);

  if (!workspace || !api) return null;
  const canManage = workspace.canManage;
  const defaultCheckIn = props.checkInTime ?? "15:00";
  const defaultCheckout = props.checkoutTime ?? "11:00";
  // Stay dates are calendar dates in the property's zone: formatted as UTC so they never shift.
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const at = (date: string) => new Date(`${date}T12:00:00Z`);
  // «24–28 dic», «29 nov – 2 dic»; across a new year without the years: «29 dic – 2 ene».
  const formatDates = (stay: Stay) =>
    stay.checkInDate.slice(0, 4) === stay.checkoutDate.slice(0, 4)
      ? day.formatRange(at(stay.checkInDate), at(stay.checkoutDate))
      : t("dates", {
          checkIn: day.format(at(stay.checkInDate)),
          checkout: day.format(at(stay.checkoutDate)),
        });

  function replace(saved: Stay) {
    setStays((current) => {
      const list = current ?? [];
      const others = list.filter((item) => item.id !== saved.id);
      const next = saved.status === "active" ? [...others, saved] : others;
      return next.sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
    });
    setReload((count) => count + 1);
    props.onChanged?.();
  }

  async function act(request: () => Promise<Stay>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      replace(await request());
      setMessage({ kind: "info", text: done });
    } catch (error) {
      const code = problemOf(error)?.code;
      setMessage({
        kind: "error",
        text: errors(
          code && ["conflict", "forbidden", "network", "not_found"].includes(code)
            ? code
            : "internal_error",
        ),
      });
    } finally {
      setBusy(false);
    }
  }

  function stayActions(stay: Stay): RowMenuItem[] {
    // Spec 039: the public example stay is not changed here; only its link changes, on Share.
    if (!api || stay.publicExample) return [];
    const off = busy || !online;
    const items: RowMenuItem[] = [];
    if (stay.mayBeBlock && stay.source !== "manual") {
      items.push({
        label: t("hide"),
        disabled: off,
        onSelect: () =>
          act(() => api.patch<Stay>(`/stays/${stay.id}`, { status: "hidden" }), t("hidden")),
      });
    }
    if (stay.source === "manual") {
      items.push({ label: t("edit"), disabled: !online, onSelect: () => setForm(stay) });
      items.push({
        label: t("cancelStay"),
        danger: true,
        disabled: off,
        confirm: { title: t("cancelConfirm"), action: t("cancelYes") },
        onSelect: () => act(() => api.post<Stay>(`/stays/${stay.id}/cancel`), t("cancelled")),
      });
    }
    if (stay.guestName) {
      items.push({
        label: t("removeName"),
        danger: true,
        disabled: off,
        confirm: { title: t("removeNameConfirm"), action: t("removeNameYes") },
        onSelect: () =>
          act(() => api.post<Stay>(`/stays/${stay.id}/remove-guest-name`), t("nameRemovedDone")),
      });
    }
    return items;
  }

  const channelLabel = (stay: Stay) => (stay.channel === "Direct" ? t("direct") : stay.channel);
  const ownTimes = (stay: Stay) => {
    const checkIn = stay.checkInTime ?? defaultCheckIn;
    const checkout = stay.checkoutTime ?? defaultCheckout;
    return checkIn === defaultCheckIn && checkout === defaultCheckout
      ? null
      : t("times", { checkIn, checkout });
  };

  return (
    <section className="card house-stays" aria-labelledby="stays-title">
      <h2 id="stays-title">{t("title")}</h2>
      <p className="muted">{t("intro")}</p>
      {message ? (
        <p
          className={`alert ${message.kind === "error" ? "alert-error" : "alert-info"}`}
          role={message.kind === "error" ? "alert" : "status"}
        >
          {message.text}
        </p>
      ) : null}
      {stays === null ? <LoadingSkeleton label={t("loading")} /> : null}
      {stays && stays.length === 0 ? <p className="muted">{t("empty")}</p> : null}
      {stays && stays.length > 0 ? (
        <ul className="stay-list">
          {stays.map((stay) => (
            <li key={stay.id} className="content-item">
              <PlatformMark channel={stay.channel} size={20} />
              <div className="stay-details">
                <h3>
                  {formatDates(stay)}
                  {stay.guestName ? ` · ${stay.guestName}` : ""}
                </h3>
                <p className="muted">
                  {[
                    channelLabel(stay),
                    stay.guestCount ? t("guests", { count: stay.guestCount }) : null,
                    ownTimes(stay),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {stay.guestNameRemoved ? <p className="muted">{t("nameRemoved")}</p> : null}
                {stay.mayBeBlock || stay.possiblyOutdated || stay.publicExample ? (
                  <p className="property-meta">
                    {stay.publicExample ? (
                      <span className="badge">{t("publicExample")}</span>
                    ) : null}
                    {stay.mayBeBlock ? (
                      <span className="badge badge-waiting">{t("mayBeBlock")}</span>
                    ) : null}
                    {stay.possiblyOutdated ? (
                      <span className="badge badge-waiting">{t("possiblyOutdated")}</span>
                    ) : null}
                  </p>
                ) : null}
                {stay.possiblyOutdated ? (
                  <p className="field-warning">{t("possiblyOutdatedNote")}</p>
                ) : null}
                {stay.overlaps && !dismissed.has(stay.id) ? (
                  <div className="alert alert-info" role="status">
                    {t("overlaps")}
                    <button
                      type="button"
                      className="button-link"
                      onClick={() => {
                        dismiss(stay.id);
                        setDismissed(new Set([...dismissed, stay.id]));
                      }}
                    >
                      {t("dismiss")}
                    </button>
                  </div>
                ) : null}
              </div>
              {canManage && stayActions(stay).length > 0 ? (
                // Spec 035 R2: the stay's actions in one «…» menu, destructive ones confirmed with
                // the app's dialog instead of an inline box.
                <RowMenu
                  label={t("more", { dates: formatDates(stay) })}
                  items={stayActions(stay)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canManage && form ? (
        <StayForm
          key={form === "new" ? "new" : form.id}
          propertyId={propertyId}
          stay={form === "new" ? undefined : form}
          defaultCheckInTime={defaultCheckIn}
          defaultCheckoutTime={defaultCheckout}
          onCancel={() => setForm(null)}
          onSaved={(saved) => {
            replace(saved);
            setForm(null);
            setMessage({ kind: "info", text: t(form === "new" ? "added" : "saved") });
          }}
        />
      ) : canManage ? (
        <button
          type="button"
          className="button button-secondary"
          disabled={!online}
          onClick={() => {
            setMessage(null);
            setForm("new");
          }}
        >
          {t("add")}
        </button>
      ) : null}
    </section>
  );
}
