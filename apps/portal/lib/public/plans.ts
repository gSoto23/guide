import { PLAN_LIMITS, PLAN_PLATFORM_FEE_BPS, PLANS, type Plan } from "@guidesk/domain";
import type { PublicCatalog } from "./catalog";
import { fill } from "./text";

/**
 * The plans comparison on the home page (feature 014 FR-002, research R3; laid out as a compare
 * grid in feature 023): the numbers come from the limits and fees the product enforces, so a
 * plan change updates the page. Server-only.
 */
export interface PlanColumn {
  id: Plan;
  name: string;
  audience: string;
  price: string;
}

/** One cell: a large value and the small line under it ("2" over "active properties"). */
export interface PlanCell {
  value: string;
  note: string;
}

export interface PlanRow {
  id: "properties" | "replies" | "seats" | "fee";
  cells: PlanCell[];
}

export interface PlanGrid {
  columns: PlanColumn[];
  rows: PlanRow[];
}

function count(locale: string, value: number): string {
  return new Intl.NumberFormat(locale).format(value);
}

function percent(locale: string, bps: number): string {
  return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(
    bps / 10_000,
  );
}

function counted(
  locale: string,
  value: number | null,
  words: { one: string; other: string },
  unlimited: string,
): PlanCell {
  if (value === null) return { value: unlimited, note: words.other };
  return { value: count(locale, value), note: value === 1 ? words.one : words.other };
}

export function planGrid(locale: string, catalog: PublicCatalog): PlanGrid {
  const text = catalog.home.plans;
  const columns = PLANS.map((id) => {
    const item = text.items.find((entry) => entry.id === id);
    return {
      id,
      name: item?.name ?? id,
      audience: item?.audience ?? "",
      price: id === "free" ? text.free : text.tba,
    };
  });
  const rows: PlanRow[] = [
    {
      id: "properties",
      cells: PLANS.map((id) =>
        counted(locale, PLAN_LIMITS[id].properties, text.properties, text.unlimited),
      ),
    },
    {
      id: "replies",
      cells: PLANS.map((id) => {
        const replies = PLAN_LIMITS[id].aiReplies;
        return replies.kind === "fixed"
          ? {
              value: fill(text.replies.fixed, { count: count(locale, replies.perMonth) }),
              note: text.replies.fixedNote,
            }
          : {
              value: fill(text.replies.pooled, { count: count(locale, replies.perProperty) }),
              note: fill(text.replies.pooledNote, { minimum: count(locale, replies.minimum) }),
            };
      }),
    },
    {
      id: "seats",
      cells: PLANS.map((id) => counted(locale, PLAN_LIMITS[id].seats, text.seats, text.unlimited)),
    },
    {
      id: "fee",
      cells: PLANS.map((id) => ({
        value: percent(locale, PLAN_PLATFORM_FEE_BPS[id]),
        note: text.fee.note,
      })),
    },
  ];
  return { columns, rows };
}
