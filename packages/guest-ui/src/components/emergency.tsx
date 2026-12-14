import type { GuestGuide } from "@guidesk/contracts";
import { Icon, phone, WhatsAppGlyph } from "@guidesk/ui";
import type { Translate } from "../i18n.js";
import { CopyButton } from "./home.js";

/**
 * The emergency page's groups after the call button (spec 026 FR-015, contracts/guide-surfaces.md):
 * the house's address to read out, the nearest health center, and the host's urgent contact. No
 * map frame here: the links open the map apps.
 */
const external = { target: "_blank", rel: "noopener noreferrer" } as const;

/** Phones are stored as digits with the country code (research R5). */
const tel = (digits: string) => `tel:+${digits}`;

/** «a 4,2 km en línea recta»: the locale's decimal mark, always labelled straight line. */
function distance(km: number, language: string, t: Translate): string {
  const format = new Intl.NumberFormat(language === "es" ? "es-CR" : "en-US", {
    maximumFractionDigits: 1,
  });
  return t("emergency.distance", { distance: format.format(km) });
}

/** The address to read out with Copiar, and «Abrir en el mapa»; a pin alone still gets the link. */
export function EmergencyAddress({ guide, t }: { guide: GuestGuide; t: Translate }) {
  const { address, map } = guide;
  if (!address && !map) return null;
  return (
    <section className="card emergency-card" aria-labelledby="emergency-address-title">
      <h2 className="card-title" id="emergency-address-title">
        {t("emergency.address")}
      </h2>
      {address ? (
        <p className="address-text">
          {address.printed.split("\n").map((line) => (
            <span key={line} className="address-part">
              {line}
            </span>
          ))}
          <span className="muted address-hint">{t("emergency.addressHint")}</span>
        </p>
      ) : null}
      <p className="emergency-actions">
        {address ? <CopyButton value={address.copyLine} name={t("copy.address")} t={t} /> : null}
        {map ? (
          <a className="button-secondary" href={map.googleUrl} {...external}>
            {t("emergency.openMap")}
          </a>
        ) : null}
      </p>
    </section>
  );
}

export function HealthCenterCard({ guide, t }: { guide: GuestGuide; t: Translate }) {
  const center = guide.healthCenter;
  if (!center) return null;
  return (
    <section className="card emergency-card" aria-labelledby="health-center-title">
      <h2 className="card-title" id="health-center-title">
        {t("emergency.healthCenter")}
      </h2>
      <p className="health-center-name">{center.name}</p>
      {center.hours ? <p className="muted">{center.hours}</p> : null}
      {center.distanceKm !== null ? (
        <p className="muted">{distance(center.distanceKm, guide.language, t)}</p>
      ) : null}
      {center.directionsUrl || center.phone ? (
        <p className="emergency-actions">
          {center.directionsUrl ? (
            <a className="button-secondary" href={center.directionsUrl} {...external}>
              {t("emergency.directions")}
            </a>
          ) : null}
          {center.phone ? (
            <a className="button-secondary" href={tel(center.phone)}>
              <Icon data={phone} size={16} />
              {t("emergency.callCenter")}
            </a>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}

export function UrgentContact({ guide, t }: { guide: GuestGuide; t: Translate }) {
  const { urgentPhone, whatsapp } = guide.contact;
  if (!urgentPhone && !whatsapp) return null;
  return (
    <section className="card emergency-card" aria-labelledby="urgent-contact-title">
      <h2 className="card-title" id="urgent-contact-title">
        {t("emergency.host")}
      </h2>
      <p className="emergency-actions">
        {urgentPhone ? (
          <a className="button-secondary" href={tel(urgentPhone)}>
            <Icon data={phone} size={16} />
            {t("emergency.callHost")}
          </a>
        ) : null}
        {whatsapp ? (
          <a className="button-whatsapp" href={`https://wa.me/${whatsapp}`} {...external}>
            <WhatsAppGlyph />
            {t("emergency.whatsapp")}
          </a>
        ) : null}
      </p>
    </section>
  );
}
