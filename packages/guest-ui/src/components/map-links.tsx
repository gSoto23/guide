import type { GuestGuide } from "@guidesk/contracts";
import { MAP_MARKS, MapMark, type MapBrand } from "@guidesk/ui";
import type { Translate } from "../i18n.js";

/**
 * Spec 036b GH-3 (FR-040): Google Maps, Waze and Uber under the map, as buttons of at least
 * 44×44 px that open in a new tab, each with a spoken name («Abrir en Google Maps»). V2b-3 = B:
 * each shows its owner's official mark from its slot in `MAP_MARKS`; an empty slot shows the app's
 * name as text, so the spoken name still contains what is seen (WCAG 2.5.3). ADR-0011 records each.
 */
export function MapLinks({ map, t }: { map: NonNullable<GuestGuide["map"]>; t: Translate }) {
  const links: { key: MapBrand; href: string; name: string; label: string }[] = [
    { key: "google", href: map.googleUrl, name: t("maps.openGoogle"), label: t("maps.google") },
    { key: "waze", href: map.wazeUrl, name: t("maps.openWaze"), label: t("maps.waze") },
    ...(map.uberUrl
      ? [
          {
            key: "uber" as const,
            href: map.uberUrl,
            name: t("maps.uber"),
            label: t("maps.uberName"),
          },
        ]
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
            {MAP_MARKS[link.key] ? (
              <MapMark brand={link.key} />
            ) : (
              <span className="map-link-name">{link.label}</span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}
