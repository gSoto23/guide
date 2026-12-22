"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { camera, Icon } from "@guidesk/ui";
import type { ExtraInput, MemberExtra, MemberExtras, PropertyList } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { extraHref, SUGGESTIONS, weekdaySpan, type ExtraFrom } from "@/lib/extras";
import { formatMoney } from "@/lib/provider/format";
import { useWide } from "@/lib/use-wide";
import { useWorkspace } from "@/lib/use-workspace";
import { RowMenu } from "@/components/row-menu";
import { useConfirm } from "@/components/confirm-dialog";
import type { House } from "./house-filter";

export type ExtrasMessage = { kind: "success" | "error"; text: string };

export const nameOf = (extra: Pick<MemberExtra, "name" | "sourceLanguage">, locale: string) =>
  extra.name[locale === "en" ? "en" : "es"] ?? extra.name[extra.sourceLanguage] ?? "";

export const inputOf = (extra: MemberExtra): ExtraInput => ({
  sourceLanguage: extra.sourceLanguage,
  name: extra.name,
  description: extra.description,
  price: extra.price,
  currency: extra.currency,
  leadTimeHours: extra.leadTimeHours,
  weekdays: extra.weekdays,
  needsDate: extra.needsDate,
  needsTime: extra.needsTime,
  dateRange: extra.dateRange,
  maxPerStay: extra.maxPerStay,
  preApproved: extra.preApproved,
  turnover: extra.turnover,
  visible: extra.visible,
});

const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * The card's two lines (spec 039, drawing 18): what the guest picks, then the rules that set the
 * extra apart: notice, days unless every day, more than one per stay, before arrival, and whether it
 * approves itself. Early check-in and late checkout say they depend on the house being free.
 */
function useRuleLines(extra: MemberExtra): [string, string] {
  const t = useTranslations("extras");
  const picks = extra.turnover
    ? t(`card.${extra.turnover}`)
    : extra.needsTime
      ? t("card.dateTime")
      : extra.needsDate
        ? t("card.date")
        : t("card.none");
  const parts: string[] = [];
  if (extra.turnover) parts.push(t("rules.turnover"));
  else parts.push(t("rules.notice", { hours: extra.leadTimeHours }));
  if (extra.weekdays.length < 7) {
    const span = weekdaySpan(extra.weekdays);
    parts.push(
      span
        ? t("rules.span", {
            from: t(`weekdayLong.${span.from}`),
            to: t(`weekdayLong.${span.to}`),
          })
        : extra.weekdays.map((day) => t(`weekdayNames.${day}`)).join(", "),
    );
  }
  if (!extra.turnover && extra.maxPerStay > 1) {
    parts.push(t("rules.max", { count: extra.maxPerStay }));
  }
  if (!extra.turnover && extra.needsDate && extra.dateRange === "before_arrival") {
    parts.push(t("rules.beforeArrival"));
  }
  if (extra.preApproved) parts.push(t("rules.preApproved"));
  return [picks, capitalized(parts.join(" · "))];
}

/** One extra as a card from 1024 px and as a row on a phone, where the whole row opens the form. */
export function ExtraCard({
  locale,
  extra,
  canEdit,
  wide,
  editHref,
  busy,
  onToggle,
  menu,
  level = 3,
  children,
}: {
  locale: string;
  extra: MemberExtra;
  canEdit: boolean;
  wide: boolean;
  editHref: string;
  busy: boolean;
  onToggle: () => void;
  menu: ReactNode;
  /** The name's heading level: 3 under a house's name, 2 in the house's own tab. */
  level?: 2 | 3;
  children?: ReactNode;
}) {
  const t = useTranslations("extras");
  const Title = level === 2 ? "h2" : "h3";
  const name = nameOf(extra, locale);
  const [picks, rules] = useRuleLines(extra);
  const price = extra.price === 0 ? t("free") : formatMoney(locale, extra.price, extra.currency);
  const hidden = (chunks: ReactNode) => <span className="visually-hidden">{chunks}</span>;
  const photo = extra.media ? (
    <img
      className="extra-photo"
      src={(wide ? extra.media.url : extra.media.smallUrl) ?? extra.media.url}
      alt=""
      width={wide ? 640 : 124}
      height={wide ? 280 : 124}
      loading="lazy"
    />
  ) : canEdit && wide ? (
    <Link className="extra-photo extra-photo-empty" href={editHref}>
      <Icon data={camera} size={24} />
      <span>{t.rich("addPhoto", { name, h: hidden })}</span>
    </Link>
  ) : (
    <span className="extra-photo extra-photo-empty">
      <Icon data={camera} size={24} />
    </span>
  );
  return (
    <li className={`extra-card${extra.visible ? "" : " is-hidden"}`}>
      {photo}
      <div className="extra-body">
        <div className="extra-title">
          <Title>
            {canEdit && !wide ? (
              <Link className="extra-open" href={editHref}>
                {name}
              </Link>
            ) : (
              name
            )}
            {/* The switch keeps its name; a hidden extra also says so by its title (coordinator,
                2026-12-22). An «invitado» reads it on the badge below instead. */}
            {canEdit && !extra.visible ? (
              <>
                {" "}
                <span className="badge badge-neutral extra-hidden-tag">{t("hidden")}</span>
              </>
            ) : null}
          </Title>
          <strong className="extra-price">{price}</strong>
        </div>
        <p className="extra-rules">
          {picks}
          <br />
          {rules}
        </p>
      </div>
      <div className="extra-foot">
        {canEdit ? (
          // «Visible» names the switch whether it is on or off; the switch itself says which.
          <label className="extra-visible">
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={extra.visible}
              disabled={busy}
              onChange={onToggle}
            />
            <span className="extra-visible-word">
              {t.rich("visibleNamed", { name, h: hidden })}
            </span>
          </label>
        ) : (
          <span className={extra.visible ? "badge badge-success" : "badge badge-neutral"}>
            {t(extra.visible ? "visible" : "hidden")}
          </span>
        )}
        {canEdit ? (
          <div className="extra-actions">
            {wide ? (
              <Link className="button button-secondary button-small" href={editHref}>
                {t.rich("editNamed", { name, h: hidden })}
              </Link>
            ) : null}
            {menu}
          </div>
        ) : null}
      </div>
      {children}
    </li>
  );
}

/**
 * One house's extras (feature 008 US1; spec 039, drawing 18): its cards with «Visible» to show or
 * hide each one, «Editar» and the «…» menu with order, copy and delete; suggestions when it has
 * none. An «invitado» sees the cards without actions (FR-005).
 */
export function HouseExtras({
  locale,
  house,
  from,
  heading,
  onMessage,
}: {
  locale: string;
  house: House;
  from: ExtraFrom;
  /** In Extras › Lo que ofreces, the house's name and count over its cards. */
  heading: boolean;
  onMessage: (message: ExtrasMessage | null) => void;
}) {
  const t = useTranslations("extras");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const workspace = useWorkspace();
  const wide = useWide();
  const id = useId();
  const [data, setData] = useState<MemberExtras | null>(null);
  const [copying, setCopying] = useState<MemberExtra | null>(null);
  const [busy, setBusy] = useState(false);
  const propertyId = house.id;

  const load = useCallback(async () => {
    if (!workspace) return;
    setData(await workspace.api.get<MemberExtras>(`/properties/${propertyId}/extras`));
  }, [workspace, propertyId]);

  useEffect(() => {
    void load().catch(() => onMessage({ kind: "error", text: errors("internal_error") }));
  }, [load, errors, onMessage]);

  if (!workspace || !data) return null;
  const canEdit = data.canEdit;

  async function act(work: () => Promise<string | null>) {
    setBusy(true);
    onMessage(null);
    try {
      const done = await work();
      if (done) onMessage({ kind: "success", text: done });
    } catch (cause) {
      const code = problemOf(cause)?.code;
      if (code === "extra_changed") {
        await load();
        onMessage({ kind: "error", text: t("changed") });
      } else {
        onMessage({
          kind: "error",
          text: code && errors.has(code) ? errors(code) : errors("internal_error"),
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const toggle = (extra: MemberExtra) =>
    act(async () => {
      if (!workspace) return null;
      await workspace.api.put(`/properties/${propertyId}/extras/${extra.id}`, {
        version: extra.version,
        extra: { ...inputOf(extra), visible: !extra.visible },
      });
      await load();
      return t("saved");
    });

  const move = (index: number, step: -1 | 1) =>
    act(async () => {
      if (!workspace) return null;
      const ids = data.extras.map((extra) => extra.id);
      const [moved] = ids.splice(index, 1);
      ids.splice(index + step, 0, moved!);
      setData(
        await workspace.api.put<MemberExtras>(`/properties/${propertyId}/extras/order`, { ids }),
      );
      return null;
    });

  const remove = async (extra: MemberExtra) => {
    const confirmed = await ask({
      title: t("deleteConfirm", { name: nameOf(extra, locale) }),
      action: t("delete"),
      danger: true,
    });
    if (!confirmed) return;
    void act(async () => {
      if (!workspace) return null;
      await workspace.api.delete(`/properties/${propertyId}/extras/${extra.id}`);
      await load();
      return t("deleted");
    });
  };

  const card = (extra: MemberExtra, index: number) => {
    const name = nameOf(extra, locale);
    return (
      <ExtraCard
        key={extra.id}
        locale={locale}
        extra={extra}
        canEdit={canEdit}
        wide={wide}
        editHref={extraHref(locale, { propertyId, extraId: extra.id, from })}
        busy={busy}
        onToggle={() => void toggle(extra)}
        level={heading ? 3 : 2}
        menu={
          <RowMenu
            label={t("more", { name })}
            items={[
              {
                label: t("moveUp", { name }),
                disabled: busy || index === 0,
                onSelect: () => move(index, -1),
              },
              {
                label: t("moveDown", { name }),
                disabled: busy || index === data.extras.length - 1,
                onSelect: () => move(index, 1),
              },
              { label: t("copy"), disabled: busy, onSelect: () => setCopying(extra) },
              { label: t("delete"), danger: true, disabled: busy, onSelect: () => remove(extra) },
            ]}
          />
        }
      >
        {copying?.id === extra.id && (
          <CopyExtra
            extra={extra}
            name={name}
            level={heading ? 4 : 3}
            propertyId={propertyId}
            busy={busy}
            onDone={(count) => {
              setCopying(null);
              onMessage({ kind: "success", text: t("copied", { count }) });
            }}
            onCancel={() => setCopying(null)}
            onError={(text) => onMessage({ kind: "error", text })}
          />
        )}
      </ExtraCard>
    );
  };

  return (
    <section className="house-extras" aria-labelledby={heading ? `${id}-name` : undefined}>
      {heading ? (
        <h2 id={`${id}-name`} className="house-extras-name">
          {house.name} <span>{t("count", { count: data.extras.length })}</span>
        </h2>
      ) : null}
      {data.extras.length === 0 ? (
        <div className="extras-empty">
          <p>{t("empty")}</p>
          {canEdit ? (
            <>
              <p className="field-hint">{t("suggestionsHint")}</p>
              <ul className="list-plain extra-suggestions" aria-label={t("suggestionsTitle")}>
                {SUGGESTIONS.map((key) => (
                  <li key={key}>
                    <Link
                      className="button button-secondary button-small"
                      href={extraHref(locale, { propertyId, suggestion: key, from })}
                    >
                      {t(`suggestions.${key}.${locale === "en" ? "en" : "es"}`)}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : (
        <ul className="list-plain extra-cards">{data.extras.map(card)}</ul>
      )}
    </section>
  );
}

/** Copy one extra to other properties of the workspace (FR-003). */
function CopyExtra({
  extra,
  name,
  level,
  propertyId,
  busy,
  onDone,
  onCancel,
  onError,
}: {
  extra: MemberExtra;
  name: string;
  level: 3 | 4;
  propertyId: string;
  busy: boolean;
  onDone: (count: number) => void;
  onCancel: () => void;
  onError: (text: string) => void;
}) {
  const t = useTranslations("extras");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const id = useId();
  const [others, setOthers] = useState<{ id: string; name: string }[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const Title = level === 3 ? "h3" : "h4";

  useEffect(() => {
    if (!workspace) return;
    workspace.api
      .get<PropertyList>("/properties?limit=100")
      .then((list) =>
        setOthers(
          list.items
            .filter((item) => item.status === "active" && item.id !== propertyId)
            .map((item) => ({ id: item.id, name: item.name })),
        ),
      )
      .catch(() => setOthers([]));
  }, [workspace, propertyId]);

  if (!workspace || others === null) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!workspace || chosen.length === 0) return;
    setSending(true);
    try {
      const result = await workspace.api.post<{ copied: number }>(
        `/properties/${propertyId}/extras/${extra.id}/copy`,
        { propertyIds: chosen },
      );
      onDone(result.copied);
    } catch {
      onError(errors("internal_error"));
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      className="extra-copy"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => void submit(event)}
    >
      <Title id={`${id}-title`}>{t("copyTitle", { name })}</Title>
      {others.length === 0 ? (
        <p className="muted">{t("copyNone")}</p>
      ) : (
        <fieldset className="choices">
          <legend>{t("copyLegend")}</legend>
          {others.map((other) => (
            <label key={other.id} className="checkbox">
              <input
                type="checkbox"
                checked={chosen.includes(other.id)}
                onChange={(event) =>
                  setChosen(
                    event.target.checked
                      ? [...chosen, other.id]
                      : chosen.filter((value) => value !== other.id),
                  )
                }
              />
              {other.name}
            </label>
          ))}
        </fieldset>
      )}
      <div className="actions">
        {others.length > 0 && (
          // Secondary: the page keeps «Nuevo extra» as its one filled button.
          <button
            type="submit"
            className="button button-secondary"
            disabled={busy || sending || chosen.length === 0}
          >
            {t("copyConfirm")}
          </button>
        )}
        <button type="button" className="button button-secondary" onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
