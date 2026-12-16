# Implementation Plan: UX V2b, part 1: the calendar, long forms and portal details (036a)

**Branch**: `036a-ux-v2b-portal` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/036a-ux-v2b-portal/spec.md` (packages 6 and 7 and the
portal items of package 10 of the UX review of 2026-12-15; the founder's month bar and V2b-«Hoy»).

## Summary

036a is portal-only: CSS in the shared stylesheet, a few small components, and the pages that use
them. The API only changes one import: the User-Agent helper moves into `packages/domain` so the
portal can name a session's device in Spanish.

- **Calendar** (R1–R3): the timeline's day columns become flexible from 1280 px (house column 10rem,
  days `minmax(1.5rem, 1fr)`); below that it scrolls in its own box with a sticky house column.
  Day headers get the weekday initial, weekend shading and a today mark. Bars and chips keep one
  line with «…» and show a CSS tooltip with the full details on hover and focus; a legend explains
  the marks. A new `MonthBar` holds icon chevrons, a month slot sized by stacking every month label
  of the year in one grid cell (no measuring), and a «Hoy» link that keeps its slot. On phone the
  agenda lists arrivals and departures only, opens scrolled to today, and moves the filters into a
  «Filtros» sheet; marks become text chips.
- **Ajustes** (R4): /settings becomes `SettingsIndex` (rows with a description); Asistente, Plan and
  Equipo get their own pages next to Cuenta and Seguridad, sharing a settings layout that shows the
  list as a sidebar from 1024 px. The three anchor redirects are deleted and in-app links updated;
  the index forwards old `#asistente`, `#plan` and `#equipo` links.
- **Long forms** (R5): a `SaveBar` (sticky to the viewport bottom, above the phone tab bar) on
  «Datos» and «Asistente». «Datos» sections become `FormSection` blocks: title and description on
  the left from 1024 px, fields in a white card on phone.
- **Guide editor** (R6): `MediaUploadButton` stops wrapping its button in `span.file-buttons`; the
  input is absolutely positioned and the error moves under the row. «Agregar al bloque» is a grid;
  the text toolbar scrolls sideways on phone with a fade.
- **Property summary** (R7): the header comes before the cover in the DOM; the cover's description,
  change and remove controls move into a sheet; the setup checklist collapses to «N de 4 listos».
- **Portal details** (R8): container queries stack label and value lists in narrow asides;
  `.link-row` gives stand-alone links a 44 px target; Seguridad names devices through the shared
  parser and shows last-active times; /properties/new recommends «A mano» on phone; the admin
  passkey prompt gets a filled button and loses the duplicate title; the admin business form gets
  field widths and the shared hint style.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**: Next.js 16 with next-intl (portal); NestJS 12 (API, one import moves). No
new dependency.

**Storage**: PostgreSQL 16; **no migration**. Session last-active is the auth session's existing
`updated_at`; passkeys already carry `created_at`.

**Testing**:
- Vitest: `packages/domain` (device parts from a User-Agent), portal (`lib/calendar` agenda with
  arrivals and departures only and the whole-month stay; month labels; settings sections by role;
  the device label formatter; the start-option recommendation by width).
- Playwright e2e with axe: a new `calendar.spec.ts` (desktop fit, ellipsis and tooltip, legend, the
  month bar's arrows not moving between months in es and en, «Hoy», phone list, «Filtros» sheet);
  `settings.spec.ts` and the specs that open `#asistente` updated to the pages; `house-data`,
  `photos` (cover sheet), `guide-us1` (the add grid), `step-up`/`admin-access` (the passkey button
  role), `layout-sweep` with /properties/new and /admin/businesses/new added.
- The portal bundle budget. No prompt or eval change, so no paid eval run.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guide, API and worker monorepo)

**Performance Goals**: the calendar renders one month (tens of stays) as today; the month slot and
tooltips are CSS; the phone scroll to today is one `scrollIntoView` after the first render.

**Constraints**: portal routes at most 175 KB first-load JS; WCAG 2.2 AA; one filled button per
screen (spec 035 R1); the layout sweep's rules.

**Scale/Scope**: about 20 portal components, the shared stylesheet, one domain helper, the es and en
catalogs.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from the approved packages and the founder's month-bar decision and V2b-«Hoy»; no `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration; the guest guide is not touched | [x] |
| III. Guest Trust and Human-in-the-Loop | No agent or guest-facing change | [x] |
| IV. Channel-Agnostic Core | The User-Agent parser moves to `packages/domain`; no provider is touched | [x] |
| V. Test-First and Eval-Driven | Domain and component tests before the code; e2e for each story; no prompt change | [x] |
| VI. Security and Privacy | Sessions stay the caller's own; step-up unchanged; section pages keep today's role checks | [x] |
| VII. Simplicity | Replaced code deleted: the settings cards layout and its CSS, the three anchor redirects, `span.file-buttons` around upload buttons, the agenda's «En curso» rows and `calendar.continues`; knip green | [x] |
| VIII. Observability | No change | [x] |
| IX. International | Every new string in es and en; month and weekday names from `Intl` | [x] |
| Performance | Bundle budget kept; no new client library | [x] |

## Performance Budget

New client code is small: `MonthBar` (state already in the calendar), the «Filtros» sheet (the
existing `Modal`), the settings sidebar (a server-rendered list marked from the path), `SaveBar`
(markup only). No route may pass 175 KB first-load JS; `pnpm bundle:check` runs after the build.

## Project Structure

### Documentation (this feature)

```text
specs/036a-ux-v2b-portal/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R8
├── data-model.md        # no migration; the phone calendar entry and the settings section
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/portal/app/globals.css                                   # calendar, settings, save bar, form sections, editor grid, details
apps/portal/components/calendar/{calendar-view,month-bar (new),calendar-legend (new),calendar-filters (new)}.tsx
apps/portal/lib/calendar.ts                                   # agenda: arrivals and departures; month labels
apps/portal/app/[locale]/(app)/settings/{page,layout (new),assistant (new),plan (new),members (new),account,security}/…
apps/portal/components/settings/{settings-view → settings-index,settings-sidebar (new),assistant-settings-card,…}.tsx
apps/portal/lib/redirects.ts                                  # the three anchor redirects removed
apps/portal/components/{save-bar,form-section}.tsx (new)
apps/portal/components/properties/{house-data-form,property-facts,property-cover,setup-steps,start-options,property-summary-cards}.tsx
apps/portal/components/guide/{media-upload,builder/add-to-block,builder/block-editor,text-item-editor}.tsx
apps/portal/components/{security-settings,step-up-dialog,admin/admin-gate,admin/business-form,extras/channel-settings-card}.tsx
apps/api/src/auth/user-agent.ts → packages/domain/src/auth/device.ts
packages/i18n/messages/{es,en}.json
e2e/specs/{calendar (new),settings,house-data,photos,guide-us1,step-up,layout-sweep,…}.spec.ts
```

**Structure Decision**: the existing monorepo layout; no new package.

## Complexity Tracking

No constitution violation to justify.
