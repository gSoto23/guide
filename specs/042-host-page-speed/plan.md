# Implementation Plan: Host page speed, and three small fixes from the staging check (042)

**Branch**: `042-host-page-speed` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

Part A first measures. `scripts/perf-signed-in.sh` migrates a fresh database, starts the API and
the worker, and runs `scripts/perf-signed-in.mjs`. That script signs in synthetic accounts by
their emailed code (Mailpit), makes one the master administrator, seeds a synthetic host, waits for
the seeded photos, and runs Lighthouse CI with `lighthouserc.signed-in.json` on the four pages.
Lighthouse opens each page in a fresh browser and cannot sign in. It sends the host's session
cookie with each page request, and the portal is built with `API_PROXY_URL` pointing at a small
relay in the script, which adds the cookie to the browser's own `/api/*` calls. CI runs this as
its own job, `performance-signed-in`, with Postgres and Mailpit services, Lighthouse and Lighthouse
CI fixed by the lockfile, and Chrome fixed by Playwright's Chrome for Testing.

The coordinator chose the fix on 2026-12-22 (`pr042-speed-note.md` and
`pr042-server-read-design.md` in the shared notes):
- **Server read (FR-006, FR-007).** `lib/server-read.ts` reads `/api/v1/me` once per request for
  the host layout, and each page's first data:
  - Inicio: `/home`;
  - Propiedades: the first page and `/properties/limits`, only when one page holds every house;
  - «Agregar propiedad»: `/properties/start-options`, for owners and admins;
  - the guide editor: `/properties/{id}/guide`.

  The workspace is the one `useWorkspace` will show: `lastWorkspaceId` with an active membership.
  The origin is `API_PROXY_URL`, else `PORTAL_URL`, from configuration. Only the session cookie's
  own pair is forwarded; the request is a GET with `redirect: "manual"` and `cache: "no-store"`,
  under one 1 s deadline for the whole request. Anything but a 200 with JSON gives `null`, and the
  page loads in the browser as before. `MeProvider` takes `initialMe`; `useServerRead` hands a
  page's data over once, and only for the workspace it was read for.
- **Leaving (FR-008).** Signing out and a lapsed session leave by `window.location.replace`, which
  drops the client router's cache. A workspace switch calls `router.refresh()`. A host page
  restored from the back-forward cache reloads. The service worker handles push only and caches
  nothing.
- **Session (FR-009).** The API's session guard renews a session in the database and drops the
  renewal's cookie, so `/api/v1/*` never sets one; an integration test holds that.
- **Messages (FR-005).** `lib/i18n/areas.ts` lists each area's namespaces, and `AreaMessages`
  sends only those. `test/area-messages.test.ts` follows each area's imports from its routes and
  fails on a namespace the area does not send or a message missing in either language.

Part B: the portal adds `lang` to the example link; the guide's exchange script opens
`/g/{id}/{lang}` after the exchange, and the house link's redirect takes `lang` before the cookie
and the browser. Both accept only `es` and `en`.

Part C: one client component in the host, admin and business sidebars scrolls the sidebar (never
the page) so the current entry sits above the foot and its fade, on each navigation and once the
account loads.

Part D: `loadFilters` removes the old shared key.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: Next.js App Router and next-intl in `apps/portal`; the guide's own
handler and client script; Lighthouse CI (already a dev dependency). No new dependencies.

**Storage**: none; no migration

**Testing**: Vitest (portal, guide), Playwright in Linux Chromium (`guest-us2` gains the `lang`
case), Lighthouse CI signed in

**Constraints**: LCP ≤ 2.5 s on Lighthouse's mobile profile; the portal's route budgets; WCAG 2.2
AA; Spanish and English

## Constitution Check

- Part B adds a query parameter the guide reads; it is checked against the two guide languages
  and never builds an address from anything else, so it is no open redirect (Principle VI).
- Part A's server read forwards only the incoming request's own session cookie to the API's
  configured address and stores nothing; it is a new pattern, and its design went to the auditor
  before it was built (Principle VI).
- Replaced code is deleted in the same change, and the old calendar key with it (Principle VII).
- No third-party exceptions are added.

## Files

- Part A, the check: `scripts/perf-signed-in.sh`, `scripts/perf-signed-in.mjs`,
  `lighthouserc.signed-in.json`, `.github/workflows/ci.yml` (`performance-signed-in`),
  `lighthouserc.json`, `docs/architecture/performance.md` §6.2,
  `docs/plans/commission-network-implementation.md` §2.5
- Part A, the server read: `apps/portal/lib/server-read.ts`, `lib/use-server-read.ts`,
  `lib/me-context.tsx`, the four pages and `HomeScreen`, `PropertyListView`, `StartOptionsPanel`,
  `GuideBuilder`; `lib/properties-api.ts` (the shared page size)
- Part A, leaving: `lib/full-load.ts`, `components/shell/history-reload.tsx`, the sign-out buttons,
  the admin and business gates, `lib/use-me.ts`, account settings, the workspace switcher
- Part A, messages: `lib/i18n/areas.ts`, `components/area-messages.tsx`, the seven area layouts
- Tests: `apps/portal/test/server-read.test.ts`, `test/area-messages.test.ts`,
  `apps/api/test/integration/session-renewal.test.ts`, the e2e specs for «Invitado» and two
  accounts
- Part B: `apps/guide/src/client/guide.ts`, `apps/guide/src/handler.tsx`,
  `apps/portal/lib/public/settings.ts`, `apps/portal/app/[locale]/(public)/page.tsx`
- Part C: `apps/portal/components/shell/side-nav-scroll.tsx` (new), `components/app-header.tsx`,
  `components/admin/admin-frame.tsx`, `components/provider/provider-shell.tsx`
- Part D: `apps/portal/lib/calendar.ts`
- Spec 041: `tasks.md` (T018 and the follow-ups)

## Complexity Tracking

None yet. Spec 041's waiver of G-13 on the four pages ends with this spec (FR-003).
