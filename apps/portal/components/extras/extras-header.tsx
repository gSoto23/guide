import Link from "next/link";
import { useTranslations } from "next-intl";

/**
 * The header of Extras' two tabs, «Pedidos» and «Lo que ofreces» (spec 032a FR-028, redesigned
 * 2026-12-16): the title with the tabs on its line from 1024 px, and under it on a phone. Both tabs
 * show how many requests wait for an answer; none at 0 or while it loads.
 */
export function ExtrasHeader({
  locale,
  current,
  waiting,
  titleId,
}: {
  locale: string;
  current: "requests" | "catalog";
  waiting: number | null;
  titleId: string;
}) {
  const t = useTranslations("requests");
  return (
    <header className="extras-header">
      <h1 id={titleId}>{t("title")}</h1>
      <nav className="extras-tabs" aria-label={t("tabs.label")}>
        <div className="segmented">
          <Link
            className="button"
            href={`/${locale}/extras`}
            aria-current={current === "requests" ? "page" : undefined}
          >
            {t("tabs.requests")}
            {waiting ? (
              <>
                <span className="tab-count" aria-hidden="true">
                  {waiting}
                </span>
                <span className="visually-hidden">{t("tabs.waiting", { count: waiting })}</span>
              </>
            ) : null}
          </Link>
          <Link
            className="button"
            href={`/${locale}/extras/catalog`}
            aria-current={current === "catalog" ? "page" : undefined}
          >
            {t("tabs.catalog")}
          </Link>
        </div>
      </nav>
      <p className="extras-intro">{t(current === "requests" ? "introRequests" : "introCatalog")}</p>
    </header>
  );
}
