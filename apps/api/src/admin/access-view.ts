import type { BusinessAccess } from "@guidesk/contracts";
import type { businessAccess } from "@guidesk/db";

type AccessRow = typeof businessAccess.$inferSelect;

/** An access as the admin portal lists it; removed accesses are never listed (spec 029). */
export function accessView(row: AccessRow, blocked: boolean): BusinessAccess {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status === "active" ? "active" : "pending",
    activatedAt: row.activatedAt?.toISOString() ?? null,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    blocked,
  };
}
