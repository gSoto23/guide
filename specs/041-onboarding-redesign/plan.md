# Implementation Plan: Onboarding in its own frame, and accounts with no workspace (041)

**Branch**: `041-onboarding-redesign` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

Onboarding moves from the `(app)` route group, which wraps every page in the portal shell, to its
own `(onboarding)` group at the same address. Its layout loads `/me` once and draws the sign-in
page's split frame on the server, with «Lo que sigue» in the white panel. The form's cards are
radios under the whole card. A pure function builds the request body from the answers.

For Part B, `/me` loading gets a failed state, and one client gate in the `(app)` layout stands in
for the page: the empty state when the account has no workspace and the page needs one, or a retry
when `/me` failed. The shell frame is marked `data-workspace="none"`, and CSS swaps the full menu
lists for a server-rendered list of «Mi cuenta» and «Seguridad». The switcher and the sidebar's
account row hide themselves. `/start` and onboarding share one rule for where an account with no
workspace goes. The workspace switcher's creation form becomes a component that the empty state
reuses.

Part C fixes the staging check's findings where they live. The sidebar's foot becomes sticky in
the shared CSS, so the admin, host and business frames all keep «Cerrar sesión» in sight; the host
and business frames gain the foot. The business panel's sign-out moves out of the business menu
into one component used by the foot and a phone account menu. The calendar keys its saved filters
by workspace and drops a house filter the API does not return. Two texts the API writes change:
the stay message's placeholder for a locked field (domain `lockedFieldPlaceholder`) and a house's
place, now from one domain `placeLine` that names each place once. The rest is CSS and markup.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: Next.js App Router and next-intl in `apps/portal`; no new dependencies

**Storage**: none; no migration

**Testing**: Vitest (portal unit tests rendered with `react-dom/server`), Playwright in Linux
Chromium with axe

**Constraints**: the portal's route budgets (`/es/onboarding` and `/es/start` are listed), WCAG 2.2
AA, Spanish and English

## Constitution Check

- No contract or data change, so no RLS or role change (Principle VI). Part C changes two texts
  the API writes (the stay message's locked-field placeholder and a house's place line), with the
  same fields and types; it adds no route, permission or guest data.
- Replaced code is deleted in the same change: the old onboarding route, the switcher's own
  creation form, the «Sin espacio de trabajo: crea uno» text, «No uso ninguno» and «Elige una
  opción» (Principle VII).
- No third-party exceptions are added.

## Files

- `apps/portal/app/[locale]/(onboarding)/layout.tsx`, `onboarding/page.tsx` (moved)
- `apps/portal/components/onboarding/onboarding-shell.tsx`, `onboarding-form.tsx` (moved)
- `apps/portal/lib/onboarding.ts`, `lib/no-workspace.ts`, `lib/me-context.tsx`
- `apps/portal/components/shell/workspace-gate.tsx`, `create-workspace-form.tsx`
- `apps/portal/components/app-header.tsx`, `shell/shell-account.tsx`, `shell/nav-link.tsx`,
  `start-redirect.tsx`, `workspace-switcher.tsx`, `app/[locale]/(app)/layout.tsx`
- `apps/portal/app/globals.css` (one spec 041 block at the end; Part C edits the rules it fixes)
- `packages/i18n/messages/es.json`, `en.json`
- Part C: `apps/portal/components/provider/provider-sign-out.tsx` (new), `provider-shell.tsx`,
  `business-switcher.tsx`, `welcome.tsx`, `destinations.ts`, `bookings-panel.tsx`,
  `purchases-page.tsx`; `components/calendar/calendar-view.tsx`, `lib/calendar.ts`;
  `components/properties/property-tabs.tsx`; `packages/domain/src/guest/messages.ts`,
  `packages/domain/src/properties/cr-divisions.ts`; `apps/api/src/share/stay-messages.service.ts`,
  `apps/api/src/properties/property-mapper.ts`, `apps/api/src/guest/guest-guide.builder.ts`
- Lighthouse: `lighthouserc.json`, `docs/architecture/performance.md` §6.2,
  `docs/plans/commission-network-implementation.md` §2.5

## Complexity Tracking

| Item | Why | Simpler alternative rejected because |
|---|---|---|
| Waiver of audit item G-13 (LCP ≤ 2.5 s) on four Lighthouse URLs: `/es/home`, `/es/properties`, `/es/properties/new` and a house's `/guide`. They keep CLS, TBT and accessibility; the other seven URLs keep every check. Waived by the founder on 2026-12-22 (below). | CI's Lighthouse job runs no API, so on these pages it can only score what shows when the account fails to load. Before this spec that was the shell's first paint, about 1.2 s; now it is FR-015's retry message, about 3.0–3.5 s. Signed in, with the API, the real pages take 3.0–3.5 s on `main` and on this spec alike (performance.md §6.2). | Showing the retry above the page instead of in its place still made it the LCP, at 3.1–3.3 s. A stub that answers only `/me` made each page's own error or the workspace name the LCP, at 3.0–3.4 s. A stub that holds `/me` open keeps the number green but measures nothing a host sees. Raising the budget is the founder's call, and the target stays. |

**Spec 042 measures the four pages signed in.** In their own CI job, Inicio, Nueva propiedad and
the guide editor must arrive with their heading in the server's HTML and have their first paint
within 2.5 s. Their simulated LCP is a warning under the founder's waiver of 2026-12-22 (spec
042's Complexity Tracking), until the work that cuts the host pages' scripts lands. Propiedades
keeps this waiver until the founder decides (performance.md §6.2). `lighthouserc.json` keeps the four pages
as here, so their TBT stays checked without the API; signed in it is a warning (spec 042's
Complexity Tracking).

**The founder's waiver, 2026-12-22, through the coordinator.** The question was «¿Publico ahora con
la excepción temporal de velocidad para esas cuatro páginas, o prefieres arreglar primero la
velocidad?», and the founder answered «Sí, publica». The founder had been told four things:
- the exception is temporary;
- it covers only Inicio, Propiedades, Nueva propiedad and the guide editor;
- those pages take 3.0–3.5 s signed in, on `main` too;
- the 2.5 s target does not change, and the next work is to measure them signed in and make them
  faster.

The follow-up has an owner: the implementer, scheduled by the coordinator. It adds a Lighthouse
run in CI, signed in against a seeded API, with LCP checked at 2.5 s, and brings these four pages
under 2.5 s. Any change to the target is the founder's decision. See the implementation plan,
§2.5.
