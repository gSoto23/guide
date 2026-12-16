# Implementation Plan: UX V2b, part 2: the guest guide and public pages (036b)

**Branch**: `036b-ux-v2b-guide` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/036b-ux-v2b-guide/spec.md` (decisions 3, 4 and 6,
packages 8 to 10 of the UX review of 2026-12-15, V2b-1 and V2b-2, and the founder's guide home
decisions GH-1 to GH-6; V2b-3 pending, option A built).

## Summary

Most of 036b is in the guest guide: the shared guest UI package (`packages/guest-ui`, used by the
guide and by the host's preview), the guide app (`apps/guide`) and its one stylesheet. The API
gains additive response fields only. The public pages are in the portal.

- **The guide home** (R1, R2): under the cover, one «Llegada» `<details>` block with up to three
  one-line rows (Check-in, Wi-Fi, Cómo llegar). Each row is a link to a new «Llegada» page that
  the script turns into the existing sheet. The «Cómo llegar» sheet holds the address, the map
  (its frame added only when the sheet opens) and the map buttons. Beside it from 1024 px, and
  under it on phones, sits the green code block now shared with «Beneficios» (`BenefitsCodeCard`
  and `Sheet` move into `guest-ui`). The two tall cards, `BenefitsHomeCard` and the `.arrival`
  grid are deleted.
- **Whole text** (R3): `overflow-wrap: anywhere` gives way to `break-word` with `min-width: 0`.
  `anywhere` let flex rows squeeze «CasaDemoCompleta» to a sliver. «Copiar» becomes an
  icon-only button, and hyphenated words are kept whole by the existing `wholeWords` helper.
- **Map buttons and icons** (R4, R5): `MapLinks` draws the Google Maps and Waze marks from the
  founder's files (V2b-3 A) and «Uber» as text until Uber approves. The guide's icons get hashed
  names under `/assets/`, the fixed `/icons/` names stay for old manifests with a short cache, and
  the service worker moves to v5.
- **Distance and categories** (R6): the five stops are links under a native range input that the
  script reveals. Changes fetch the same route with `part=list`, which returns only the list
  section, and swap it in. The count is the sum of `groups[].total`, so no API change is needed.
- **The guide on desktop** (R7): from 64rem, a top navigation in the bar (the tab bar hides), a
  72rem content column, two-column lists, a two-column business page with a sticky discount card,
  chat as a non-modal side panel, gallery arrows, and image widths from the stored variant sizes.
- **Copy and no-stay cases** (R8): the preview note only in the preview, an inline locked chip,
  the business address lines and grouped hours with the next change, «SOS», «Beneficios»,
  «anfitrión» and «correo», «Canjear puntos» hidden without a stay, and «Ver comercios con
  descuento ›» after «Recomendaciones locales».
- **Public pages** (R9): plan cards on phones, the hero without its full-screen minimum, the
  business sign-in's own side text and V2b-1 line, an enabled «Enviarme un código» with an inline
  error, «Para comercios» in the footer, a plain header on legal pages opened from the guide, and
  legal pages at 68ch with a sticky table of contents.
- **Accessibility details** (R10): «Saltar al contenido», the language button's expanded state,
  `scroll-padding-top`, the page title in sub-page bars, and whole-card extras.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**:
- The guide: server-rendered JSX (React `renderToString`) with one IIFE page script built by esbuild.
- The portal: Next.js 16 with next-intl.
- The API: NestJS 12.

No new dependency.

**Storage**: PostgreSQL 16; **no migration**. Image variant widths, business hours, the address
fields and the district are already stored.

**Testing**:
- Vitest:
  - `packages/domain`: the hours summary and next change.
  - `packages/guest-ui`: «Llegada» rows and summaries, the shared code card, `MapLinks`, the inline
    locked chip, whole words.
  - `apps/guide`: pages, `part=list`, `benefitsViewOf`, the manifest and icon names, headers,
    `sw-rules`.
  - `apps/api`: the benefits read service's new fields.
  - The portal: sign-in validation, the legal header variant.
- Playwright e2e with axe:
  - `guide-v2.spec.ts`, its home test rewritten (Llegada, the sheets, whole text, the logos, the
    no-JS page), so no new house setup; the code block in `benefits-guide.spec.ts`;
  - `benefits-guide.spec.ts` (the slider and in-page filters);
  - a new `guide-desktop.spec.ts` (top bar, columns, chat panel, gallery);
  - `guide-v2`, `benefits-points`, `public-pages`, `provider-validate`, `brand-shell`, `a11y` and
    `guide-preview` updated;
  - `layout-sweep.spec.ts` extended to the guest guide and the public pages.
- The guide's size gate and Lighthouse (`lighthouserc.guide.json`); the portal bundle budget. No
  prompt or eval change, so no paid eval run.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guide, API and worker monorepo)

**Performance Goals**:
- The home's LCP is no worse than today; the map frame leaves the first screen.
- A filter change shows the new list in under 1 s on a normal connection.
- No layout shift from the new parts (CLS ≤ 0.1).

**Constraints**:
- guide.js ≤ 15 KB gzip (about 11.4 KB today), and each measured page ≤ 150 KB.
- Chat ≤ 30 KB; portal routes ≤ 175 KB.
- CSP `script-src 'self'` with no inline script; WCAG 2.2 AA; the guide works without JavaScript.

**Scale/Scope**:
- About 15 guest components and the guide stylesheet.
- 4 guide routes: the list part and the «Llegada» page are new, home and Benefits change.
- 3 API response fields.
- About 8 portal files, and the guest and portal catalogs.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from the approved packages and decisions, V2b-1/V2b-2 confirmed, GH-1 to GH-6 founder-confirmed; V2b-3 pending, but option A is built and B or C are a file swap | [x] |
| II. Official Channels and Optional Guide | No platform integration; nothing about access to the house depends on «Beneficios», the sheets or the layout; the guide works without JavaScript | [x] |
| III. Guest Trust and Human-in-the-Loop | The chat's content and rules are unchanged; only where its panel opens changes | [x] |
| IV. Channel-Agnostic Core | The hours summary is a domain helper; the map providers stay links | [x] |
| V. Test-First and Eval-Driven | Domain and component tests first; e2e per story; no prompt change | [x] |
| VI. Security and Privacy | The list part and the «Llegada» page reuse the home's link, session and reveal checks; summaries never carry a code or the Wi-Fi password; the map frame loads only on demand | [x] |
| VII. Simplicity | Replaced code deleted: `BenefitsHomeCard`, the `.arrival` grid, `MapPills` and the pill CSS, the guide's `Sheet` copy, the out-of-stay script, the chip-only distance nav; knip green | [x] |
| VIII. Observability | No change | [x] |
| IX. International | Every new string in es and en; «Beneficios», «anfitrión», «correo» | [x] |
| Third-party exceptions | ADR-0011 amended for the Google Maps and Waze marks (and Uber's once approved); logo files hosted by Guidesk | [x] |
| Performance | guide.js stays ≤ 15 KB gzip (R11 measures each story); Lighthouse gates kept | [x] |

## Performance Budget

New script, estimated in gzip bytes against about 3.6 KB of headroom:
- the slider and the list swap, about 1.1 KB;
- chat as a side panel, about 0.3 KB;
- gallery arrows, about 0.3 KB;
- the map frame added on open, about 0.2 KB;
- the language button state and the chip fade, about 0.2 KB;
- minus the out-of-stay code.

The Llegada sheets reuse `wireSheets`. If a story pushes guide.js past 14.5 KB, the Benefits
filter code moves into its own script, loaded only by «Beneficios», like chat. The size gate runs
after each story (R11).

## Project Structure

### Documentation (this feature)

```text
specs/036b-ux-v2b-guide/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R11
├── data-model.md        # no migration; the additive response fields and the list part
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/guest-ui/src/components/{home,arrival (new),sheet (new),benefits,content,map-links (new)}.tsx
packages/guest-ui/src/{pages,frame}.tsx
packages/guest-ui/styles/guide.css
packages/ui/src/guide-renderer/guide-document.tsx              # the inline locked chip and its note
packages/ui/assets/maps/{google-maps,waze}.svg (from the founder, V2b-3)
packages/domain/src/benefits/hours.ts                         # summary by matching days, next change
packages/contracts/src/{benefits,guest}.ts                    # additive fields
apps/api/src/benefits/benefits-read.service.ts                # address lines, hours summary, photo variants
apps/api/src/guest/…                                          # guest photo variant widths
apps/guide/src/{handler.tsx,assets.ts,headers.ts}             # part=list, the Llegada page, hashed icons
apps/guide/src/pages/{guide-pages,benefits-pages,extras-pages}.tsx
apps/guide/src/client/{guide,benefits,chat,sw,sw-rules}.ts
apps/guide/styles/chat.css
apps/guide/scripts/build-assets.ts                            # hashed icons
apps/guide/src/fixtures/guide.ts                              # size gate and Lighthouse fixtures
apps/portal/components/guide/preview/guest-frame.tsx          # sheets in the preview
apps/portal/lib/guide/preview-target.ts
apps/portal/components/public/{home-sections,public-shell,legal-document}.tsx
apps/portal/app/[locale]/(public)/{privacy,terms}/page.tsx
apps/portal/app/[locale]/(auth)/{layout,sign-in/page,provider/sign-in/page}.tsx
apps/portal/components/sign-in-form.tsx
apps/portal/app/globals.css
packages/i18n/messages/{guest.es,guest.en,es,en}.json, packages/i18n/public/{es,en}.json
docs/architecture/adr/0011-google-maps-recorded-third-party-exception.md
e2e/specs/{guide-home (new),guide-desktop (new),benefits-guide,guide-v2,benefits-points,public-pages,provider-validate,brand-shell,a11y,guide-preview,layout-sweep}.spec.ts
lighthouserc.guide.json
```

**Structure Decision**: the existing monorepo layout; no new package.

## Complexity Tracking

No constitution violation to justify.
