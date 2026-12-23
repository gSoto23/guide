# Tasks: Host page speed, and three small fixes from the staging check (042)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: User Story 1, the signed-in check (P1)

- [x] T001 [US1] `scripts/perf-signed-in.sh` and `scripts/perf-signed-in.mjs`: a fresh database,
  the API and the worker, synthetic accounts signed in by their emailed code, the seed's photos
  ready, then Lighthouse CI on the four pages with the host's session cookie on every request, and
  the token taken out of the reports (FR-001, FR-002)
- [x] T002 [US1] `lighthouserc.signed-in.json`: the four budgets, the median of three runs
  (FR-001, FR-003)
- [x] T003 [US1] `.github/workflows/ci.yml`: the `performance-signed-in` job, with Postgres and
  Mailpit services, throwaway keys, and Lighthouse and Chrome at fixed versions (FR-001, FR-003)
- [x] T004 [US1] `lighthouserc.json` keeps the four URLs as on `main`: TBT, CLS and accessibility
  without the API, LCP measured in the signed-in job instead (FR-003)
- [x] T005 [US1] `docs/architecture/performance.md` §6 and §6.2,
  `docs/plans/commission-network-implementation.md` §2.5 and spec 041's Complexity Tracking: the
  exception ends where a page passes, with the job's real duration (FR-003). The job took
  6 min 13 s on CI, of which 2.2 min was the DevTools report.

## Phase 2: User Story 1, the four pages under 2.5 s (P1)

- [x] T006 [US1] `apps/portal/lib/server-read.ts`: `/me` and each page's first read on the server,
  from the configured address, GET only on fixed paths with UUID ids, only the session cookie, no
  redirects, `no-store`, one 1 s deadline, `null` on anything but a 200 with JSON (FR-006)
- [x] T007 [US1] `lib/use-server-read.ts` and `lib/me-context.tsx` (`initialMe`): the browser
  takes the server's data once, only for the workspace it was read for (FR-007)
- [x] T008 [US1] The four pages read on the server, and `HomeScreen`, `PropertyListView`,
  `StartOptionsPanel` and `GuideBuilder` start from that read (FR-006)
- [x] T009 [US1] `lib/full-load.ts` in the sign-out buttons, the admin and business gates,
  `lib/use-me.ts`, `lib/me-context.tsx` and account settings; `router.refresh()` in the workspace
  switcher; `components/shell/history-reload.tsx` in the host layout (FR-008)
- [x] T010 [US1] `lib/i18n/areas.ts` and `components/area-messages.tsx` in the seven area layouts
  (FR-005)
- [x] T011 [US1] Propiedades: at most three ideas that make the page faster for a person, each
  measured; the numbers go to the coordinator if none reaches 2.5 s (FR-004)

## Phase 3: User Story 1, tests (P1)

- [x] T012 [P] [US1] `apps/portal/test/server-read.test.ts`: the address, the cookie, the paths,
  the deadline, and every answer that falls back (FR-006)
- [x] T013 [P] [US1] `apps/portal/test/area-messages.test.ts`: each area sends every namespace its
  pages use, and each message exists in Spanish and English (FR-005)
- [x] T014 [P] [US1] `apps/api/test/integration/session-renewal.test.ts`: `/api/v1/me` renews a
  session in the database and sets no cookie; the old cookie still works (FR-009)
- [x] T015 [US1] `e2e/specs/host-server-read.spec.ts`: the pages' HTML as an owner and as
  «Invitado» (no lockbox code, Wi-Fi password, stay link, or money for «Invitado»); signing out and
  Back, another account on the same browser, and a workspace switch then Back (FR-006, FR-008)

## Phase 4: User Story 2, the example guide's language (P2)

- [x] T016 [US2] `apps/guide/src/client/guide.ts` and `src/handler.tsx`: `lang=es|en` on a stay
  link and a house link; anything else is ignored (FR-011)
- [x] T017 [US2] `apps/portal/lib/public/settings.ts` and the public home: the example link
  carries the page's language (FR-011)
- [x] T018 [US2] `apps/guide/test/router.test.ts`: an invalid value behaves exactly as no value on
  both routes, and the link's language does not replace a guest's own choice (FR-011)
- [x] T019 [US2] `e2e/specs/guest-us2.spec.ts`: the stay link with `?lang`, then the guest's own
  switch kept (FR-011)

## Phase 5: User Story 3 and Part D (P2)

- [x] T020 [US3] `components/shell/side-nav-scroll.tsx` in the host, admin and business sidebars
  (FR-010)
- [x] T021 `lib/calendar.ts`: remove the old shared filter key, with its test (FR-012)

## Phase 6: Polish

- [x] T022 Spec 041's T018 checked and its follow-ups moved here
- [x] T023 Lint, types, knip, Prettier and the portal's route budgets
- [x] T024 The manual's text from `claude/qa-manual-batch-3` merged into this branch; any text this
  work changes is reported to the coordinator, and the five changes it approved are applied
- [x] T025 Screenshots of everything a person sees change, to the coordinator before the PR
- [x] T026 The auditor's design review: signing in by code or passkey is a full page load; the
  server's data is kept for the same user in the same workspace; the cookie is read only under the
  name the API uses there, with a token's characters and length; nothing fully prefetches a page
  (a guard test); the signed-in job sends the cookie straight to the API and takes the token out of
  its reports; the portal's API reads and the WAF block the production launch (implementation plan
  §9); e2e: an «Invitado» signing in after the owner of the same workspace, and the navigation
  payload; the root layout's files in the messages walk; only the header and the four pages draw
  the account before the page is ready, with a test that lists them (FR-005 to FR-008)
- [x] T027 Propiedades stays visible without failing the job: its simulated LCP as a warning at
  2.5 s, and five report-only runs with DevTools throttling in `scripts/perf-signed-in.mjs`,
  dropped if they add more than about 3 minutes. The session cookie goes in the browser's cookie
  jar (`scripts/perf-signed-in-cookie.cjs`), so the page's own `/api/*` calls are signed in too.
  The PR's CI values and their spread go to the coordinator (FR-003): 1.85, 2.15, 2.17, 2.18 and
  2.20 s; median 2.17 s, spread 0.34 s.
- [x] T028 [US1] Propiedades' first-screen photos load at once, the first at high priority, the
  rest lazy: 2 on a phone, 4 on a computer, by the device the browser reports
  (`lib/property-grid.ts`, `property-card.tsx`, `property-list.tsx`, the page), with a unit test
  for the count, a long list and a house without a photo. Measured on the branch's own build with
  both methods, 5 runs each, against the same build with lazy photos (FR-013)
- [x] T029 [US1] Total blocking time is a warning in `lighthouserc.signed-in.json` under the
  founder's waiver, the four pages stay in `lighthouserc.json` as on `main`, and
  `scripts/perf-signed-in.mjs` prints each run's CPU benchmark, long tasks and costliest scripts,
  report-only (FR-003)
- [x] T030 [US1] The guide editor's block thumbnails load lazily at low priority
  (`components/guide/builder/block-list.tsx`), with a unit test in `test/guide-builder.test.ts`,
  and each run's line also prints the LCP element, its µs after the first paint, the server's
  answer time and whether the page arrived drawn on the server (FR-003, FR-014). Lighthouse's
  saved artifacts of the editor were scored as they are and with the LCP moved 1 µs later, before
  and after the change; the four values go to the coordinator
- [x] T031 [US1] Under the founder's waiver of 2026-12-22, the simulated LCP of Inicio, «Agregar
  propiedad» and the guide editor is a warning in `lighthouserc.signed-in.json`, and two checks
  block there instead: FCP ≤ 2.5 s (median of three runs), and each page's heading in the HTML the
  server sends, signed in, fetched by `scripts/perf-signed-in-cookie.cjs` before that page's runs
  and checked by `scripts/perf-signed-in.mjs` (FR-003, FR-015). Shown locally: the job fails with
  the server read pointed at a port that never answers, and passes on the normal build; the
  thumbnail change was measured with DevTools throttling too (Inicio, «Agregar propiedad» and the
  editor: medians 1.85, 1.84 and 2.04 s, 5 runs each)
- [x] T032 [US1] No style attribute in the four pages' server HTML (FR-016): «Próximos 14 días»
  places its days and bars with classes and the grid's row packing
  (`components/home/home-stays.tsx`, `lib/home.ts`, `app/globals.css`), and the editor's media
  fit their card by a rule (`components/guide/item-card.tsx`), with unit tests in
  `test/home-screen.test.ts` and `test/guide-builder.test.ts`, the e2e spec
  `e2e/specs/host-server-styles.spec.ts`, and a style check in the signed-in job
  (`scripts/perf-signed-in-cookie.cjs`, `scripts/perf-signed-in.mjs`). The e2e spec fails on
  `main`'s components (17 style attributes on Inicio) and passes with the change. The text editor
  adds no `<style>` element of its own, which the CSP refused on every load: TipTap's base rules
  are in the stylesheet (`components/guide/text-item-editor.tsx`)
