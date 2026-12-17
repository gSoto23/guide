import type { GuestMapLinks } from "@guidesk/contracts";
import { MapMark, type MapBrand } from "@guidesk/ui";
import type { Translate } from "../i18n.js";

/**
 * Spec 036b GH-3 (FR-040), spec 038 FR-001: Google Maps, Waze and Uber under the house's map and
 * under each business's, as equal secondary buttons of at least 44 px that open in a new tab. Each
 * shows its mark from its slot in `MAP_MARKS` (ADR-0011 records each; an empty slot draws none) and
 * the app's name. The spoken name says what it does and contains the name seen («Abrir en Google
 * Maps», WCAG 2.5.3).
 */
export function MapLinks({ map, t }: { map: GuestMapLinks; t: Translate }) {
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
    <div className="map-links">
      <ul className="map-links-row">
        {links.map((link) => (
          <li key={link.key}>
            <a
              className={`button-secondary map-link map-link-${link.key}`}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={link.name}
            >
              <MapMark brand={link.key} />
              <span>{link.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
