"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import type { BusinessList } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { STATUS_FILTERS, statusBadgeClass, type StatusFilter } from "@/lib/admin/businesses";
import { PageHeader } from "../shell/page-header";

const BusinessesContext = createContext<{ reload: () => void } | null>(null);

/** Lets a business's page refresh the list after a change. */
export function useBusinesses() {
  return useContext(BusinessesContext);
}

/**
 * «Comercios y ofertas» (spec 027 US2, screen A2, C11): the list with the status chips beside the
 * selected business from 1024 px; under that, the list and the business are separate pages.
 */
export function BusinessesShell({ locale, children }: { locale: string; children: ReactNode }) {
  const t = useTranslations("admin.businesses");
  const pathname = usePathname();
  const selected = /\/admin\/businesses\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [list, setList] = useState<BusinessList | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    apiFetch<BusinessList>(`/api/v1/admin/businesses?status=${filter}`).then(
      (next) => {
        setList(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [filter]);

  useEffect(() => {
    reload();
  }, [reload]);

  const context = useMemo(() => ({ reload }), [reload]);
  const base = `/${locale}/admin/businesses`;

  return (
    <BusinessesContext.Provider value={context}>
      <div className="master-detail" data-view={selected ? "detail" : "list"}>
        <section className="master-detail-list" aria-labelledby="businesses-title">
          <PageHeader
            title={t("title")}
            titleId="businesses-title"
            action={
              <Link className="button" href={`${base}/new`}>
                {t("new")}
              </Link>
            }
          />
          <div className="business-list-body">
            <div className="segmented" role="group" aria-label={t("filterLabel")}>
              {STATUS_FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {t(`filters.${value}`, { count: list?.counts[value] ?? 0 })}
                </button>
              ))}
            </div>
            {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
            {!list && !failed ? (
              <p className="muted" role="status">
                {t("loading")}
              </p>
            ) : null}
            {list && list.items.length === 0 ? (
              <p className="muted">{filter === "all" ? t("empty") : t("emptyFilter")}</p>
            ) : null}
            <ul className="business-list">
              {list?.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`${base}/${item.id}`}
                    aria-current={item.id === selected ? "page" : undefined}
                    className="business-row"
                  >
                    <span className="business-row-name">{item.name}</span>
                    <span className="muted">
                      {t(`form.categories.${item.category}`)} · {item.zone.name}
                    </span>
                    <span className="business-row-pills">
                      <span className={statusBadgeClass(item.status)}>
                        {t(`statuses.${item.status}`)}
                      </span>
                      {item.missing.length > 0 ? (
                        <span className="badge badge-warning-status">{t("missing.title")}</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <div className="master-detail-detail">{children}</div>
      </div>
    </BusinessesContext.Provider>
  );
}
