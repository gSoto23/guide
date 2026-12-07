# Tasks: Apple and iOS Style Redesign

- [x] T001 [US1] Guide tokens, type scale, thin icons, dark mode, glass header and tab bar styles (apps/guide/styles/guide.css)
- [x] T002 [US1] Layout: header with back link, compact name, language popover, emergency icon; tab bar with `#ask`; one-line footer (apps/guide/src/components/layout.tsx)
- [x] T003 [US1] Home: hero, welcome, check-in block, quick actions, grouped rows, extras and explore group, address group, emergency row, Wi-Fi and directions sheets (apps/guide/src/pages/guide-pages.tsx, src/components/content.tsx)
- [x] T004 [US1] Section, emergency, extras, explore, and status pages in the new style (apps/guide/src/pages/*.tsx)
- [x] T005 [US1] Page script: sheets (open, backdrop, Escape, swipe), copy button labels (apps/guide/src/client/guide.ts); the compact header is a CSS scroll-driven animation
- [x] T006 [US1] Guide texts in Spanish and English (packages/i18n/messages/guest.es.json, guest.en.json)
- [x] T007 [US1] Guide tests for the new markup (apps/guide/test)
- [x] T008 [US2] Chat markup and behavior: sheet, ⓘ details, bubbles, dots, chips, auto-growing input, inner send, counter from 1,800 (apps/guide/src/client/chat.ts, styles/chat.css)
- [x] T009 [US3] Demo guide setting (apps/portal/lib/public/settings.ts, infra/config.ts, infra/web.ts, .github/workflows/deploy.yml) and tests
- [x] T010 [US3] Guide screenshots for the home (apps/portal/public/home/*.webp)
- [x] T011 [US3] Public home sections, header, footer language picker, plans compare grid, motion (apps/portal/components/public/*, apps/portal/app/globals.css, packages/i18n/public/*.json)
- [x] T012 [US4] Shell, titles, pill buttons, borderless cards (apps/portal/app/globals.css)
- [x] T013 [US4] Skeleton component replaces every "Cargando…" paragraph (apps/portal/components/loading-skeleton.tsx and callers)
- [x] T014 Update e2e specs that read changed markup (e2e/specs)
- [x] T015 Typecheck, lint, format, unit tests, guide size check, portal bundle check, e2e and axe, screenshots; PR and merge
