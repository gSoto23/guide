"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ExtraInput, MemberExtra, MemberExtras, PropertyList } from "@guidesk/contracts";
import { problemOf } from "@/lib/properties-api";
import { SUGGESTIONS, type ExtraFrom } from "@/lib/extras";
import { useWide } from "@/lib/use-wide";
import { useWorkspace } from "@/lib/use-workspace";
import { LoadingSkeleton } from "../loading-skeleton";
import { rememberSaved } from "./extras-catalog";
import { blankExtra, ExtraForm } from "./extra-form";
import type { House } from "./house-filter";
import { inputOf, nameOf } from "./house-extras";

type Suggestion = (typeof SUGGESTIONS)[number];

/** Suggested rules; the names and descriptions come from the catalog texts (FR-004). */
const SUGGESTED: Record<Suggestion, Partial<ExtraInput>> = {
  airport_pickup: { leadTimeHours: 24, needsDate: true, needsTime: true, dateRange: "stay" },
  extra_cleaning: { leadTimeHours: 24, needsDate: true, needsTime: false, dateRange: "stay" },
  grocery_stocking: {
    leadTimeHours: 48,
    needsDate: false,
    needsTime: false,
    dateRange: "before_arrival",
  },
  late_checkout: {
    leadTimeHours: 24,
    needsDate: false,
    needsTime: false,
    turnover: "late_checkout",
  },
};

const isSuggestion = (value: string | null): value is Suggestion =>
  SUGGESTIONS.some((key) => key === value);

type Loaded =
  | {
      kind: "form";
      house: House;
      houses: House[] | null;
      extra: MemberExtra | null;
      initial: ExtraInput;
    }
  | { kind: "readOnly" | "missing" | "noHouses" };

/**
 * The page of a new extra or of one to edit (spec 039, drawings 20 and 22): `?propertyId=` and
 * `?extraId=` say which; `?suggestion=` fills a new one in; `?from=` says where it goes back to. It
 * saves, leaves «Guardado…» for that page and goes back there.
 */
export function ExtraPage({ locale, mode }: { locale: string; mode: "new" | "edit" }) {
  const t = useTranslations("extras");
  const requests = useTranslations("requests");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const wide = useWide();
  const router = useRouter();
  const lang = locale === "en" ? "en" : "es";
  // The address is read once mounted, never while rendering: on a client navigation (a
  // suggestion's link, «Editar») the first render still sees the previous page's address.
  const [query, setQuery] = useState<URLSearchParams | null>(null);
  useEffect(() => setQuery(new URLSearchParams(window.location.search)), []);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = query?.get("propertyId") ?? "";
  const from: ExtraFrom =
    query?.get("from") === "property"
      ? "property"
      : query?.get("from") === "house"
        ? "house"
        : "catalog";

  const load = useCallback(async () => {
    if (!workspace || !query) return;
    const list = await workspace.api.get<PropertyList>("/properties?limit=100");
    const houses = list.items
      .filter((item) => item.status === "active")
      .map(({ id, name }) => ({ id, name }));
    const house = houses.find((item) => item.id === asked) ?? (mode === "new" ? houses[0] : null);
    if (!house) {
      setLoaded({ kind: mode === "new" ? "noHouses" : "missing" });
      return;
    }
    if (!workspace.canManage) {
      setLoaded({ kind: "readOnly" });
      return;
    }
    if (mode === "new") {
      const suggestion = query.get("suggestion");
      const initial = isSuggestion(suggestion)
        ? {
            ...blankExtra(lang),
            ...SUGGESTED[suggestion],
            name: {
              es: t(`suggestions.${suggestion}.es`),
              en: t(`suggestions.${suggestion}.en`),
            },
            description: {
              es: t(`suggestions.${suggestion}.esDescription`),
              en: t(`suggestions.${suggestion}.enDescription`),
            },
          }
        : blankExtra(lang);
      // Only a new extra from the whole catalog picks its house.
      setLoaded({
        kind: "form",
        house,
        houses: from === "catalog" ? houses : null,
        extra: null,
        initial,
      });
      return;
    }
    const extras = await workspace.api.get<MemberExtras>(`/properties/${house.id}/extras`);
    const extra = extras.extras.find((item) => item.id === query.get("extraId"));
    if (!extra) {
      setLoaded({ kind: "missing" });
      return;
    }
    setLoaded({
      kind: "form",
      house,
      houses: null,
      extra,
      initial: { ...inputOf(extra), mediaId: extra.mediaId ?? null },
    });
  }, [workspace, asked, mode, query, lang, t, from]);

  useEffect(() => {
    void load().catch(() => setError(errors("internal_error")));
  }, [load, errors]);

  if (!workspace) return null;

  const back =
    from === "property" && asked
      ? { href: `/${locale}/properties/${asked}/extras`, label: t("title") }
      : {
          href:
            from === "house" && asked
              ? `/${locale}/extras/catalog?propertyId=${encodeURIComponent(asked)}`
              : `/${locale}/extras/catalog`,
          label: requests("tabs.catalog"),
        };

  async function save(input: ExtraInput, propertyId: string) {
    if (!workspace || loaded?.kind !== "form") return;
    setBusy(true);
    setError(null);
    try {
      if (loaded.extra) {
        await workspace.api.put(`/properties/${propertyId}/extras/${loaded.extra.id}`, {
          version: loaded.extra.version,
          extra: input,
        });
      } else {
        await workspace.api.post(`/properties/${propertyId}/extras`, input);
      }
      rememberSaved(t("saved"));
      router.push(back.href);
    } catch (cause) {
      const code = problemOf(cause)?.code;
      if (code === "extra_changed") {
        await load().catch(() => undefined);
        setError(t("changed"));
      } else {
        setError(code && errors.has(code) ? errors(code) : errors("internal_error"));
      }
      setBusy(false);
    }
  }

  if (!loaded) {
    return error ? (
      <p className="alert alert-error" role="alert">
        {error}
      </p>
    ) : (
      <LoadingSkeleton label={t("loading")} />
    );
  }
  if (loaded.kind !== "form") {
    return (
      <section className="extra-page">
        <p className="muted">
          {loaded.kind === "readOnly"
            ? t("readOnly")
            : loaded.kind === "noHouses"
              ? requests("catalog.none")
              : t("missing")}
        </p>
        <p>
          <Link href={back.href}>{back.label}</Link>
        </p>
      </section>
    );
  }
  return (
    <ExtraForm
      key={loaded.extra ? `${loaded.extra.id}-${loaded.extra.version}` : "new"}
      locale={locale}
      title={loaded.extra ? nameOf(loaded.extra, locale) : t("newTitle")}
      initial={loaded.initial}
      media={loaded.extra?.media ?? null}
      house={loaded.house}
      houses={loaded.houses}
      back={back}
      busy={busy}
      error={error}
      wide={wide}
      onSave={(input, propertyId) => void save(input, propertyId)}
    />
  );
}
