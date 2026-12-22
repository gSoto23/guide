/**
 * Spec 040 FR-H06: what a stay session sees (the full guide or the house alone) differs from what a
 * browser without one sees, so no shared cache may keep these responses, with or without a session.
 */
export const SESSION_CACHE = "private, no-store";
