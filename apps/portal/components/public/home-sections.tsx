import Link from "next/link";
import { amenity, car, compass, Icon, type IconData } from "@guidesk/ui";
import type { PublicCatalog } from "@/lib/public/catalog";
import { planGrid } from "@/lib/public/plans";

/** One icon per sample extra; unknown ids show no icon. */
const EXTRA_ICONS: Record<string, IconData> = {
  transfer: car,
  cleaning: amenity,
  tour: compass,
};

/**
 * A real screenshot of the guest guide in a phone frame (feature 023 FR-011). The images are the
 * fixture guide, captured at 390 × 844 (2×) with a 54 pt status-bar band and a 34 pt home-indicator
 * band added (390 × 932), so the frame's round corners clip nothing; the size is reserved.
 */
function Phone({
  src,
  alt,
  priority,
  className,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={className ? `home-phone ${className}` : "home-phone"}>
      <img
        src={src}
        alt={alt}
        width={390}
        height={932}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
      />
    </div>
  );
}

/** A section title in two lines, like "The guide. / On any phone." */
function Title({ id, first, more }: { id: string; first: string; more: string }) {
  return (
    <h2 id={id} className="home-title">
      {first}
      <br />
      {more}
    </h2>
  );
}

/**
 * The home page's sections (feature 014 FR-001 to FR-003, redesigned in feature 023 in the style
 * of apple.com). Server components only; motion is CSS (scroll-driven), so the page ships no
 * script of its own.
 */
export function HomeSections({
  locale,
  catalog,
  demoGuideUrl,
}: {
  locale: string;
  catalog: PublicCatalog;
  demoGuideUrl: string | null;
}) {
  const home = catalog.home;
  const grid = planGrid(locale, catalog);
  const shot = (name: string) => `/home/guide-${name}-${locale === "en" ? "en" : "es"}.webp`;
  return (
    <>
      <section className="home-hero" aria-labelledby="hero-title">
        {/* On phones the text takes the first screen but its last strip, where the mockup begins, so
            a text stays the largest paint (LCP) instead of the screenshot (FR-025, P-02). */}
        <div className="home-hero-text">
          <p className="home-eyebrow">{home.hero.eyebrow}</p>
          <h1 id="hero-title" className="home-hero-title">
            {home.hero.title}
          </h1>
          <p className="home-lead">{home.hero.lead}</p>
          <div className="home-actions">
            <Link href={`/${locale}/sign-in`} className="home-pill">
              {home.hero.cta}
            </Link>
            {demoGuideUrl ? (
              <a href={demoGuideUrl} className="home-more" target="_blank" rel="noopener">
                {home.hero.demo}
                <span aria-hidden="true">{"\u00a0›"}</span>
              </a>
            ) : null}
          </div>
        </div>
        <Phone src={shot("home")} alt={home.hero.shotAlt} priority className="home-hero-phone" />
      </section>

      <section id="guide" className="home-section home-section-alt" aria-labelledby="guide-title">
        <div className="home-reveal">
          <Title id="guide-title" first={home.guide.title} more={home.guide.titleMore} />
          <p className="home-text">{home.guide.text}</p>
        </div>
        <div className="home-phones home-reveal">
          <Phone src={shot("wifi")} alt={home.guide.wifiAlt} />
          <Phone src={shot("section")} alt={home.guide.sectionAlt} className="home-phone-wide" />
        </div>
      </section>

      <section
        id="assistant"
        className="home-section home-section-dark"
        aria-labelledby="assistant-title"
      >
        <div className="home-reveal">
          <Title
            id="assistant-title"
            first={home.assistant.title}
            more={home.assistant.titleMore}
          />
          <p className="home-text">{home.assistant.text}</p>
        </div>
        <figure className="home-chat" aria-labelledby="chat-caption">
          <figcaption id="chat-caption" className="home-chat-header">
            <span className="visually-hidden">{home.assistant.chatTitle}: </span>
            {home.assistant.chatHeader}
          </figcaption>
          <ol className="home-chat-log">
            {home.assistant.messages.map((message, index) => (
              <li
                key={index}
                className={
                  message.from === "guest"
                    ? "home-chat-msg home-chat-guest"
                    : "home-chat-msg home-chat-assistant"
                }
              >
                <span className="visually-hidden">
                  {message.from === "guest"
                    ? home.assistant.guestLabel
                    : home.assistant.assistantLabel}
                  :{" "}
                </span>
                {message.text}
              </li>
            ))}
          </ol>
        </figure>
      </section>

      <section id="extras" className="home-section home-section-alt" aria-labelledby="extras-title">
        <div className="home-reveal">
          <Title id="extras-title" first={home.extras.title} more={home.extras.titleMore} />
          <p className="home-text">{home.extras.text}</p>
        </div>
        <ul className="home-tiles home-reveal">
          {home.extras.items.map((item) => (
            <li key={item.id} className="home-tile">
              {EXTRA_ICONS[item.id] ? <Icon data={EXTRA_ICONS[item.id]!} size={32} /> : null}
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section" aria-labelledby="analytics-title">
        <div className="home-reveal">
          <Title
            id="analytics-title"
            first={home.analytics.title}
            more={home.analytics.titleMore}
          />
          <p className="home-text">{home.analytics.text}</p>
        </div>
        <figure className="home-bars home-reveal" aria-labelledby="bars-caption">
          <figcaption id="bars-caption" className="home-label">
            {home.analytics.chartTitle}
          </figcaption>
          <ul>
            {home.analytics.items.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <meter min={0} max={100} value={item.share} aria-label={item.label} />
              </li>
            ))}
          </ul>
        </figure>
      </section>

      <section className="home-section home-section-alt" aria-labelledby="steps-title">
        <h2 id="steps-title" className="home-title home-reveal">
          {home.steps.title}
        </h2>
        <ol className="home-steps home-reveal">
          {home.steps.items.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="plans" className="home-section" aria-labelledby="plans-title">
        <div className="home-reveal">
          <h2 id="plans-title" className="home-title">
            {home.plans.title}
          </h2>
          <p className="home-text">{home.plans.lead}</p>
        </div>
        {/* Spec 036b FR-025 (P-01): below 768 px one card per plan; the table from 768 px. */}
        <ul className="plan-cards home-reveal">
          {grid.columns.map((column, index) => (
            <li key={column.id} className="plan-card">
              <h3 className="home-plan-name">{column.name}</h3>
              <p className="home-plan-audience">{column.audience}</p>
              <p className="home-plan-price">
                {column.price}
                <span className="home-plan-note">{column.priceNote}</span>
              </p>
              <ul className="plan-card-features">
                {grid.rows.map((row) => {
                  const cell = row.cells[index]!;
                  return (
                    <li key={row.id}>
                      <span className="home-plan-value">{cell.value}</span>
                      <span className="home-plan-note">{cell.note}</span>
                    </li>
                  );
                })}
              </ul>
              {column.id === "free" ? (
                <Link href={`/${locale}/sign-in`} className="home-pill home-pill-small">
                  {home.plans.cta}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
        {/* Focusable so keyboards can scroll it if a narrow window needs it. */}
        <div
          className="home-plans home-reveal"
          role="region"
          aria-label={home.plans.tableLabel}
          tabIndex={0}
        >
          <table>
            <caption className="visually-hidden">{home.plans.tableLabel}</caption>
            <thead>
              <tr>
                {grid.columns.map((column) => (
                  <th key={column.id} scope="col">
                    <span className="home-plan-name">{column.name}</span>
                    <span className="home-plan-audience">{column.audience}</span>
                    <span className="home-plan-price">{column.price}</span>
                    <span className="home-plan-note">{column.priceNote}</span>
                    {column.id === "free" ? (
                      <Link href={`/${locale}/sign-in`} className="home-pill home-pill-small">
                        {home.plans.cta}
                      </Link>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((row) => (
                <tr key={row.id}>
                  {row.cells.map((cell, index) => (
                    <td key={grid.columns[index]!.id}>
                      <span className="home-plan-value">{cell.value}</span>
                      <span className="home-plan-note">{cell.note}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="home-section home-section-alt home-final" aria-labelledby="cta-title">
        <h2 id="cta-title" className="home-title home-reveal">
          {home.cta.title}
        </h2>
        <p className="home-text">{home.cta.text}</p>
        <div className="home-actions">
          <Link href={`/${locale}/sign-in`} className="home-pill">
            {home.cta.button}
          </Link>
        </div>
      </section>
    </>
  );
}
