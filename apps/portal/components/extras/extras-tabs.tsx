import Link from "next/link";
import { useTranslations } from "next-intl";

/** Extras' two tabs, «Pedidos» and «Catálogo por propiedad» (spec 032a FR-028). */
export function ExtrasTabs({
  locale,
  current,
}: {
  locale: string;
  current: "requests" | "catalog";
}) {
  const t = useTranslations("requests.tabs");
  return (
    <nav className="extras-tabs" aria-label={t("label")}>
      <div className="segmented">
        <Link
          className="button"
          href={`/${locale}/extras`}
          aria-current={current === "requests" ? "page" : undefined}
        >
          {t("requests")}
        </Link>
        <Link
          className="button"
          href={`/${locale}/extras/catalog`}
          aria-current={current === "catalog" ? "page" : undefined}
        >
          {t("catalog")}
        </Link>
      </div>
    </nav>
  );
}
