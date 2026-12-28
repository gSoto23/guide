import { imageSources, SIZES } from "./components/image.js";
import type { GuestGuide, GuestItem } from "@guidesk/contracts";
import { bag, chevron, gift, Icon, sectionIcon, type IconData } from "@guidesk/ui";
import { ArrivalBlock, ArrivalSheets, WifiDetails } from "./components/arrival.js";
import { BenefitsCodeCard } from "./components/benefits.js";
import { ShareGroup } from "./components/share.js";
import {
  AskCard,
  BlockGroup,
  BlockMedia,
  blockParts,
  BlockSteps,
  ItemList,
  sectionTitle,
} from "./components/content.js";
import { BlockTiles, InstallCard } from "./components/home.js";
import type { GuestLocale, Translate } from "./i18n.js";

export interface GuestPageProps {
  guide: GuestGuide;
  locale: GuestLocale;
  t: Translate;
  /** Spec 026: the stage's Google Maps key; null draws no map frame (FR-027). */
  mapsKey?: string | null | undefined;
  /**
   * Spec 040 FR-H01: the house link is opening a reservation, so «Abre el enlace…» starts hidden
   * and the guide's script shows it again when the link has no valid code.
   */
  opening?: boolean | undefined;
}

/**
 * Spec 040 FR-H05: the house link without a working stay session: what to do, and Emergencias.
 * Nothing else of the guide.
 */
function HouseNotice({
  guide,
  locale,
  t,
  hidden,
}: {
  guide: GuestGuide;
  locale: GuestLocale;
  t: Translate;
  hidden: boolean;
}) {
  return (
    <div className="house-notice" data-house-notice="" hidden={hidden}>
      <section className="card" aria-labelledby="house-notice-title">
        <h2 className="card-title" id="house-notice-title">
          {t("house.title")}
        </h2>
        <p>{t("house.body")}</p>
      </section>
      <ul className="group">
        <Row
          href={`/g/${guide.publicId}/${locale}/emergency`}
          icon={sectionIcon("emergency")}
          title={t("emergency.title")}
        />
      </ul>
    </div>
  );
}

/** Feature 023: a row in a rounded group, like iPhone Settings (icon, title, chevron). */
function Row({ href, icon, title }: { href: string; icon: IconData; title: string }) {
  return (
    <li>
      <a className="row" href={href}>
        <Icon data={icon} size={24} className="row-icon" />
        <span className="row-body">
          <span className="row-title">{title}</span>
          <Icon data={chevron} size={16} className="row-chevron" />
        </span>
      </a>
    </li>
  );
}

/** A full-width photo under a hero title, at the variant its drawn width needs (FR-013). */
function HeroImage({
  photo,
  alt,
}: {
  photo: { url: string; smallUrl: string | null; width: number | null; height: number | null };
  alt: string;
}) {
  return (
    <img
      className="cover"
      {...imageSources(photo, SIZES.wide)}
      alt={alt}
      width={photo.width ?? 1600}
      height={photo.height ?? 900}
      fetchPriority="high"
      decoding="async"
    />
  );
}

/**
 * G1: the guide home (spec 036b GH-1, FR-032): the cover, the «Llegada» block and the code card
 * (side by side from 64rem), the tiles, the extras row and install. The guide renders it in its
 * document; the host's preview renders it in a frame (spec 032c R1).
 */
export function GuestHome({ guide, locale, t, mapsKey, opening }: GuestPageProps) {
  // FR-001: the zone sits under the name, over the photo when there is one.
  const zone = guide.zone ? <p className="zone">{guide.zone}</p> : null;
  return (
    <>
      {guide.cover ? (
        // Feature 016 FR-004 and 023: the cover fills the width, the name sits on a dark gradient.
        <div className="hero">
          <HeroImage photo={guide.cover} alt={guide.cover.alt} />
          <hgroup className="hero-text">
            <h1 className="title hero-title" id="page-title">
              {guide.propertyName}
            </h1>
            {zone}
          </hgroup>
        </div>
      ) : (
        <hgroup className="page-head">
          <h1 className="title" id="page-title">
            {guide.propertyName}
          </h1>
          {zone}
        </hgroup>
      )}
      {guide.access === "house" || guide.access === "benefits" ? (
        <HouseNotice guide={guide} locale={locale} t={t} hidden={Boolean(opening)} />
      ) : (
        <GuestHomeBody guide={guide} locale={locale} t={t} mapsKey={mapsKey} />
      )}
    </>
  );
}

/**
 * The home under the cover for a stay session (spec 036b GH-1). Spec 040 FR-H05: the preview's
 * views outside a stay show the house, so the note that blocks work outside a stay is gone.
 */
function GuestHomeBody({ guide, locale, t, mapsKey }: GuestPageProps) {
  const base = `/g/${guide.publicId}/${locale}`;
  const href = (sectionId: string) => `${base}/${sectionId}`;
  const stepsHref = guide.checkIn.stepsSectionId ? href(guide.checkIn.stepsSectionId) : null;
  return (
    <>
      <div className="home-top">
        <ArrivalBlock guide={guide} pageHref={`${base}/arrival`} t={t} />
        {guide.benefits ? (
          <div className="home-benefits">
            <BenefitsCodeCard
              code={guide.benefits.code}
              base={`${base}/benefits`}
              t={t}
              locale={locale}
              seeBusinesses
            />
            {/* Spec 044 FR-C01: «Compartir con tu grupo» under the code card. */}
            <ShareGroup guide={guide} t={t} />
          </div>
        ) : null}
      </div>
      <ArrivalSheets guide={guide} stepsHref={stepsHref} mapsKey={mapsKey ?? null} t={t} />
      <BlockTiles guide={guide} hrefOf={href} t={t} />
      {guide.extras.visible ? (
        <ul className="group">
          <Row
            href={`/g/${guide.publicId}/${locale}/extras`}
            icon={gift}
            title={t("extras.tile")}
          />
        </ul>
      ) : null}
      <InstallCard t={t} />
    </>
  );
}

/** G-02 and G-03: one section, with a large title and the host's items as cards. */
/**
 * «Más de la guía» (spec 040 item 2): the next three blocks after this one, in the home's order,
 * starting over at the first.
 */
function MoreOfGuide({
  guide,
  sectionId,
  locale,
  t,
}: Omit<GuestPageProps, "mapsKey"> & { sectionId: string }) {
  const at = guide.blocks.findIndex((block) => block.id === sectionId);
  const others = [...guide.blocks.slice(at + 1), ...guide.blocks.slice(0, Math.max(at, 0))];
  const next = others.filter((block) => block.id !== sectionId).slice(0, 3);
  if (next.length === 0) return null;
  return (
    <BlockGroup id="block-more" title={t("block.more")}>
      <ul className="group">
        {next.map((block) => (
          <Row
            key={block.id}
            href={`/g/${guide.publicId}/${locale}/${block.id}`}
            icon={sectionIcon(block.kind)}
            title={sectionTitle(block, t)}
          />
        ))}
      </ul>
    </BlockGroup>
  );
}

/**
 * A block's page (spec 026; drawing 2-bloques, spec 040 item 2): the Wi-Fi rows on its block, the
 * host's text and photos, «Paso a paso», «Video», «Documentos», then the assistant and «Más de la
 * guía». From 64rem, two columns: with videos or documents they and the last two sit at the
 * right; without, the photos do. The guide renders it in its document; the host's preview renders
 * it in a frame (spec 032c R1).
 */
export function GuestSection({
  guide,
  locale,
  t,
  section,
}: Omit<GuestPageProps, "mapsKey"> & { section: GuestGuide["sections"][number] }) {
  const title = sectionTitle(section, t);
  const { steps, videos, documents, rest, poster } = blockParts(section.items);
  const media = videos.length > 0 || documents.length > 0;
  const isPhoto = (item: GuestItem) => item.kind === "image" && Boolean(item.media);
  const photos = media ? [] : rest.filter(isPhoto);
  const main = media ? rest : rest.filter((item) => !isPhoto(item));
  // The opening text and the photo after it share one card (beside each other from 64rem).
  const intro = media && main[0]?.kind === "text" && main[1] && isPhoto(main[1]) ? 2 : 0;
  const wifi =
    section.kind === "wifi" && (guide.wifi.network || guide.wifi.password || guide.wifi.fieldId);
  const layout = media ? " block-page-media" : photos.length > 0 ? " block-page-photos" : "";
  return (
    <>
      {section.cover ? (
        // Spec 032b R2: the block's photo, decorative (the title names the block).
        <div className="hero hero-block">
          <HeroImage photo={section.cover} alt="" />
          <h1 className="title hero-text hero-title" id="page-title">
            {title}
          </h1>
        </div>
      ) : (
        <h1 className="title" id="page-title">
          {title}
        </h1>
      )}
      <div className={`block-page${layout}`}>
        <div className="block-main">
          {wifi ? <WifiDetails guide={guide} t={t} /> : null}
          {intro ? (
            <ItemList
              className="items-intro"
              items={main.slice(0, intro)}
              guide={guide}
              sectionTitle={title}
              t={t}
              eager
            />
          ) : null}
          {main.length > intro ? (
            <ItemList
              items={main.slice(intro)}
              guide={guide}
              sectionTitle={title}
              t={t}
              eager={!intro}
            />
          ) : null}
          {/* Spec 036b FR-021 (G-17): the host's places, then the network's discounts nearby. */}
          {section.kind === "local_recommendations" && guide.benefits ? (
            <ul className="group">
              <Row
                href={`/g/${guide.publicId}/${locale}/benefits`}
                icon={bag}
                title={t("benefits.seeDiscounts")}
              />
            </ul>
          ) : null}
          {steps.length > 0 ? <BlockSteps steps={steps} guide={guide} t={t} /> : null}
        </div>
        {media ? (
          <div className="block-side">
            <BlockMedia
              videos={videos}
              documents={documents}
              poster={poster}
              guide={guide}
              sectionTitle={title}
              t={t}
            />
          </div>
        ) : photos.length > 0 ? (
          <div className="block-side">
            <ItemList
              items={photos}
              guide={guide}
              sectionTitle={title}
              t={t}
              eager={main.length === 0}
            />
          </div>
        ) : null}
        <div className="block-tail">
          <AskCard t={t} />
          <MoreOfGuide guide={guide} sectionId={section.id} locale={locale} t={t} />
        </div>
      </div>
    </>
  );
}
