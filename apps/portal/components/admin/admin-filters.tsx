"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { FilterBar } from "../filter-bar";

/** An admin page's filter bar (spec 035 R4). */
export function AdminFilters({ children }: { children: ReactNode }) {
  const t = useTranslations("admin");
  return <FilterBar label={t("filters")}>{children}</FilterBar>;
}
