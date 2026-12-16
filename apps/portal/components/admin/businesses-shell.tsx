"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import type { BusinessList } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { STATUS_FILTERS, statusBadgeClass, type StatusFilter } from "@/lib/admin/businesses";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck } from "./admin-actions";
import { withDemo } from "@/lib/admin/demo";
import { AdminFilters, DemoBadge } from "./demo";

const BusinessesContext = createContext<{ reload: () => void } | null>(null);

/** Lets a business's page refresh the list after a change. */
export function useBusinesses() {
  return useContext(BusinessesContext);
}

/**
 * «Comercios y ofertas» (spec 027 US2, screen A2, C11): the list with the status chips beside the
 * selected business from 1024 px; under that, the list and the business are separate pages.
 * Business pages hold the pin picker, so they open with a full load: their own CSP and
 * geolocation permission apply (spec 026 research R10).
 */
export function BusinessesShell({ locale, children }: { locale: string; children: ReactNode }) {
  const t = useTranslations("admin.businesses");
  const pathname = usePathname();
  const checkAccess = useAdminAccessCheck();
  const selected = /\/admin\/businesses\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [includeDemo, setIncludeDemo] = useState(false);
  const [list, setList] = useState<BusinessList | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    // A slower answer for an earlier chip never replaces the newer one (review S-P8).
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    apiFetch<BusinessList>(withDemo(`/api/v1/admin/businesses?status=${filter}`, includeDemo), {
      signal: controller.signal,
    }).then(
      (next) => {
        if (controller.signal.aborted) return;
        setList(next);
        setFailed(false);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setFailed(true);
        void checkAccess(error);
      },
    );
  }, [filter, includeDemo, checkAccess]);

  useEffect(() => {
    reload();
    return () => pending.current?.abort();
  }, [reload]);

  const context = useMemo(() => ({ reload }), [reload]);
  const base = `/${locale}/admin/businesses`;

  return (
    <BusinessesContext.Provider value={context}>
      {/* Spec 035 R4, R10: the header and every filter above the split, on both views. */}
      <PageHeader
        title={t("title")}
        titleId="businesses-title"
        action={
          <a className="button" href={`${base}/new`}>
            {t("new")}
          </a>
        }
      />
      {/* A phone shows the filters with the list only, not above one business. */}
      <div className={selected ? "list-detail-wide-only" : undefined}>
        <AdminFilters includeDemo={includeDemo} onIncludeDemo={setIncludeDemo}>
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
        </AdminFilters>
      </div>
      <div className="list-detail" data-view={selected ? "detail" : "list"}>
        <section className="list-detail-list list-detail-body" aria-labelledby="businesses-title">
          {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
          {!list && !failed ? (
            <p className="muted" role="status">
              {t("loading")}
            </p>
          ) : null}
          {list && list.items.length === 0 ? (
            <p className="muted">{filter === "all" ? t("empty") : t("emptyFilter")}</p>
          ) : null}
          {list?.truncated ? (
            <p className="alert alert-info">{t("truncated", { count: list.items.length })}</p>
          ) : null}
          <ul className="business-list">
            {list?.items.map((item) => (
              <li key={item.id}>
                <a
                  href={`${base}/${item.id}`}
                  aria-current={item.id === selected ? "page" : undefined}
                  className="business-row"
                >
                  <span className="business-row-name">
                    {item.name} {item.demo ? <DemoBadge /> : null}
                  </span>
                  <span className="muted">
                    {t(`form.categories.${item.category}`)} · {item.zone?.name ?? t("form.noZone")}
                  </span>
                  <span className="business-row-pills">
                    <span className={statusBadgeClass(item.status)}>
                      {t(`statuses.${item.status}`)}
                    </span>
                    {item.missing.length > 0 ? (
                      <span className="badge badge-waiting">{t("missing.title")}</span>
                    ) : null}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
        {/* No empty placeholder beside an empty list (spec 035 FR-031). */}
        {selected || !list || list.items.length > 0 ? (
          <div className="list-detail-detail list-detail-padded">{children}</div>
        ) : null}
      </div>
    </BusinessesContext.Provider>
  );
}
