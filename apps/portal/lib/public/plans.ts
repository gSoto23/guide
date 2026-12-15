import {
  FREE_PROPERTY_LIMIT,
  LIST_PRICE_CENTS,
  PLAN_REPLIES,
  PLANS,
  type Plan,
} from "@guidesk/domain";
import type { PublicCatalog } from "./catalog";
import { fill } from "./text";

/**
 * The plans comparison on the home page (spec 034a FR-014; feature 014 FR-002, research R3; laid
 * out as a compare grid in feature 023): each plan's price a property a month and its replies, from
 * the values the product enforces, so a price change updates the page. Server-only.
 */
interface PlanColumn {
  id: Plan;
  name: string;
  audience: string;
  price: string;
  priceNote: string;
}

/** One cell: a large value and the small line under it ("100 a month" over "AI replies…"). */
interface PlanCell {
  value: string;
  note: string;
}

interface PlanRow {
  id: "properties" | "replies";
  cells: PlanCell[];
}

export interface PlanGrid {
  columns: PlanColumn[];
  rows: PlanRow[];
}

function count(locale: string, value: number): string {
  return new Intl.NumberFormat(locale).format(value);
}

function usd(locale: string, cents: number): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function planGrid(locale: string, catalog: PublicCatalog): PlanGrid {
  const text = catalog.home.plans;
  const columns = PLANS.map((id) => {
    const item = text.items.find((entry) => entry.id === id);
    return {
      id,
      name: item?.name ?? id,
      audience: item?.audience ?? "",
      price: fill(text.price, { amount: usd(locale, LIST_PRICE_CENTS[id]) }),
      priceNote: text.priceNote,
    };
  });
  const rows: PlanRow[] = [
    {
      id: "properties",
      cells: PLANS.map((id) =>
        id === "free"
          ? {
              value: fill(text.properties.free, { count: count(locale, FREE_PROPERTY_LIMIT) }),
              note: text.properties.freeNote,
            }
          : { value: text.unlimited, note: text.properties.paidNote },
      ),
    },
    {
      id: "replies",
      cells: PLANS.map((id) =>
        id === "free"
          ? {
              value: fill(text.replies.value, { count: count(locale, PLAN_REPLIES.freeBase) }),
              note: text.replies.account,
            }
          : {
              value: fill(text.replies.value, { count: count(locale, PLAN_REPLIES[id]) }),
              note: text.replies.property,
            },
      ),
    },
  ];
  return { columns, rows };
}
