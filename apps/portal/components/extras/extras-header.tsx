import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Icon, plus } from "@guidesk/ui";
import { extraHref, withHouse } from "@/lib/extras";
import { useWorkspace } from "@/lib/use-workspace";

export type ExtrasTab = "requests" | "catalog" | "history";

const PATHS: Record<ExtrasTab, string> = {
  requests: "/extras",
  catalog: "/extras/catalog",
  history: "/extras/history",
};

/**
 * The header of Extras' three tabs (spec 039, drawings 17 to 19 and 21): the title with «+ Nuevo
 * extra» for those who edit the catalog, then «Pedidos» with how many wait for an answer (none at 0
 * or while it loads), «Lo que ofreces» and «Historial», and the house filter at the end of that
 * line. The tabs and «Nuevo extra» keep the chosen house.
 */
export function ExtrasHeader({
  locale,
  current,
  waiting,
  titleId,
  propertyId,
  canAdd,
  filter,
}: {
  locale: string;
  current: ExtrasTab;
  waiting: number | null;
  titleId: string;
  propertyId: string;
  /** Owners and admins; an «invitado» sees the catalog without changing it. */
  canAdd: boolean;
  filter?: ReactNode;
}) {
  const t = useTranslations("requests");
  // Spec 047 FR-B04: support can't read orders, so it gets no tabs, only «Lo que ofreces» itself.
  const support = useWorkspace()?.role === "support";
  const tab = (name: ExtrasTab, label: ReactNode) => (
    <Link
      className="button"
      href={withHouse(`/${locale}${PATHS[name]}`, propertyId)}
      aria-current={current === name ? "page" : undefined}
    >
      {label}
    </Link>
  );
  return (
    <header className="extras-header">
      <h1 id={titleId}>{t("title")}</h1>
      {canAdd ? (
        <Link
          className="button button-primary extras-new"
          href={extraHref(locale, { propertyId, from: propertyId ? "house" : "catalog" })}
          // A phone shows «Nuevo»; the name stays «Nuevo extra» at every width.
          aria-label={t("newExtra")}
        >
          <Icon data={plus} size={18} />
          <span className="extras-new-long">{t("newExtra")}</span>
          <span className="extras-new-short">{t("newShort")}</span>
        </Link>
      ) : null}
      {support ? null : (
        <nav className="extras-tabs" aria-label={t("tabs.label")}>
          <div className="segmented">
            {tab(
              "requests",
              <>
                {t("tabs.requests")}
                {waiting ? (
                  <>
                    <span className="tab-count" aria-hidden="true">
                      {waiting}
                    </span>
                    <span className="visually-hidden">{t("tabs.waiting", { count: waiting })}</span>
                  </>
                ) : null}
              </>,
            )}
            {tab("catalog", t("tabs.catalog"))}
            {tab("history", t("tabs.history"))}
          </div>
        </nav>
      )}
      {filter}
    </header>
  );
}
