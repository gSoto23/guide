# Quickstart: checking UX V2b, part 2 (036b)

Run from the repo root with the local test database (never the shared one).

1. **Fast gates**: `pnpm typecheck`, `pnpm lint`, `pnpm knip`, prettier on the branch's files, and
   the `packages/i18n` tests (the catalogs change).
2. **Unit tests for the changed areas**:
   - `packages/domain` (`benefits/hours`);
   - `packages/guest-ui`;
   - `packages/ui` (the map marks, the inline locked chip);
   - `apps/guide` (pages, router, headers, `sw-rules`, client benefits);
   - `apps/api` (benefits read service);
   - `apps/portal` (sign-in, legal header).
3. **Builds and budgets**: build the guide and run `pnpm --filter @guidesk/guide size:check`; run
   `pnpm perf:lighthouse:guide`; build the portal and run `pnpm bundle:check` in `apps/portal`.
4. **e2e**, in Linux Chromium (`scripts/e2e-linux.sh`) for every layout and text spec:
   - new: `guide-desktop`; the home in `guide-v2`;
   - `benefits-guide`, `benefits-points`, `guide-v2`, `guest-us1`, `brand-shell`, `guide-preview`;
   - `public-pages`, `provider-validate`, `a11y`, `layout-sweep`.

Expected results, by the spec:

- **The home** at 390 × 844 px shows the cover, three one-line «Llegada» rows and the top of the
  code block. Each row opens a sheet, and Esc and ✕ return focus to the row. With JavaScript off,
  each row opens the «Llegada» page (SC-006).
- **Whole text.** No value or summary is cut, hyphenated or broken mid-word at 390 and 1440 px.
  «CasaDemoCompleta» and «Check-out by 10:00» stay whole (SC-007).
- **Map buttons.** «Cómo llegar» shows three equal buttons with logo and name: Google Maps, Waze and
  Uber. Each is at least 44 px high with a spoken name, and no name is cut at 320, 375 and 1440 px. The home makes no request to Google before the sheet opens
  (AC-SEC-004).
- **Icons.** The page head and manifest point at hashed icon names, and a browser that visited
  before shows the Selva icon (SC-008, checked on staging).
- **«Beneficios».** The slider changes the list without reloading or moving the scroll, and the
  line reads «Hasta 50 km · N comercios» (SC-001). At 1440 px the list is two columns (SC-002).
- **Wording.** No Spanish guide, portal or public page says «Benefits» outside the landing, «host»
  or «email» (SC-003).
- **Landing.** At 390 px the plans are cards with no sideways scroll (SC-004).
- **axe.** No violation on changed pages at 390 and 1280 px, and the guide's size and Lighthouse
  gates pass (SC-005).

On staging, the coordinator checks the home, the sheets, «Beneficios», a business page, chat at
1440 px, the landing, sign-in, the business sign-in and a legal page opened from the guide, at 390
and 1440 px.
