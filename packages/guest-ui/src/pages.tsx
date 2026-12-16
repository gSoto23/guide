import { imageSources, SIZES } from "./components/image.js";
import type { GuestGuide } from "@guidesk/contracts";
import { bag, chevron, copy, gift, Icon, type IconData } from "@guidesk/ui";
import { ArrivalBlock, ArrivalSheets } from "./components/arrival.js";
import { BenefitsCodeCard } from "./components/benefits.js";
import { ItemList, sectionTitle } from "./components/content.js";
import { BlockTiles, InstallCard } from "./components/home.js";
import type { GuestLocale, Translate } from "./i18n.js";
import { useGuestView } from "./view-state.js";

export interface GuestPageProps {
  guide: GuestGuide;
  locale: GuestLocale;
  t: Translate;
  /** Spec 026: the stage's Google Maps key; null draws no map frame (FR-027). */
  mapsKey?: string | null | undefined;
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

/** Feature 023 FR-007: the big "Copy password" button, shown by the script when it can copy. */
function CopyPassword({ password, t }: { password: string; t: Translate }) {
  const view = useGuestView();
  return (
    <button
      type="button"
      className="button-primary button-block copy copy-password"
      data-copy={password}
      data-copied={t("wifi.copied")}
      hidden={!view}
    >
      <Icon data={copy} size={20} />
      <span>{t("wifi.copyPassword")}</span>
    </button>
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

/** UI plan G1 (spec 026 FR-001): the stay card, filled by the page script on the stay link. */
function StayCard({ t }: { t: Translate }) {
  const view = useGuestView();
  if (view?.state === "inside") {
    return (
      <section id="stay-card" className="card stay-card" aria-live="polite">
        <h2 className="card-title">{t("stay.title")}</h2>
        <p>{t("stay.dates", view.stay)}</p>
      </section>
    );
  }
  return view ? null : (
    <section id="stay-card" className="card stay-card" hidden aria-live="polite" />
  );
}

/**
 * G1: the guide home (spec 036b GH-1, FR-032): the cover, the «Llegada» block and the code card
 * (side by side from 64rem), the tiles, the extras row and install. The guide renders it in its
 * document; the host's preview renders it in a frame (spec 032c R1).
 */
export function GuestHome({ guide, locale, t, mapsKey }: GuestPageProps) {
  const view = useGuestView();
  const base = `/g/${guide.publicId}/${locale}`;
  const href = (sectionId: string) => `${base}/${sectionId}`;
  const stepsHref = guide.checkIn.stepsSectionId ? href(guide.checkIn.stepsSectionId) : null;
  // FR-001: the zone sits under the name, over the photo when there is one.
  const zone = guide.zone ? <p className="zone">{guide.zone}</p> : null;
  // Spec 036b FR-015 (G-06): only the host's preview says blocks and chat work outside a stay.
  const outOfStay = view ? view.state !== "inside" : false;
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
      <StayCard t={t} />
      {outOfStay ? <p className="muted out-of-stay">{t("home.outOfStay")}</p> : null}
      <div className="home-top">
        <ArrivalBlock guide={guide} pageHref={`${base}/arrival`} t={t} />
        {guide.benefits ? (
          <BenefitsCodeCard
            code={guide.benefits.propertyLinkCode}
            base={`${base}/benefits`}
            t={t}
            locale={locale}
            seeBusinesses
          />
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
export function GuestSection({
  guide,
  locale,
  t,
  section,
}: Omit<GuestPageProps, "mapsKey"> & { section: GuestGuide["sections"][number] }) {
  const view = useGuestView();
  const title = sectionTitle(section, t);
  return (
    <>
      {section.cover ? (
        // Spec 032b R2: the block's photo, decorative (the title names the block).
        <div className="hero">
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
      {section.kind === "wifi" && guide.wifi.password ? (
        <CopyPassword password={guide.wifi.password} t={t} />
      ) : null}
      <ItemList items={section.items} guide={guide} sectionTitle={title} t={t} eager />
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
      {/* Spec 026: the chat sheet opens from here once the page script runs (no chat without it). */}
      <p className="section-ask" hidden={!view} data-ask-link>
        <button type="button" className="button-secondary">
          {t("item.ask")}
        </button>
      </p>
    </>
  );
}
