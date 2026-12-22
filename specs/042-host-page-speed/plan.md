# Implementation Plan: Host page speed, and three small fixes from the staging check (042)

**Branch**: `042-host-page-speed` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

Part A first measures. `scripts/perf-signed-in.sh` migrates a fresh database, starts the API and
the worker, and runs `scripts/perf-signed-in.mjs`. That script signs in synthetic accounts by
their emailed code (Mailpit), makes one the master administrator, seeds a synthetic host, waits for
the seeded photos, and runs Lighthouse CI with `lighthouserc.signed-in.json` on the four pages.
Lighthouse opens each page in a fresh browser and cannot sign in, so the portal is built with
`API_PROXY_URL` pointing at a small relay in the script. The relay adds the host's session cookie
and forwards to the API. CI runs this as its own job with Postgres and Mailpit services.

The fix for the four pages follows the coordinator's choice from the speed note of 2026-12-22
(`pr042-speed-note.md` in the shared notes). The recommended option draws each page's first data
on the server with the request's own cookie, `cache: "no-store"`, and nothing kept between
requests, and sends each area only its own message namespaces.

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
- Part A's fix, if the server draws the data, forwards only the incoming request's own cookie to
  the API and stores nothing; this is a new pattern, flagged for the auditor (Principle VI).
- Replaced code is deleted in the same change, and the old calendar key with it (Principle VII).
- No third-party exceptions are added.

## Files

- Part A: `scripts/perf-signed-in.sh`, `scripts/perf-signed-in.mjs`, `lighthouserc.signed-in.json`,
  `.github/workflows/ci.yml` (performance job), `lighthouserc.json`,
  `docs/architecture/performance.md` §6.2, `docs/plans/commission-network-implementation.md` §2.5;
  the fix's files follow the coordinator's choice
- Part B: `apps/guide/src/client/guide.ts`, `apps/guide/src/handler.tsx`,
  `apps/portal/lib/public/settings.ts`, `apps/portal/app/[locale]/(public)/page.tsx`
- Part C: `apps/portal/components/shell/side-nav-scroll.tsx` (new), `components/app-header.tsx`,
  `components/admin/admin-frame.tsx`, `components/provider/provider-shell.tsx`
- Part D: `apps/portal/lib/calendar.ts`
- Spec 041: `tasks.md` (T018 and the follow-ups)

## Complexity Tracking

None yet. Spec 041's waiver of G-13 on the four pages ends with this spec (FR-003).
