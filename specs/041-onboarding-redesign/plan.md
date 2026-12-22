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

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: Next.js App Router and next-intl in `apps/portal`; no new dependencies

**Storage**: none; no migration

**Testing**: Vitest (portal unit tests rendered with `react-dom/server`), Playwright in Linux
Chromium with axe

**Constraints**: the portal's route budgets (`/es/onboarding` and `/es/start` are listed), WCAG 2.2
AA, Spanish and English

## Constitution Check

- No API, contract or data change, so no RLS or role change (Principle VI).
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
- `apps/portal/app/globals.css` (one spec 041 block at the end)
- `packages/i18n/messages/es.json`, `en.json`
