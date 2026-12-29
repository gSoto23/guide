import type { AbstractIntlMessages } from "next-intl";

/**
 * The portal's areas, one per route group (spec 042 FR-005). Each sends the browser only the
 * message namespaces its client components read; server components read the whole catalog on the
 * server. `public` is also what the root layout sends, which every other area's layout replaces.
 * `test/area-messages.test.ts` derives these lists from the code and fails on any difference.
 */
export type Area =
  "host" | "admin" | "provider" | "providerAuth" | "auth" | "onboarding" | "public";

export const AREA_NAMESPACES: Record<Area, readonly string[]> = {
  host: [
    "address",
    "admin.frame",
    "alerts",
    "analytics",
    "assistant",
    "benefits",
    "calendar",
    "common",
    "earnings",
    "errors",
    "extras",
    "guide",
    "home",
    "map",
    "noWorkspace",
    "plan",
    "properties",
    "provider.link",
    "questions",
    "requests",
    "security",
    "settings",
    "share",
    "stayView",
    "support",
    "team",
    "workspace",
  ],
  admin: ["address", "admin", "common", "errors", "guide.preview", "map", "security"],
  provider: ["common", "provider"],
  providerAuth: ["auth", "errors", "provider.signIn"],
  auth: ["auth", "errors", "invite", "provider.signIn"],
  onboarding: ["common", "errors", "noWorkspace", "onboarding"],
  public: [],
};

/** The listed parts of the catalog; a name like `admin.frame` copies just that part. */
export function pickMessages(
  messages: AbstractIntlMessages,
  namespaces: readonly string[],
): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const namespace of namespaces) {
    const path = namespace.split(".");
    let from: unknown = messages;
    let to = picked;
    path.forEach((key, index) => {
      from = (from as AbstractIntlMessages | undefined)?.[key];
      if (from === undefined) return;
      if (index === path.length - 1) to[key] = from as AbstractIntlMessages;
      else to = (to[key] ??= {}) as AbstractIntlMessages;
    });
  }
  return picked;
}
