import { imageSources, SIZES } from "./image.js";
import type { GuestGuide } from "@guidesk/contracts";
import { check, copy, Icon, sectionIcon } from "@guidesk/ui";
import type { Translate } from "../i18n.js";
import { useGuestView } from "../view-state.js";
import { sectionTitle } from "./content.js";
import { wholeWords } from "./text.js";

/**
 * The guide home's shared parts (spec 026, contracts/guide-surfaces.md): the map's address, the copy
 * button, the block tiles and the install card. «Llegada» and its sheets are in arrival.tsx (spec
 * 036b).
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
 * A copy button the page script shows when the clipboard is available: an icon in a 44 px target,
 * named by what it copies, «Copiar dirección» (WCAG 2.4.6), so the value keeps the row's width
 * (spec 036b FR-039).
 */
export function CopyButton({ value, name }: { value: string; name: string }) {
  const view = useGuestView();
  return (
    <button
      type="button"
      className="copy copy-icon"
      data-copy={value}
      aria-label={name}
      hidden={!view}
    >
      {/* Spec 040: the script swaps the icon for the check while it says «Copiado». */}
      <Icon data={copy} size={20} className="copy-idle" />
      <Icon data={check} size={20} className="copy-done" />
    </button>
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
                  {...imageSources(block.photo, SIZES.tile)}
                  alt={block.photo.alt}
                  loading="lazy"
                  decoding="async"
                  width={block.photo.width ?? 640}
                  height={block.photo.height ?? 480}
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
