# Implementation Plan: Light Theme Only (Remove Dark Mode)

**Branch**: `024-remove-dark-mode` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

## Summary

Delete the dark token blocks and dark-only rules from the portal, guide, and chat stylesheets,
declare every app light only, keep one theme color per app, and drop the dark logo source. CSS and
markup only: no API, contract, database, or script change.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16 (portal), server-rendered TSX (guide), CSS
**Testing**: Vitest (unit), Playwright (e2e, mobile-chromium), axe, Lighthouse CI
**Constraints**: CSP without inline styles; portal route budget 175 KB; guide 15/150/30 KB; WCAG 2.2 AA

## Constitution Check

- Accessibility: the light palette is already AA-checked (docs/brand/build/tokens.py); removing the
  dark palette removes a set of pairs to keep accessible.
- Performance: less CSS on every route; no new JavaScript.
- Security: no inline styles; the meta tags are static markup.

## Changes

1. `apps/portal/app/globals.css`: `color-scheme: only light`; delete the dark `:root` block and the
   dark dropdown chevron; update the comments.
2. `apps/portal/app/[locale]/layout.tsx`: viewport `colorScheme: "only light"` and `themeColor`
   white.
3. `apps/portal/components/brand-logo.tsx`: an `<img>` of the full-color logo, no `<picture>` dark
   source; delete `apps/portal/public/brand/guidesk-logo-dark.svg` (unused by the apps; the brand kit
   keeps its copy).
4. `apps/guide/styles/guide.css` and `chat.css`: `color-scheme: only light`; delete the dark blocks.
5. `apps/guide/src/components/layout.tsx`: one theme color (#F5F4F2) and a `color-scheme` meta.
6. `e2e/specs/brand-shell.spec.ts`: check sign-in in light, and that dark appearance still renders
   the light design (white body, full-color logo).
7. Docs: `docs/ux/design-system.md` (light only, decision 2026-12-07) and `docs/brand/README.md`
   (dark colors kept for hand-made dark backgrounds only).
