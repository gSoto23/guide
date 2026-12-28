import type { GuestGuide } from "@guidesk/contracts";
import { stayDay, stayEnds, type StayDays } from "@guidesk/domain/time-text";
import {
  calendar,
  chevron,
  chevronDown,
  clock,
  door,
  Icon,
  key,
  people,
  person,
  pin,
  wifi,
  type IconData,
} from "@guidesk/ui";
import type { Translate } from "../i18n.js";
import { CodePlaceholder } from "./content.js";
import { CopyButton, mapEmbedUrl } from "./home.js";
import { MapLinks } from "./map-links.js";
import { Sheet } from "./sheet.js";
import { wholeWords } from "./text.js";
import { useGuestView } from "../view-state.js";

/**
 * Spec 036b (founder GH-1, GH-2, FR-032 to FR-036): the home's «Llegada» block. Up to three
 * one-line rows (Check-in, Wi-Fi, Cómo llegar) open a sheet each; without the script each row is a
 * link to the «Llegada» page, which holds the same three parts. No code or password is ever part
 * of a summary (AC-SEC-003): a code row is a locked placeholder the page script reveals.
 */

type ArrivalPart = "checkin" | "wifi" | "directions";

export interface ArrivalRow {
  id: ArrivalPart;
  title: string;
  summary: string;
}

type AccessRow = GuestGuide["checkIn"]["rows"][number];

const METHOD_ICON: Record<AccessRow["method"], IconData> = {
  keybox: key,
  gate: door,
  in_person: person,
  reception: people,
};

const ROW_ICON: Record<ArrivalPart, IconData> = { checkin: clock, wifi, directions: pin };

function hasCheckIn(guide: GuestGuide): boolean {
  const { checkInTime, checkoutTime } = guide.facts;
  const { rows, note, stepsSectionId } = guide.checkIn;
  return Boolean(checkInTime || checkoutTime || rows.length > 0 || note || stepsSectionId);
}

function hasWifi(guide: GuestGuide): boolean {
  const { network, password, fieldId } = guide.wifi;
  return Boolean(network || password || fieldId);
}

function hasDirections(guide: GuestGuide): boolean {
  return Boolean(guide.address || guide.map);
}

/** Spec 040 item 17: the preview's sample stay; on the guide, the page script fills the stay in. */
function usePreviewStay(): StayDays | null {
  const view = useGuestView();
  return view?.state === "inside" ? view.stay : null;
}

/**
 * FR-033: the rows with something to show, each with its one-line summary. The summaries use the
 * times, the access method's name, the network's name, the zone and the address's first line, and
 * nothing else. With a stay, Check-in shows its two days and times instead (spec 040 item 17).
 */
export function arrivalSummaries(
  guide: GuestGuide,
  t: Translate,
  stay: StayDays | null = null,
): ArrivalRow[] {
  const rows: ArrivalRow[] = [];
  if (hasCheckIn(guide)) {
    const { checkInTime, checkoutTime } = guide.facts;
    const times = [
      checkInTime ? t("arrival.in", { time: checkInTime }) : null,
      checkoutTime ? t("arrival.out", { time: checkoutTime }) : null,
    ].filter(Boolean);
    const method = guide.checkIn.rows[0]?.method;
    const summary = stay
      ? t("stay.dates", stayEnds(stay, guide.language, String(new Date().getUTCFullYear())))
      : times.length
        ? times.join(" · ")
        : method
          ? t(`checkIn.method.${method}`)
          : "";
    rows.push({ id: "checkin", title: t("arrival.checkin"), summary });
  }
  if (hasWifi(guide)) {
    const { network } = guide.wifi;
    rows.push({
      id: "wifi",
      title: t("wifi.title"),
      summary: network ? t("arrival.network", { name: network }) : t("wifi.password"),
    });
  }
  if (hasDirections(guide)) {
    const first = guide.address?.printed.split("\n")[0] ?? "";
    rows.push({ id: "directions", title: t("address.title"), summary: guide.zone ?? first });
  }
  return rows;
}

/** GH-2: the block under the cover, open on every load (FR-034); the rows open the sheets. */
export function ArrivalBlock({
  guide,
  pageHref,
  t,
}: {
  guide: GuestGuide;
  pageHref: string;
  t: Translate;
}) {
  const rows = arrivalSummaries(guide, t, usePreviewStay());
  if (rows.length === 0) return null;
  return (
    <details className="arrival" open>
      <summary className="arrival-head">
        <h2 className="group-title" id="arrival-title">
          {t("arrival.title")}
        </h2>
        <Icon data={chevronDown} size={18} className="arrival-caret" />
      </summary>
      <ul className="group" aria-labelledby="arrival-title">
        {rows.map((row) => (
          <li key={row.id}>
            <a className="row" href={`${pageHref}#${row.id}`} data-sheet={`arrival-${row.id}`}>
              <Icon data={ROW_ICON[row.id]} size={24} className="row-icon" />
              <span className="row-body">
                <span className="row-text">
                  <span className="row-title">{wholeWords(row.title)}</span>
                  {row.id === "checkin" ? (
                    // The page script puts the stay's days here (spec 040 item 17).
                    <span className="row-sub" data-checkin-summary="" hidden={!row.summary}>
                      {wholeWords(row.summary)}
                    </span>
                  ) : row.summary ? (
                    <span className="row-sub">{wholeWords(row.summary)}</span>
                  ) : null}
                </span>
                <Icon data={chevron} size={16} className="row-chevron" />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * Spec 040 item 17: the stay's arrival or departure day, «Entrada, desde las 15:00» over «Martes 15
 * de diciembre». Hidden on the guide until the page script fills it for the guest's stay.
 */
function StayDayCell({
  end,
  guide,
  stay,
  t,
}: {
  end: "in" | "out";
  guide: GuestGuide;
  stay: StayDays | null;
  t: Translate;
}) {
  const arriving = end === "in";
  const time = arriving
    ? (stay?.checkInTime ?? guide.facts.checkInTime)
    : (stay?.checkoutTime ?? guide.facts.checkoutTime);
  const label = time
    ? t(arriving ? "stay.inFrom" : "stay.outBy", { time })
    : t(arriving ? "stay.in" : "stay.out");
  const day = stay
    ? stayDay(
        arriving ? stay.checkInDate : stay.checkoutDate,
        guide.language,
        "long",
        String(new Date().getUTCFullYear()),
      )
    : "";
  return (
    <li className="cell stay-day" data-stay-day={end} hidden={!stay}>
      <Icon data={calendar} size={20} className="cell-icon" />
      <span className="stay-day-body">
        <span className="stay-day-label">{label}</span>
        <span className="stay-day-value">{day}</span>
      </span>
    </li>
  );
}

/**
 * The check-in part: the stay's two days (or the house's times without a stay), one row per access
 * method, the host's note and the steps link.
 */
function CheckInDetails({
  guide,
  stepsHref,
  t,
}: {
  guide: GuestGuide;
  stepsHref: string | null;
  t: Translate;
}) {
  const stay = usePreviewStay();
  const { checkInTime, checkoutTime } = guide.facts;
  const { rows, note } = guide.checkIn;
  return (
    <ul className="group">
      <StayDayCell end="in" guide={guide} stay={stay} t={t} />
      <StayDayCell end="out" guide={guide} stay={stay} t={t} />
      {checkInTime && !stay ? (
        <li className="cell checkin-times" data-stay-times="">
          <Icon data={clock} size={20} className="cell-icon" />
          <span>{wholeWords(t("checkIn.in", { time: checkInTime }))}</span>
        </li>
      ) : null}
      {checkoutTime && !stay ? (
        <li className="cell checkin-times" data-stay-times="">
          <Icon data={clock} size={20} className="cell-icon" />
          <span>{wholeWords(t("checkIn.out", { time: checkoutTime }))}</span>
        </li>
      ) : null}
      {rows.map((row) => (
        <li key={row.method} className="cell access-row">
          <Icon data={METHOD_ICON[row.method]} size={20} className="cell-icon" />
          <span className="access-body">
            <span className="access-method">{t(`checkIn.method.${row.method}`)}</span>
            {row.fieldId ? (
              <CodePlaceholder
                fieldId={row.fieldId}
                kind={row.method === "gate" ? "gate_code" : "lockbox_code"}
                label={t(`checkIn.code.${row.method}`)}
                t={t}
              />
            ) : null}
          </span>
        </li>
      ))}
      {note ? (
        <li className="cell checkin-note">
          <q>{note}</q>
        </li>
      ) : null}
      {stepsHref ? (
        <li>
          <a className="row" href={stepsHref}>
            <span className="row-body">
              <span className="row-title">{t("checkIn.steps")}</span>
              <Icon data={chevron} size={16} className="row-chevron" />
            </span>
          </a>
        </li>
      ) : null}
    </ul>
  );
}

/**
 * The Wi-Fi part: the network and the password, each with a copy button, or the placeholder. In
 * the home's sheet and at the top of the Wi-Fi block's page (spec 040 item 2).
 */
export function WifiDetails({ guide, t }: { guide: GuestGuide; t: Translate }) {
  const { network, password, fieldId } = guide.wifi;
  return (
    <ul className="group">
      {network ? (
        <li className="cell value-cell">
          <Icon data={wifi} size={20} className="cell-icon" />
          <span className="value-body">
            <span className="value-label">{t("wifi.network")}</span>
            <span className="value">{network}</span>
          </span>
          <CopyButton value={network} name={t("copy.wifiNetwork")} />
        </li>
      ) : null}
      {password ? (
        <li className="cell value-cell">
          <Icon data={key} size={20} className="cell-icon" />
          <span className="value-body">
            <span className="value-label">{t("wifi.password")}</span>
            <span className="value">{password}</span>
          </span>
          <CopyButton value={password} name={t("copy.wifiPassword")} />
        </li>
      ) : fieldId ? (
        <li className="cell">
          <CodePlaceholder
            fieldId={fieldId}
            kind="wifi_password"
            label={t("wifi.password")}
            t={t}
          />
        </li>
      ) : null}
    </ul>
  );
}

/**
 * «Cómo llegar»: the written address with a copy button, the map and the map buttons. In a sheet
 * the frame waits in `data-src` until the sheet first opens (AC-SEC-004); on the page it loads
 * lazily as before.
 */
function DirectionsDetails({
  guide,
  mapsKey,
  t,
  deferMap,
}: {
  guide: GuestGuide;
  mapsKey: string | null;
  t: Translate;
  deferMap: boolean;
}) {
  const { address, map } = guide;
  const frame =
    map && map.plusCode && mapsKey ? mapEmbedUrl(map.plusCode, mapsKey, guide.language) : null;
  return (
    <div className="card address-card">
      {address ? (
        <div className="address-line">
          <p className="address-text">
            <span className="value-label">{t("address.label")}</span>
            {address.printed.split("\n").map((line) => (
              <span key={line} className="address-part">
                {line}
              </span>
            ))}
            <span className="muted address-hint">{t("address.hint")}</span>
          </p>
          <CopyButton value={address.copyLine} name={t("copy.address")} />
        </div>
      ) : null}
      {frame ? (
        <div className="map-box">
          {/* FR-006 (spec 026): the placeholder fills the box under the frame, so it shows the
              address when the frame cannot load. */}
          <p className="map-placeholder" aria-hidden="true">
            <Icon data={pin} size={28} />
            {(address?.printed ?? guide.propertyName).split("\n").map((line) => (
              <span key={line}>{line}</span>
            ))}
          </p>
          <iframe
            {...(deferMap ? { "data-src": frame } : { src: frame, loading: "lazy" as const })}
            title={t("address.mapTitle", { property: guide.propertyName })}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      ) : null}
      {map ? <MapLinks map={map} t={t} /> : null}
    </div>
  );
}

/** The three sheets the home's rows open; the same parts as the «Llegada» page. */
export function ArrivalSheets({
  guide,
  stepsHref,
  mapsKey,
  t,
}: {
  guide: GuestGuide;
  stepsHref: string | null;
  mapsKey: string | null;
  t: Translate;
}) {
  return (
    <>
      {hasCheckIn(guide) ? (
        <Sheet id="arrival-checkin" title={t("arrival.checkin")} t={t}>
          <CheckInDetails guide={guide} stepsHref={stepsHref} t={t} />
        </Sheet>
      ) : null}
      {hasWifi(guide) ? (
        <Sheet id="arrival-wifi" title={t("wifi.title")} t={t}>
          <WifiDetails guide={guide} t={t} />
        </Sheet>
      ) : null}
      {hasDirections(guide) ? (
        <Sheet id="arrival-directions" title={t("address.title")} t={t}>
          <DirectionsDetails guide={guide} mapsKey={mapsKey} t={t} deferMap />
        </Sheet>
      ) : null}
    </>
  );
}

/** FR-036: the «Llegada» page, the rows' target without the script and when offline. */
export function ArrivalParts({
  guide,
  stepsHref,
  mapsKey,
  t,
}: {
  guide: GuestGuide;
  stepsHref: string | null;
  mapsKey: string | null;
  t: Translate;
}) {
  return (
    <>
      {hasCheckIn(guide) ? (
        <section id="checkin" aria-labelledby="checkin-title">
          <h2 className="group-title" id="checkin-title">
            {t("arrival.checkin")}
          </h2>
          <CheckInDetails guide={guide} stepsHref={stepsHref} t={t} />
        </section>
      ) : null}
      {hasWifi(guide) ? (
        <section id="wifi" aria-labelledby="wifi-title">
          <h2 className="group-title" id="wifi-title">
            {t("wifi.title")}
          </h2>
          <WifiDetails guide={guide} t={t} />
        </section>
      ) : null}
      {hasDirections(guide) ? (
        <section id="directions" aria-labelledby="directions-title">
          <h2 className="group-title" id="directions-title">
            {t("address.title")}
          </h2>
          <DirectionsDetails guide={guide} mapsKey={mapsKey} t={t} deferMap={false} />
        </section>
      ) : null}
    </>
  );
}

/** True when the «Llegada» page has something to show; otherwise it sends the guest home. */
export function hasArrival(guide: GuestGuide): boolean {
  return hasCheckIn(guide) || hasWifi(guide) || hasDirections(guide);
}
