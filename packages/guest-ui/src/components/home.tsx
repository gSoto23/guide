import type { ReactNode } from "react";
import type { GuestGuide } from "@guidesk/contracts";
import {
  clock,
  copy,
  door,
  Icon,
  key,
  people,
  person,
  pin,
  sectionIcon,
  wifi,
  type IconData,
} from "@guidesk/ui";
import type { Translate } from "../i18n.js";
import { useGuestView } from "../view-state.js";
import { CodePlaceholder, MapPills, sectionTitle } from "./content.js";

/**
 * The guide home's parts (spec 026, FR-001 to FR-007, contracts/guide-surfaces.md): the check-in
 * card, the Wi-Fi cell, «Cómo llegar» with the map and its pills, the block tiles and the install
 * card. No code value is ever rendered: a code row is a locked placeholder the page script reveals
 * on the stay link.
 */

/** The Maps Embed URL for a place: the house's plus code, or a business's pin (research R6). */
export function mapEmbedUrl(place: string, key: string, language: string): string {
  const query = new URLSearchParams({ key, q: place, zoom: "16", language });
  return `https://www.google.com/maps/embed/v1/place?${query.toString()}`;
}

/** True when the home draws the map frame: a pin and the stage's key (FR-027). */
export function drawsMap(guide: GuestGuide, mapsKey: string | null): boolean {
  return Boolean(guide.map?.plusCode && mapsKey);
}

/**
 * A copy button the page script shows when the clipboard is available. It reads «Copiar»; its
 * name says what it copies, «Copiar dirección» (WCAG 2.4.6).
 */
export function CopyButton({ value, name, t }: { value: string; name: string; t: Translate }) {
  const view = useGuestView();
  return (
    <button
      type="button"
      className="copy copy-inline"
      data-copy={value}
      aria-label={name}
      hidden={!view}
    >
      <Icon data={copy} size={16} />
      <span>{t("copy.copy")}</span>
    </button>
  );
}

type AccessRow = GuestGuide["checkIn"]["rows"][number];

const METHOD_ICON: Record<AccessRow["method"], IconData> = {
  keybox: key,
  gate: door,
  in_person: person,
  reception: people,
};

/** G1: times, one row per access method, the host's note, and the steps link. */
export function CheckInCard({
  guide,
  stepsHref,
  t,
}: {
  guide: GuestGuide;
  stepsHref: string | null;
  t: Translate;
}) {
  const { checkInTime, checkoutTime } = guide.facts;
  const { rows, note } = guide.checkIn;
  if (!checkInTime && !checkoutTime && rows.length === 0 && !note && !stepsHref) return null;
  return (
    <section className="checkin" aria-labelledby="checkin-title">
      <h2 className="group-title" id="checkin-title">
        {t("checkIn.title")}
      </h2>
      <ul className="group">
        {checkInTime || checkoutTime ? (
          <li className="cell checkin-times">
            <Icon data={clock} size={20} className="cell-icon" />
            <span>
              {[
                checkInTime ? t("checkIn.in", { time: checkInTime }) : null,
                checkoutTime ? t("checkIn.out", { time: checkoutTime }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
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
              </span>
            </a>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/** G1: the network with Copiar, and the password when public or as a placeholder. */
export function WifiCell({ guide, t }: { guide: GuestGuide; t: Translate }) {
  const { network, password, fieldId } = guide.wifi;
  if (!network && !password && !fieldId) return null;
  return (
    <section aria-labelledby="wifi-title">
      <h2 className="group-title" id="wifi-title">
        {t("wifi.title")}
      </h2>
      <ul className="group">
        {network ? (
          <li className="cell value-cell">
            <Icon data={wifi} size={20} className="cell-icon" />
            <span className="value-body">
              <span className="value-label">{t("wifi.network")}</span>
              <span className="value">{network}</span>
            </span>
            <CopyButton value={network} name={t("copy.wifiNetwork")} t={t} />
          </li>
        ) : null}
        {password ? (
          <li className="cell value-cell">
            <Icon data={key} size={20} className="cell-icon" />
            <span className="value-body">
              <span className="value-label">{t("wifi.password")}</span>
              <span className="value">{password}</span>
            </span>
            <CopyButton value={password} name={t("copy.wifiPassword")} t={t} />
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
    </section>
  );
}

/** G1 «Cómo llegar»: the written address with Copiar, the map box and the pills. */
export function AddressCard({
  guide,
  mapsKey,
  t,
}: {
  guide: GuestGuide;
  mapsKey: string | null;
  t: Translate;
}) {
  const { address, map } = guide;
  if (!address && !map) return null;
  return (
    <section id="address" aria-labelledby="address-title">
      <h2 className="group-title" id="address-title">
        {t("address.title")}
      </h2>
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
            <CopyButton value={address.copyLine} name={t("copy.address")} t={t} />
          </div>
        ) : null}
        {map && map.plusCode && mapsKey ? (
          <div className="map-box">
            {/* FR-006: the placeholder fills the box under the frame, so it shows the address
                when the frame cannot load: offline (no frame address, see guide.ts and
                sw-rules) or, as far as the browser allows, blocked. */}
            <p className="map-placeholder" aria-hidden="true">
              <Icon data={pin} size={28} />
              {(address?.printed ?? guide.propertyName).split("\n").map((line) => (
                <span key={line}>{line}</span>
              ))}
            </p>
            <iframe
              src={mapEmbedUrl(map.plusCode, mapsKey, guide.language)}
              title={t("address.mapTitle", { property: guide.propertyName })}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        ) : null}
        {map ? <MapPills map={map} t={t} /> : null}
      </div>
    </section>
  );
}

/** G1 «Tu guía»: a tile per block, with its first photo or a tinted icon. */
export function BlockTiles({
  guide,
  hrefOf,
  t,
}: {
  guide: GuestGuide;
  hrefOf: (sectionId: string) => string;
  t: Translate;
}) {
  if (guide.blocks.length === 0) return null;
  return (
    <section aria-labelledby="blocks-title">
      <h2 className="group-title" id="blocks-title">
        {t("home.sections")}
      </h2>
      <ul className="tiles">
        {guide.blocks.map((block) => (
          <li key={block.id}>
            <a className={block.photo ? "tile tile-with-photo" : "tile"} href={hrefOf(block.id)}>
              {block.photo ? (
                <img
                  className="tile-photo"
                  src={block.photo.smallUrl ?? block.photo.url}
                  alt={block.photo.alt}
                  loading="lazy"
                  decoding="async"
                  width={640}
                  height={480}
                />
              ) : (
                <span className="tile-icon">
                  <Icon data={sectionIcon(block.kind)} size={28} />
                </span>
              )}
              <span className="tile-title">{wholeWords(sectionTitle(block, t))}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** R16: shown by the page script when the browser can install the guide, never when installed. */
export function InstallCard({ t }: { t: Translate }) {
  return (
    <section id="install" className="card install-card" aria-labelledby="install-title" hidden>
      <h2 className="card-title" id="install-title">
        {t("install.title")}
      </h2>
      <p className="muted">{t("install.body")}</p>
      <button type="button" className="button-secondary" id="install-button">
        {t("install.action")}
      </button>
      <p className="muted install-ios" id="install-ios" hidden>
        {t("install.ios")}
      </p>
    </section>
  );
}

/**
 * A tile's title with each hyphenated word kept on one line («check-in»): browsers may break after
 * a hyphen, and CI's wider Linux fonts did at 375 px (#104 audit B2). The text stays as it is, so
 * the link's name doesn't change.
 */
function wholeWords(title: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let text = "";
  // A linear split on spaces, kept in the parts (#104 audit B3: no backtracking pattern). Plain
  // words stay one text node, so the markup has no `<!-- -->` between them.
  title.split(/(\s+)/).forEach((part, index) => {
    if (!part.includes("-")) {
      text += part;
      return;
    }
    if (text) nodes.push(text);
    text = "";
    nodes.push(
      <span key={index} className="tile-word">
        {part}
      </span>,
    );
  });
  if (text) nodes.push(text);
  return nodes;
}
