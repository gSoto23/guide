import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { MemberServiceRequest } from "@guidesk/contracts";
import { wholeTimes } from "@guidesk/domain/time-text";
import { formatStay, formatWeekday } from "@/lib/dates";
import { timeSince } from "@/lib/extras";
import { formatMoney, formatTime } from "@/lib/provider/format";

const BADGE: Record<MemberServiceRequest["status"], string> = {
  // FR-035: status colors by meaning; the text always names the status.
  waiting: "badge badge-waiting",
  confirmed: "badge badge-success",
  declined: "badge badge-neutral",
  cancelled: "badge badge-neutral",
  host_cancelled: "badge badge-neutral",
  expired: "badge badge-neutral",
};

/**
 * One request (FR-029, redesigned 2026-12-16): a row from 1024 px and a card on a phone, with what,
 * for when, for which house and stay, the guest's note, and «Vence» or, once decided, its status,
 * who answered and the reason. `children` holds its buttons and the reason form.
 */
export function RequestRow({
  locale,
  request,
  wide,
  showChannel,
  now = Date.now(),
  children,
}: {
  locale: string;
  request: MemberServiceRequest;
  wide: boolean;
  /** Whether the line says how it arrived: by email, or when both channels are on. */
  showChannel: boolean;
  /** For tests; the list uses the current time. */
  now?: number;
  children?: ReactNode;
}) {
  const t = useTranslations("requests");
  const lang = locale === "en" ? "en" : "es";
  const instant = (iso: string, options: Intl.DateTimeFormatOptions) =>
    wholeTimes(
      new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-CR", options).format(new Date(iso)),
    );

  const expires = new Date(request.expiresAt);
  const today = new Date(now);
  const due =
    expires.toDateString() === today.toDateString()
      ? t("expiresToday", { time: instant(request.expiresAt, { timeStyle: "short" }) })
      : t("expires", {
          day: instant(request.expiresAt, {
            day: "numeric",
            month: "short",
            ...(expires.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
          }).replace(/\.(?= |$)/g, ""),
        });

  const day = request.requestedDate ? formatWeekday(request.requestedDate, lang, now) : null;
  const time = request.requestedTime
    ? formatTime(locale, `1970-01-01T${request.requestedTime}:00Z`, "UTC")
    : null;
  const when = (
    <p className="request-when">
      {day ? <span>{t("for")}</span> : null}{" "}
      <strong>{day ? [day, time].filter(Boolean).join(", ") : t("noDate")}</strong>
    </p>
  );
  const name = (
    <h3 tabIndex={-1}>
      {request.name}
      {request.quantity > 1 ? ` × ${request.quantity}` : null}
    </h3>
  );
  // The price is the unit's, so with two or more it says «c/u».
  const amount = formatMoney(locale, request.price, request.currency);
  const price = (
    <strong className="request-price">
      {request.price === 0
        ? t("free")
        : request.quantity > 1
          ? t("priceEach", { price: amount })
          : amount}
    </strong>
  );
  const state =
    request.status === "waiting" ? (
      <time className="request-due" dateTime={request.expiresAt}>
        {due}
      </time>
    ) : (
      <span className={BADGE[request.status]}>{t(`status.${request.status}`)}</span>
    );

  const dates = formatStay(request.stay.checkInDate, request.stay.checkoutDate, lang, now);
  const guest = request.stay.guestName;
  // «16–20 dic» never splits after its dash.
  const whole = { dates, d: (chunks: ReactNode) => <span className="nowrap">{chunks}</span> };
  const stay = !guest
    ? t.rich("stay", whole)
    : wide
      ? t.rich("guestStay", { guest, ...whole })
      : t.rich("guestDates", { guest, ...whole });
  const line = [
    ...(wide && request.status === "waiting"
      ? [t("received", { ago: timeSince(locale, request.createdAt, now) })]
      : []),
    ...(request.channel && showChannel
      ? [t("via", { channel: t(`channels.${request.channel}`) })]
      : []),
  ].map((part) => ` · ${part}`);
  const details = (
    <>
      <p className="request-line">
        {request.propertyName} · {stay}
        {line}
      </p>
      {request.answeredBy && request.answeredAt ? (
        <p className="request-line">
          {t("answeredBy", {
            status: t(`status.${request.status}`),
            name: request.answeredBy,
            at: instant(request.answeredAt, { dateStyle: "medium", timeStyle: "short" }),
          })}
        </p>
      ) : null}
      {request.reasonCode ? (
        <p className="request-text">
          {t(`reasons.${request.reasonCode}`)}
          {request.reasonText ? `: ${request.reasonText}` : ""}
        </p>
      ) : null}
      {request.note ? (
        // Guest text, shown as plain text only.
        <p className="request-text">
          <span className="visually-hidden">{t("note")}: </span>
          {t("quote", { note: request.note })}
        </p>
      ) : null}
    </>
  );

  return wide ? (
    <li className="request-row">
      {when}
      <div className="request-body">
        <div className="request-title">
          {name}
          <span aria-hidden="true"> · </span>
          {price}
        </div>
        {details}
      </div>
      {state}
      {children}
    </li>
  ) : (
    <li className="request-row">
      <div className="request-ends">
        {name}
        {price}
      </div>
      <div className="request-ends">
        {when}
        {state}
      </div>
      {details}
      {children}
    </li>
  );
}
