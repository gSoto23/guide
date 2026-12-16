import type { ReactNode } from "react";
import Link from "next/link";
import { globe, Icon } from "@guidesk/ui";
import { BrandLogo } from "@/components/brand-logo";
import type { PublicCatalog } from "@/lib/public/catalog";
import { otherLocale, type PublicPage } from "@/lib/public/routes";
import type { PublicSettings } from "@/lib/public/settings";
import { fill } from "@/lib/public/text";

/**
 * Header and footer of the public pages (feature 014 FR-001, FR-004). Server component: plain
 * links only, so the pages ship no JavaScript of their own. `header="plain"` (spec 036b FR-024)
 * is for a guest who opened a legal page from the guide: the logo only, no host sign-up links,
 * and the links keep `from=guide`.
 */
export function PublicShell({
  locale,
  page,
  catalog,
  settings,
  header = "full",
  children,
}: {
  locale: string;
  page: PublicPage;
  catalog: PublicCatalog;
  settings: PublicSettings;
  header?: "full" | "plain";
  children: ReactNode;
}) {
  const plain = header === "plain";
  const query = plain ? "?from=guide" : "";
  const other = otherLocale(locale);
  const year = String(new Date().getUTCFullYear());
  const sections = catalog.home.sections;
  return (
    <div className="public-page">
      <a className="public-skip" href="#content">
        {catalog.nav.skip}
      </a>
      {/* Feature 023: a 48 px glass bar like apple.com; the language moves to the footer. */}
      <header className="public-header">
        {plain ? (
          <div className="public-header-row">
            <span className="public-brand">
              <BrandLogo alt="Guidesk" height={22} />
            </span>
          </div>
        ) : (
          <div className="public-header-row">
            <Link href={`/${locale}`} className="public-brand">
              <BrandLogo alt={catalog.nav.home} height={22} />
            </Link>
            <nav className="public-sections" aria-label={sections.label}>
              <Link href={`/${locale}#guide`}>{sections.guide}</Link>
              <Link href={`/${locale}#assistant`}>{sections.assistant}</Link>
              <Link href={`/${locale}#extras`}>{sections.extras}</Link>
              <Link href={`/${locale}#plans`}>{sections.plans}</Link>
            </nav>
            <div className="public-header-actions">
              <Link href={`/${locale}/sign-in`} className="public-signin">
                {catalog.nav.signIn}
              </Link>
              <Link href={`/${locale}/sign-in`} className="home-pill home-pill-small public-start">
                {catalog.nav.start}
              </Link>
            </div>
          </div>
        )}
      </header>
      <main id="content" className="public-main">
        {children}
      </main>
      <footer className="public-footer">
        <div className="public-footer-row">
          <nav aria-label={`${catalog.footer.privacy} · ${catalog.footer.terms}`}>
            <ul className="public-footer-links">
              <li>{fill(catalog.footer.rights, { year, company: settings.companyName })}</li>
              <li>
                <Link href={`/${locale}/privacy${query}`}>{catalog.footer.privacy}</Link>
              </li>
              <li>
                <Link href={`/${locale}/terms${query}`}>{catalog.footer.terms}</Link>
              </li>
              <li>
                <Link href={`/${locale}/provider/sign-in`}>{catalog.footer.business}</Link>
              </li>
              {settings.contactEmail ? (
                <li>{fill(catalog.footer.contact, { email: settings.contactEmail })}</li>
              ) : null}
            </ul>
          </nav>
          {/* Each language keeps its own name and lang (WCAG 3.1.2); the current one is marked. */}
          <div className="public-lang" role="group" aria-label={catalog.nav.languageGroup}>
            <Icon data={globe} size={14} />
            <span aria-current="true" lang={locale} className="public-lang-current">
              {catalog.nav.languageCurrent}
            </span>
            <span aria-hidden="true">·</span>
            <Link href={`/${other}${page}${query}`} hrefLang={other} lang={other}>
              {catalog.nav.language}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
