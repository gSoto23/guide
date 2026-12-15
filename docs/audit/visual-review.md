# V1 visual review

The visual review V1 of [the implementation plan](../plans/commission-network-implementation.md)
(§5, V1). Each finding is classed as *fix* (the build differs from the mockup or the style),
*founder decision* (a new conflict between them) or *accepted*.

- **Status:** the palette check is done and decided. The screenshot set of every page is next.
- **Started:** 2026-12-14, on `main` at `d901841` (after the media CSP fix, #110).

## 1. Palette check

Done before the screenshot set, as the plan asks. A private page showed the founder the current
palette and two alternatives, each with screenshots of 10 pages (host, admin and guest) at 390 and
1280 px. The screenshots came from a local demo workspace with synthetic data.

- **Contrast:** every text pair in use passes WCAG AA, in both the portal and the guide
  stylesheets.
  - The lowest are terracota on white and white on terracota, both 5.49:1.
  - Status pills run 5.59 to 8.55:1, and muted text 6.29 to 6.92:1.
  - Field borders are 4.05:1, above the 3:1 rule for components.
  - Lower ratios are on decorative marks, on large text or on the dark home sections, which pass on
    their own backgrounds.
- **Status tones:** 6 of the 11 rows of UI plan §5.3 use its four tones. The others don't:
  - success appears in terracota (guest «Aprobado» and «Confirmada», H3 «Guía publicada», H5
    «Publicada»);
  - waiting appears in info blue (H3 «Guía al N %») and in grey (guest extras «Pendiente»);
  - guest extras «Rechazado» is red, where §5.3 says neutral;
  - «Vencido» is amber in P5 and A5, and «Por pagar» is neutral where §5.3 says waiting;
  - P2 and P3 results, P5 «Corregida» and H5 «N % completa» are plain text;
  - the H8 stay view draws every extras status with the plain badge.
- **Options shown:**
  1. no change;
  2. the same tokens, with one status pill set in the four §5.3 tones, and terracota for actions
     only (023);
  3. cooler iOS system neutrals plus the unified pills. They pass AA too, but lose the warm brand
     and touch every page.
- **Founder decision, 2026-12-14: option 2.** The brand tokens stay as they are. The status pills
  move to one set in the four §5.3 tones, and every family listed above is fixed. This ships as one
  small V1 pull request, with before and after screenshots of the affected pages at 390 and 1280 px.

## 2. Findings

| ID | Page | Finding | Class | Where |
| --- | --- | --- | --- | --- |
| V1-01 | A2–A6, P1–P6 | On desktop, admin and the provider panel stay in a 480 px column. Their `<main>` is the content column itself, so the base `main` rule capped it. The admin business detail was 72 px wide (staging, 2026-12-15). | fix | `fix-v1-admin-provider-width`: admin gets the host's wide width (75rem) and the panel its normal width (52rem); a desktop-layout e2e test measures both |
| V1-02 | Portal and guide statuses | Status pills don't follow the four §5.3 tones (§1). | fix (founder decision, option 2) | the status pills pull request, next |
