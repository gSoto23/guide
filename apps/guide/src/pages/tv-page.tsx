import type { TvView } from "@guidesk/contracts";
import { QR_PATH_PATTERN } from "@guidesk/contracts/values";
import { TV_REFRESH_SECONDS } from "@guidesk/domain";
import type { Assets } from "../assets.js";
import { translator, type GuestLocale } from "../i18n.js";

interface TvPageProps {
  view: TvView;
  /** The link as the host copied it (`k7m2-x9qd-4hrw-p3tz`), for the pairing form. */
  link: string;
  locale: GuestLocale;
  assets: Assets;
}

/** The QR as one SVG path from the API, drawn only when it holds nothing but path commands. */
function TvQr({ qr }: { qr: NonNullable<TvView["qr"]> }) {
  if (!QR_PATH_PATTERN.test(qr.path) || !Number.isInteger(qr.size) || qr.size <= 0) return null;
  return (
    <div className="tv-card">
      <svg
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-hidden="true"
      >
        <path fill="var(--qr)" d={qr.path} />
      </svg>
    </div>
  );
}

/** What the TV says before it shows the house (FR-I02): pair, or where to let it pair. */
function Setup({ view, link, locale }: Pick<TvPageProps, "view" | "link" | "locale">) {
  const t = translator(locale);
  if (view.screen === "pair") {
    return (
      <section className="tv-setup">
        <h1>{t("tv.pairTitle")}</h1>
        <p>{t("tv.pairBody")}</p>
        {/* Posted to the API on this origin; it answers with a redirect back here (FR-I02). */}
        <form method="post" action="/api/v1/guest/tv/pair">
          <input type="hidden" name="link" value={link} />
          <button type="submit">{t("tv.pair")}</button>
        </form>
      </section>
    );
  }
  const closed = view.screen === "closed";
  return (
    <section className="tv-setup">
      <h1>{t(closed ? "tv.closedTitle" : "tv.fullTitle")}</h1>
      <p>{t(closed ? "tv.closedBody" : "tv.fullBody")}</p>
    </section>
  );
}

/**
 * The house's TV (spec 040 Part I, FR-I06, FR-I07): the photo, the white logo and, on a paired
 * screen during a stay, the QR with its texts in Spanish and English; between stays the zone,
 * the name and the welcome. No script: the page reloads itself every minute, so a TV waiting for
 * the host's «Conectar otro televisor» shows its button within a minute.
 */
export function TvPage({ view, link, locale, assets }: TvPageProps) {
  const es = translator("es");
  const en = translator("en");
  const paired = view.screen === "paired";
  return (
    <html lang={paired ? "es" : locale}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        {/* Every minute, except while the pairing button waits for a tap; a reload never pairs. */}
        {view.screen === "pair" ? null : (
          <meta httpEquiv="refresh" content={String(TV_REFRESH_SECONDS)} />
        )}
        <title>{view.name}</title>
        <link rel="icon" href={assets.icons.favicon} type="image/svg+xml" />
        <link rel="stylesheet" href={assets.tvStyle} />
      </head>
      <body>
        <main className={view.qr ? "tv" : "tv tv-welcome"}>
          {view.cover ? <img className="tv-photo" src={view.cover.url} alt="" /> : null}
          <div className="tv-scrim" />
          <img className="tv-logo" src={assets.whiteLogo} alt="Guidesk" />
          {!paired ? (
            <Setup view={view} link={link} locale={locale} />
          ) : view.qr ? (
            <>
              <div className="tv-text">
                <p className="tv-name">{view.name}</p>
                <h1 className="tv-title">{es("tv.scan")}</h1>
                <p className="tv-line">{es("tv.contents")}</p>
                <p className="tv-line" lang="en">
                  {en("tv.scan")}
                </p>
              </div>
              <TvQr qr={view.qr} />
            </>
          ) : (
            <div className="tv-text">
              {view.zone ? <p className="tv-name">{view.zone}</p> : null}
              <h1 className="tv-title">{view.name}</h1>
              <p className="tv-line">
                {es("tv.welcome")} · <span lang="en">{en("tv.welcome")}</span>
              </p>
            </div>
          )}
        </main>
      </body>
    </html>
  );
}
