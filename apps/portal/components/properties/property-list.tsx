"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  ConfirmPropertiesResult,
  PlanSummary,
  PropertyLimits,
  PropertyList,
  PropertySummary,
} from "@guidesk/contracts";
import { Icon, plus } from "@guidesk/ui";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { PROPERTY_PAGE } from "@/lib/properties-api";
import {
  filterProperties,
  FIRST_SCREEN_PHOTOS,
  guideUnfinished,
  photoLoading,
  type GridFilter,
} from "@/lib/property-grid";
import { addPropertyHref } from "@/lib/support";
import { useServerRead, type ServerRead } from "@/lib/use-server-read";
import { useWorkspace } from "@/lib/use-workspace";
import { PlanSummaryCard } from "./plan-summary-card";
import { PropertyCard } from "./property-card";
import { START_OPTION_ICONS } from "./start-option-icons";
import { StartOptionsPanel } from "./start-options";
import { LoadingSkeleton } from "../loading-skeleton";

/** Houses read at once for the grid: its chips count and its search filter all of them. */
const MAX_PAGES = 10;
/** With up to this many houses they all read at a glance, without search or chips (V1 H3). */
const AT_A_GLANCE = 6;

/**
 * Propiedades (spec 032a US2, screen H3; FR-010 to FR-013): a grid of houses with cover, zone
 * and the guide's state; past six houses, a search by name or zone that ignores accents and the
 * chips «Todas» and «Guía sin terminar» (V1, founder 2026-12-15); an add tile; and the
 * workspace's plan card. With no properties yet, it shows the starting options instead.
 */
export function PropertyListView({
  locale,
  read = null,
  onFirstScreen = FIRST_SCREEN_PHOTOS.phone,
}: {
  locale: string;
  /** The server's first read (spec 042 FR-006): every house and the limits. */
  read?: ServerRead<{ items: PropertySummary[]; limits: PropertyLimits }> | null;
  /** How many photos the first screen shows on this device (spec 042 FR-013). */
  onFirstScreen?: number;
}) {
  const t = useTranslations("properties");
  const plan = useTranslations("plan");
  const workspace = useWorkspace();
  const server = useServerRead(read, workspace?.workspaceId);
  const [query, setQuery] = useState("");
  // The server draws this box (spec 042): words typed before the page was ready stay and count.
  const keepTyped = useCallback((input: HTMLInputElement | null) => {
    if (input?.value) setQuery(input.value);
  }, []);
  const [filter, setFilter] = useState<GridFilter>("all");
  const [items, setItems] = useState<PropertySummary[] | null>(server.initial?.items ?? null);
  const [limits, setLimits] = useState<PropertyLimits | null>(server.initial?.limits ?? null);
  const [planSummary, setPlanSummary] = useState<PlanSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    const all = async () => {
      const found: PropertySummary[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const params: URLSearchParams = new URLSearchParams({
          limit: String(PROPERTY_PAGE),
          ...(cursor ? { cursor } : {}),
        });
        const list: PropertyList = await workspace.api.get<PropertyList>(
          `/properties?${params.toString()}`,
          controller.signal,
        );
        found.push(...list.items);
        cursor = list.nextCursor;
        if (!cursor) break;
      }
      return found;
    };
    setFailed(false);
    const given = server.take();
    if (given) {
      setItems(given.items);
      setLimits(given.limits);
    } else {
      Promise.all([
        all(),
        workspace.api.get<PropertyLimits>("/properties/limits", controller.signal),
      ])
        .then(([list, usage]) => {
          setItems(list);
          setLimits(usage);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }
    // The plan card is for those who see the plan page; it stays away when the read fails.
    if (workspace.canManage) {
      workspace.api
        .get<PlanSummary>("/plan", controller.signal)
        .then(setPlanSummary)
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [workspace, version, server.take]);

  if (!workspace) return <LoadingSkeleton label={t("loading")} />;
  if (failed) return <p className="alert alert-error">{t("list.loadFailed")}</p>;
  if (!items || !limits) return <LoadingSkeleton label={t("loading")} />;

  if (items.length === 0) {
    return (
      <>
        <StartOptionsPanel locale={locale} title={t("firstTitle")} icons={START_OPTION_ICONS} />
        {workspace.canManage ? (
          <p>
            <Link href={`/${locale}/properties?view=removed`}>{t("removed.show")}</Link>
          </p>
        ) : null}
      </>
    );
  }

  // "Confirm all" (FR-004): imported properties whose facts are complete become ready.
  const toConfirm = items.filter((item) => item.setupStatus === "to_confirm");
  async function confirmAll() {
    if (!workspace || toConfirm.length === 0) return;
    setConfirming(true);
    setNotice(null);
    try {
      const result = await workspace.api.post<ConfirmPropertiesResult>("/properties/confirm", {
        propertyIds: toConfirm.map((item) => item.id),
      });
      setNotice(t("list.confirmed", { count: result.ready.length }));
      setVersion((count) => count + 1);
    } catch {
      setNotice(t("list.loadFailed"));
    } finally {
      setConfirming(false);
    }
  }

  // Spec 034b US2: the owner with a card picks each new house's plan, so nothing is full.
  const full = limits.limit !== null && limits.used >= limits.limit && !limits.choosePlan;
  const canAdd = workspace.canManage && !full;
  const plans = new Map(planSummary?.properties.map((house) => [house.id, house.plan]));
  const searchable = items.length > AT_A_GLANCE;
  const shown = searchable ? filterProperties(items, query, filter) : items;
  const firstPhoto = shown.findIndex((item) => item.cover);
  const counts: Record<GridFilter, number> = {
    all: items.length,
    unfinished: items.filter(guideUnfinished).length,
  };

  return (
    <>
      <PageHeader
        title={t("list.title")}
        help={
          // Spec 034a: the Free places are plan details, for those who manage the account only.
          workspace.canManage && limits.limit !== null
            ? t("limits.free", { used: limits.used, limit: limits.limit })
            : t("limits.count", { count: items.length })
        }
        action={
          // Spec 035 FR-020: the page's one main action, at the top right.
          canAdd ? (
            <Link className="button button-primary" href={addPropertyHref(locale, workspace.role)}>
              <Icon data={plus} size={20} />
              {t("list.add")}
            </Link>
          ) : undefined
        }
      />
      {workspace.canManage && full ? (
        <p className="alert alert-info" role="status">
          {t("limits.reached", { limit: limits.limit ?? 0 })}{" "}
          <Link href={`/${locale}/settings/plan`}>{plan("link")}</Link>
        </p>
      ) : null}
      {workspace.canManage && toConfirm.length > 0 ? (
        <div className="card">
          <p>{t("list.toConfirm", { count: toConfirm.length })}</p>
          <button
            type="button"
            className="button button-primary"
            disabled={confirming}
            onClick={() => void confirmAll()}
          >
            {t("list.confirmAll")}
          </button>
        </div>
      ) : null}
      {notice ? (
        <p className="alert alert-info" role="status">
          {notice}
        </p>
      ) : null}
      {searchable ? (
        <>
          <FilterBar label={t("list.toolsLabel")}>
            <form
              role="search"
              className="list-search"
              onSubmit={(event) => event.preventDefault()}
            >
              <label>
                {t("list.searchLabel")}
                <input
                  ref={keepTyped}
                  type="search"
                  value={query}
                  aria-describedby="property-search-hint"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <span className="field-hint" id="property-search-hint">
                {t("list.searchHint")}
              </span>
            </form>
            <div className="segmented" role="group" aria-label={t("list.filterLabel")}>
              {(["all", "unfinished"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {t(`list.filters.${value}`, { count: counts[value] })}
                </button>
              ))}
            </div>
          </FilterBar>
          <p className="visually-hidden" role="status">
            {t("list.shown", { count: shown.length })}
          </p>
        </>
      ) : null}
      {shown.length === 0 ? <p className="muted">{t("list.noMatches", { query })}</p> : null}
      <div className="property-grid-layout">
        <ul className="property-list card-grid">
          {shown.map((item, index) => (
            <li key={item.id}>
              <PropertyCard
                locale={locale}
                item={item}
                plan={plans.get(item.id)}
                photo={photoLoading(index, firstPhoto, onFirstScreen)}
              />
            </li>
          ))}
        </ul>
        {planSummary ? <PlanSummaryCard locale={locale} summary={planSummary} /> : null}
      </div>
      {workspace.canManage ? (
        <p>
          <Link href={`/${locale}/properties?view=removed`}>{t("removed.show")}</Link>
        </p>
      ) : null}
    </>
  );
}
