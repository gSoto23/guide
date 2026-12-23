# Implementation Plan: Host page speed, and three small fixes from the staging check (042)

**Branch**: `042-host-page-speed` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

Part A first measures. `scripts/perf-signed-in.sh` migrates a fresh database, starts the API and
the worker, and runs `scripts/perf-signed-in.mjs`. That script signs in synthetic accounts by
their emailed code (Mailpit), makes one the master administrator, seeds a synthetic host, waits for
the seeded photos, and runs Lighthouse CI with `lighthouserc.signed-in.json` on the four pages.
Lighthouse cannot sign in, so before each page `scripts/perf-signed-in-cookie.cjs` puts the host's
session cookie in the browser's cookie jar (Lighthouse CI's `puppeteerScript`, with the
`puppeteer-core` that Lighthouse CI already depends on). The browser sends it with every request,
the page and its own `/api/*` calls alike, and the portal is
built with `API_PROXY_URL` pointing at the API, as in e2e, so nothing in between changes the
cookie. The script takes the token out of every report before they are uploaded. CI runs this as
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
  own pair is forwarded, under the name the API reads there (`__Secure-` when `PORTAL_URL` is
  HTTPS), with a token's characters and at most 512 of them. The request is a GET with
  `redirect: "manual"` and `cache: "no-store"`, under one 1 s deadline for the whole request.
  Anything but a 200 with JSON gives `null`, and the page loads in the browser as before.
  `MeProvider` takes `initialMe`; `useServerRead` hands a page's data over once, and only to the
  same user in the same workspace.

  Only what sits inside `ServerDrawn` (`lib/me-context.tsx`) sees the account before React takes
  over the page: the header and the four pages. Elsewhere `useMeContext` gives no account until
  then, as before this spec. The first e2e run showed why: «Agregar propiedad» → «Empezar» drew the
  blank form at once, and React dropped the name typed before it took over; «Ajustes» drew its
  phone list before its wide layout. A test keeps the list of wrapped files to these five. On the
  four pages the one field shown at once is Propiedades' search box, which keeps words typed early.

  The read runs on every visit to these pages, in-app navigations included, since the App Router
  renders a page's server components for those too: two API calls per visit. The host layout also
  reads `/me` on the first load of every other host page: one call each. On production they
  come from the portal function's addresses, which the CloudFront WAF would count; the
  implementation plan's §9 lists that as blocking the production launch.

  The guide editor's GET also keeps the stored score current and, for a manager whose guide has no
  draft yet, starts the AI draft once. That is the same as a browser visit: nothing prefetches the
  editor, and the signed-in CI job runs the worker with `LLM_MODE: fake` and no model key.
- **Session changes (FR-008).** Signing in by code or passkey, signing out and a lapsed session go
  by a full page load (`lib/full-load.ts`), which drops the client router's cache. A workspace
  switch calls `router.refresh()`. A host page restored from the back-forward cache reloads. The
  service worker handles push only and caches nothing.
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
handler and client script; Lighthouse CI (already a dev dependency). No new dependencies. One
forced version: `domutils` ^4.1.2 (`pnpm-workspace.yaml` overrides), for two high advisories
published while this PR's CI ran (GHSA-42h4-gpjh-8xhf, GHSA-67qx-9g9r-35qr). It is reached only
through the emails' `html-to-text`, and the emails' tests pass with it.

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
  `lib/me-context.tsx` (`ServerDrawn`), the host layout, the four pages and `HomeScreen`,
  `PropertyListView`, `StartOptionsPanel`, `GuideBuilder`; `lib/properties-api.ts` (the shared page size)
- Part A, Propiedades' photos (FR-013): `lib/property-grid.ts` (`FIRST_SCREEN_PHOTOS`,
  `firstScreenPhotos`, `photoLoading`), `components/properties/property-card.tsx`,
  `property-list.tsx`, the Propiedades page (the device hint); `test/property-grid.test.ts`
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

| Item | Why | Simpler alternative rejected because |
|---|---|---|
| Propiedades' LCP isn't enforced in the signed-in job (its own `assertMatrix` entry), under the founder's waiver of 2026-12-22 (spec 041's Complexity Tracking), until the founder decides. It keeps CLS and accessibility; its TBT is a warning, as on the other three pages (row below). Its simulated LCP is a warning at 2.5 s. Five more runs with DevTools throttling only report their values and spread, for the founder's later choice of method (the coordinator, 2026-12-22). Inicio, «Agregar propiedad» and the guide editor have their own waiver (last row). | Drawn on the server, with its first-screen photos loading at once (FR-013), Propiedades is at 3.1–3.2 s in Lighthouse's simulation and 1.9–2.3 s with DevTools throttling. The simulation counts the page's script before its first photo, which this spec doesn't change. Loading those photos at once brings the photo 0.8–1.1 s sooner on a throttled connection but adds 0.1–0.2 s to the simulated LCP and to the first paint; the coordinator chose it on 2026-12-22. Decoding the photo in the first frame was measured and dropped (`pr042-propiedades-numbers.md` in the shared notes). The options are with the founder. | Hiding, delaying or shrinking the photo so that Lighthouse picks another element is ruled out by FR-004. Changing the method for one page, or the target, is the founder's decision, not this spec's. |
| Total blocking time is a warning in the signed-in job, under the founder's waiver of 2026-12-22 («Sí, publica con la medición como aviso», through the coordinator). `lighthouserc.json` keeps the four pages as on `main`, so their TBT, CLS and accessibility stay checked without the API. Exit: the separate work that cuts the host pages' scripts brings them under 200 ms on CI's runner. The job prints each run's CPU benchmark and costliest scripts for that work. | On CI's runner the four pages block for 201–1271 ms per run (medians 262, 858, 219 and 1010 ms), against 2–60 ms on a developer machine at the same settings. At 10× CPU locally, the same build with the server read off (loading as on `main`) blocks as much or more: Inicio 746 against 108 ms, the editor 952 against 467 ms. Single runs swing by up to 900 ms, so a 200 ms gate on the median of 3 passes or fails from run to run. | Raising the limit or changing the CPU slowdown changes the target or the method. Both are the founder's decision, and the slowdown needs the runner's benchmark first. Holding the PR until the script work lands keeps `main`'s slower pages. |
| The simulated LCP of Inicio, «Agregar propiedad» and the guide editor is a warning at 2.5 s in the signed-in job, under the founder's waiver of 2026-12-22 («Sí, publica así», through the coordinator). In its place two checks block on those pages: the heading in the HTML the server sends, signed in (FR-015), and first contentful paint ≤ 2.5 s, median of three runs (FR-003). CLS, accessibility, the runs and the 1 s server read deadline are unchanged, and `lighthouserc.json` stays as on `main`. Exit: the separate work that cuts the host pages' scripts lands, as for the TBT and Propiedades waivers. | Each page's LCP is a heading drawn on the server. Lighthouse's simulation counts a heading painted at the same microsecond as the first paint from the first paint's requests (0.9–1.2 s), and one painted even 1 µs later from everything that finished before it (FR-014). With the heading moved 1 µs in saved local loads, the editor measures 3.2–3.7 s, 2.8–2.9 s with no photos or video at all, Inicio 2.9–3.0 s and «Agregar propiedad» 2.6–2.8 s on its scripts alone. On CI the editor hit 1 µs in two of three runs. With DevTools throttling, locally, their LCP medians are 1.85, 1.84 and 2.04 s (5 runs each). | Raising the limit, dropping runs or moving the timestamp changes the target or the method, which is the founder's decision. No change to the photos passes the 1 µs case; only fewer scripts do, which is the separate work. |
