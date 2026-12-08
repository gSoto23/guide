/**
 * Temporary redirects from routes that spec 025 removed (FR-012, FR-013, research R4). Each entry
 * ends on its `until` date; `test/redirects.test.ts` fails once a date passes, so the entry is
 * removed instead of lingering. Sources may use only the locale and property id parameters, and
 * every destination is a fixed path on this origin.
 */
export interface RemovedRouteRedirect {
  source: string;
  destination: string;
  /** Last day (YYYY-MM-DD) the redirect is kept. */
  until: string;
}

export const REMOVED_ROUTE_REDIRECTS: readonly RemovedRouteRedirect[] = [];
