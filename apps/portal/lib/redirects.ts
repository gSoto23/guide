/**
 * Temporary redirects from routes that spec 025 removed (FR-012, FR-013, research R4). Each entry
 * ends on its `until` date; `test/redirects.test.ts` fails once a date passes, so the entry is
 * removed instead of lingering. Sources may use only the locale and property id parameters, and
 * every destination is a fixed path on this origin, with at most the house as a query or a fixed
 * card anchor (spec 032c).
 */
export interface RemovedRouteRedirect {
  source: string;
  destination: string;
  /** Last day (YYYY-MM-DD) the redirect is kept. */
  until: string;
}

const UNTIL = "2027-03-08";
const ID = "([0-9a-f-]{36})";

export const REMOVED_ROUTE_REDIRECTS: readonly RemovedRouteRedirect[] = [
  // The inbox and the copilot go to Inicio (spec 032a, UI plan §6).
  { source: "/:locale(es|en)/inbox", destination: "/:locale/home", until: UNTIL },
  { source: "/:locale(es|en)/inbox/copilot", destination: "/:locale/home", until: UNTIL },
  // Spec 032a: requests live in «Extras» (H10).
  { source: "/:locale(es|en)/requests", destination: "/:locale/extras", until: UNTIL },
  {
    source: `/:locale(es|en)/properties/:propertyId${ID}/conversations`,
    destination: "/:locale/properties/:propertyId",
    until: UNTIL,
  },
  {
    source: `/:locale(es|en)/properties/:propertyId${ID}/conversations/:conversationId${ID}`,
    destination: "/:locale/properties/:propertyId",
    until: UNTIL,
  },
  {
    source: `/:locale(es|en)/properties/:propertyId${ID}/assistant`,
    destination: "/:locale/properties/:propertyId",
    until: UNTIL,
  },
  {
    source: `/:locale(es|en)/properties/:propertyId${ID}/explore`,
    destination: "/:locale/properties/:propertyId",
    until: UNTIL,
  },
  { source: "/:locale(es|en)/settings/explore", destination: "/:locale/settings", until: UNTIL },
  // Spec 031: payout details live in «Ganancias» (H12).
  { source: "/:locale(es|en)/settings/payouts", destination: "/:locale/earnings", until: UNTIL },
  {
    source: "/:locale(es|en)/settings/integrations",
    destination: "/:locale/settings",
    until: UNTIL,
  },
  {
    source: "/:locale(es|en)/properties/new/duplicate",
    destination: "/:locale/properties/new",
    until: UNTIL,
  },
  {
    source: "/:locale(es|en)/properties/new/pms",
    destination: "/:locale/properties/new",
    until: UNTIL,
  },
  // Spec 032b: manuals open from «Ayuda con IA», and the listing is read inside the builder.
  {
    source: `/:locale(es|en)/properties/:propertyId${ID}/guide/uploads`,
    destination: "/:locale/properties/:propertyId/guide",
    until: UNTIL,
  },
  {
    source: "/:locale(es|en)/properties/new/listing",
    destination: "/:locale/properties/new",
    until: UNTIL,
  },
  // Spec 032c: a house's numbers are Analítica with the house chosen (H13, FR-009).
  {
    source: `/:locale(es|en)/properties/:propertyId${ID}/analytics`,
    destination: "/:locale/analytics?propertyId=:propertyId",
    until: UNTIL,
  },
  // Spec 032c: «Ajustes» is one page (H14, FR-016); the workspace lives in «Cuenta».
  {
    source: "/:locale(es|en)/settings/assistant",
    destination: "/:locale/settings#asistente",
    until: UNTIL,
  },
  { source: "/:locale(es|en)/settings/plan", destination: "/:locale/settings#plan", until: UNTIL },
  {
    source: "/:locale(es|en)/settings/members",
    destination: "/:locale/settings#equipo",
    until: UNTIL,
  },
  {
    source: "/:locale(es|en)/settings/workspace",
    destination: "/:locale/settings/account#espacio",
    until: UNTIL,
  },
];

/**
 * The entries as Next.js redirects. Always temporary (307): a cached permanent redirect would
 * outlive the entry's end date in browsers.
 */
export function removedRouteRedirects(): {
  source: string;
  destination: string;
  permanent: false;
}[] {
  return REMOVED_ROUTE_REDIRECTS.map(({ source, destination }) => ({
    source,
    destination,
    permanent: false,
  }));
}
