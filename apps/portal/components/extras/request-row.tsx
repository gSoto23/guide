import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { MemberServiceRequest } from "@guidesk/contracts";
import { gift, Icon } from "@guidesk/ui";
import { wholeTimes } from "@guidesk/domain/time-text";
import { formatStay } from "@/lib/dates";
import { longWeekday } from "@/lib/extras";
import { formatMoney, formatTime } from "@/lib/provider/format";

const tag = (lang: "es" | "en") => (lang === "en" ? "en-US" : "es-CR");

/** A calendar day `YYYY-MM-DD` plus `days`, as a day too. */
const dayAfter = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The day of an instant in the reader's time zone, `YYYY-MM-DD`. */
const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** The request's name with its quantity, and its price: the unit's, «c/u» from two on. */
export function useRequestText(request: MemberServiceRequest, locale: string) {
  const t = useTranslations("requests");
  const amount = formatMoney(locale, request.price, request.currency);
  return {
    name: request.quantity > 1 ? `${request.name} × ${request.quantity}` : request.name,
    price:
      request.price === 0
        ? t("free")
        : request.quantity > 1
          ? t("priceEach", { price: amount })
          : amount,
  };
}

/** The extra's photo, or a tile with a gift where it has none. */
function RequestPhoto({ request }: { request: MemberServiceRequest }) {
  return request.image ? (
    <img
      className="request-photo"
      src={request.image.smallUrl ?? request.image.url}
      alt=""
      width={96}
      height={96}
      loading="lazy"
    />
  ) : (
    <span className="request-photo">
      <Icon data={gift} size={24} />
    </span>
  );
}

/** «Casa Colibrí · Valeria · estadía 20–24 dic»; the dates never split. */
function StayLine({
  request,
  lang,
  now,
  lead,
}: {
  request: MemberServiceRequest;
  lang: "es" | "en";
  now: number;
  /** What comes first, such as the time of an approved request. */
  lead?: string | null;
}) {
  const t = useTranslations("requests");
  const dates = formatStay(request.stay.checkInDate, request.stay.checkoutDate, lang, now);
  const parts: ReactNode[] = [
    ...(lead ? [lead] : []),
    request.propertyName,
    ...(request.stay.guestName ? [request.stay.guestName] : []),
  ];
  return (
    <p className="request-line">
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {" · "}
        </span>
      ))}
      {t.rich("stay", { dates, d: (chunks) => <span className="nowrap">{chunks}</span> })}
    </p>
  );
}

/**
 * One request waiting for an answer (spec 039, drawings 17 and 21): the extra's photo, its name, the
 * day and time the guest asked for, the house, guest and stay, the guest's note, the price and when
 * it expires. `children` holds «Rechazar», «Aprobar» and the reason form.
 */
export function RequestRow({
  locale,
  request,
  now = Date.now(),
  children,
}: {
  locale: string;
  request: MemberServiceRequest;
  /** For tests; the list uses the current time. */
  now?: number;
  children?: ReactNode;
}) {
  const t = useTranslations("requests");
  const lang = locale === "en" ? "en" : "es";
  const { name, price } = useRequestText(request, locale);
  const expires = new Date(request.expiresAt);
  const today = localDay(new Date(now));
  const dueDay = localDay(expires);
  const due =
    dueDay === today
      ? t("expiresToday", {
          time: wholeTimes(
            new Intl.DateTimeFormat(tag(lang), { timeStyle: "short" }).format(expires),
          ),
        })
      : dueDay === dayAfter(today, 1)
        ? t("expiresTomorrow")
        : t("expires", {
            day: new Intl.DateTimeFormat(tag(lang), {
              day: "numeric",
              month: "short",
              ...(expires.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }),
            })
              .format(expires)
              .replace(/\.(?= |$)/g, ""),
          });
  const time = request.requestedTime
    ? formatTime(locale, `1970-01-01T${request.requestedTime}:00Z`, "UTC")
    : null;
  const when = request.requestedDate
    ? [longWeekday(request.requestedDate, lang, now), time].filter(Boolean).join(", ")
    : t("noDate");

  return (
    <li className="request-row">
      <RequestPhoto request={request} />
      <div className="request-head">
        <h3 tabIndex={-1}>{name}</h3>
        <p className="request-when">{when}</p>
      </div>
      <div className="request-details">
        <StayLine request={request} lang={lang} now={now} />
        {request.note ? (
          // Guest text, shown as plain text only.
          <p className="request-text">
            <span className="visually-hidden">{t("note")}: </span>
            {t("quote", { note: request.note })}
          </p>
        ) : null}
      </div>
      <div className="request-side">
        <strong className="request-price">{price}</strong>
        <time className="badge badge-waiting" dateTime={request.expiresAt}>
          {due}
        </time>
      </div>
      {children}
    </li>
  );
}

/**
 * One approved request still to do (spec 039, «Ya aprobados, por cumplir»): its day as a small
 * calendar leaf, the name, the time, house and guest, and the price. `children` holds its «…» menu
 * and the reason form to cancel it. Without a day of its own, the leaf shows the stay's arrival.
 */
export function UpcomingRow({
  locale,
  request,
  now = Date.now(),
  children,
}: {
  locale: string;
  request: MemberServiceRequest;
  now?: number;
  children?: ReactNode;
}) {
  const lang = locale === "en" ? "en" : "es";
  const { name, price } = useRequestText(request, locale);
  const day = request.requestedDate ?? request.stay.checkInDate;
  const date = new Date(`${day}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag(lang), { ...options, timeZone: "UTC" })
      .format(date)
      .replace(/\.$/, "");
  const time = request.requestedTime
    ? formatTime(locale, `1970-01-01T${request.requestedTime}:00Z`, "UTC")
    : null;
  return (
    <li className="upcoming-row" data-request={request.id}>
      <time className="upcoming-day" dateTime={day}>
        <span aria-hidden="true">{part({ weekday: "short" }).toLocaleUpperCase(tag(lang))}</span>
        <strong aria-hidden="true">{part({ day: "numeric" })}</strong>
        <span className="visually-hidden">{longWeekday(day, lang, now)}</span>
      </time>
      <div className="upcoming-body">
        <h3 tabIndex={-1}>{name}</h3>
        {request.requestedDate ? (
          <p className="request-line">
            {[time, request.propertyName, request.stay.guestName].filter(Boolean).join(" · ")}
          </p>
        ) : (
          <StayLine request={request} lang={lang} now={now} />
        )}
      </div>
      <strong className="request-price">{price}</strong>
      {children}
    </li>
  );
}
