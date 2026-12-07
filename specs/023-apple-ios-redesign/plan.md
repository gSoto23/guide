# Implementation Plan: Apple and iOS Style Redesign

**Branch**: `023-apple-ios-redesign` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

## Summary

Restyle the guest guide, the in-guide chat, the public home, and the host shell to the approved
Apple and iOS proposal. Server-rendered markup and CSS carry the design; the existing guide page
script gains small enhancements (sheets, swipe to close); the compact header is CSS only; the chat
script rebuilds
its markup. No API, contract, or database change. One new optional stage setting
(`GUIDESK_DEMO_GUIDE_URL`).

## Technical Context

- **Guide** (`apps/guide`): React server rendering to static HTML, one page script
  (`src/client/guide.ts`, ≤ 15 KB gzip), the chat loaded on demand (`src/client/chat.ts` +
  `styles/chat.css`, ≤ 30 KB), CSS in `styles/guide.css`. The CSP forbids inline styles and scripts.
- **Portal** (`apps/portal`): Next.js 16, next-intl; public pages in `app/[locale]/(public)` with
  texts in `packages/i18n/public/*.json`; the signed-in shell in `components/app-header.tsx`; all
  styles in `app/globals.css` (no inline styles, CSP nonce for scripts).
- **Icons**: `@guidesk/ui` line icons (24 px grid, stroke 2), drawn thinner (1.75) by CSS.
- **Constraints**: WCAG 2.2 AA light and dark; no third-party assets; budgets in NFR-002/003;
  Lighthouse LCP ≤ 2.5 s on `/es` (text LCP).

## Design Decisions

1. **Tokens.** Guide and portal keep the brand colors (terracota for actions, carbón text, white and
   piedra backgrounds, warm dark mode). New neutral roles: `--fill` (current and pressed items),
   `--separator` (hairlines), `--glass` (translucent bars). Type scale per FR-001.
2. **Guide header.** Sticky, translucent (`backdrop-filter`, solid fallback). The home hero holds the
   large title; a scroll-driven CSS animation (`animation-timeline: scroll(root)`, inside
   `@supports`) fades the name into the bar and turns the bar from clear to glass over the hero, so
   no script observes the title and nothing flickers; browsers without it show the name always. Inner pages show "‹ Home" in the bar and a large title in the content.
3. **Language menu.** `<button popovertarget>` + `<div popover>` listing languages (no script
   needed). Links keep `data-switch-locale` so the script still writes the cookie.
4. **Tab bar.** A `<nav class="tabbar">` at the end of `body`: links for Home, Extras, Explore and
   the existing `#ask` button (hidden until the script runs). Fixed at the bottom under 48rem,
   floating and centered from 48rem.
5. **Sheets.** Server-rendered `<dialog class="sheet">` blocks for Wi-Fi (the Wi-Fi section's items
   and the copy button) and directions (map app links). Triggers are links with `data-sheet`; the
   script calls `showModal()` and handles backdrop taps and a downward swipe on the grabber area.
6. **Quick actions.** Derived on the server from sections: Wi-Fi, arrival, directions (address),
   checkout, then house rules; up to four; hidden when fewer than two.
7. **Chat.** Same data flow and endpoints; new markup: grabber, header (ⓘ, title and property,
   close), one-line welcome, collapsible details, bubbles (who labels visually hidden except host
   names), dots indicator, chip row above the form, a one-row textarea that grows to five rows, an
   inner send button with an arrow icon, and a counter shown from 1,800 characters.
8. **Public home.** New section components in `components/public/home-sections.tsx`; plans keep
   `lib/public/plans.ts` data, laid out as a compare grid; screenshots in `public/home/`
   (`guide-home-{es,en}.webp`, `guide-wifi-{es,en}.webp`, `guide-section-{es,en}.webp`) captured
   from the fixture guide at 390 × 844 (2×), with a 54 pt status-bar band and a 34 pt home-indicator
   band added (390 × 932) so the frame's round corners clip nothing; the hero text section is tall enough that the phone starts below the first
   viewport on phones. The language picker moves to the footer; the header keeps sign-in and start.
9. **Motion.** `.reveal` uses `animation-timeline: view()` inside `@supports` and
   `prefers-reduced-motion: no-preference`; the sample chat messages use staggered ranges.
10. **Host shell.** Sidebar background = page background with a hairline; current item uses
    `--fill`; bottom bar becomes glass with tinted current item; buttons become pills; titles grow;
    `.card` loses the desktop border; `components/loading-skeleton.tsx` renders a skeleton (role status,
    hidden text) and replaces every `<p className="muted">{t("loading")}</p>`.
11. **Demo guide link.** `DEMO_GUIDE_URL` read in `lib/public/settings.ts` (http/https only), passed
    from `GUIDESK_DEMO_GUIDE_URL` in `infra/config.ts`, `infra/web.ts`, and `deploy.yml`.

## Files

- Guide: `src/components/layout.tsx`, `src/components/content.tsx`, `src/pages/guide-pages.tsx`,
  `src/pages/extras-pages.tsx`, `src/pages/explore-pages.tsx`, `src/pages/simple-pages.tsx`,
  `src/client/guide.ts`, `src/client/chat.ts`, `styles/guide.css`, `styles/chat.css`, guide catalogs
  (`packages/i18n/messages/guest.{es,en}.json`), guide tests.
- Portal: `components/public/*`, `app/globals.css`, `components/loading-skeleton.tsx`, components that showed
  "Cargando…", `lib/public/settings.ts`, `public/home/*.webp`, public catalogs, tests.
- Infra: `infra/config.ts`, `infra/web.ts`, `.github/workflows/deploy.yml` (setting only).

## Testing

- Guide unit tests for the home markup (hero, quick actions, language menu, tab bar, sheets).
- Portal unit tests for settings (`DEMO_GUIDE_URL`) and the home sections.
- E2E: guide and chat specs, public home, brand shell, desktop layout, axe (`a11y.spec.ts`).
- Budgets: `pnpm --filter @guidesk/guide size:check`, portal bundle check, local Lighthouse on `/es`.
