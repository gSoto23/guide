import type { GuestGuide } from "@guidesk/contracts";
import type { Translate } from "../i18n.js";

/**
 * Spec 036b GH-3 (FR-040): Google Maps, Waze and Uber under the map, as buttons of at least
 * 44×44 px that open in a new tab, each with a spoken name («Abrir en Google Maps»). V2b-3 decides
 * which official marks show; until a mark's file is in the repo, its button shows the app's name
 * as text, so the spoken name still contains what is seen (WCAG 2.5.3). ADR-0011 records each.
 */
export function MapLinks({ map, t }: { map: NonNullable<GuestGuide["map"]>; t: Translate }) {
  const links = [
    { key: "google", href: map.googleUrl, name: t("maps.openGoogle"), label: t("maps.google") },
    { key: "waze", href: map.wazeUrl, name: t("maps.openWaze"), label: t("maps.waze") },
    ...(map.uberUrl
      ? [{ key: "uber", href: map.uberUrl, name: t("maps.uber"), label: t("maps.uberName") }]
      : []),
  ];
  return (
    <ul className="map-links">
      {links.map((link) => (
        <li key={link.key}>
          <a
            className={`map-link map-link-${link.key}`}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={link.name}
          >
            <span className="map-link-name">{link.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
