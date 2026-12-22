# Implementation Plan: The guest guide's QA round (040)

**Branch**: `040-guide-qa-round` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

## Summary

The guide's sheets open through one helper that calls `showModal()` and then focuses the sheet's
title (`tabindex="-1"`), so iOS Safari has no control to ring after a tap. The title's focus shows
no outline; the ✕ keeps the guide's 3 px focus ring, rounded to its circle. The map script loads a
frame at page load when the device is online, not only on an `online` event. The guest API, its
contract, its test and the guide's fixture drop `links.directions`.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: the guide's server-rendered pages and its client script; NestJS for the
guest API. Part I adds **`sharp` 0.35.5** to `apps/api` for the TV's image: already in the lockfile
for the sandbox (published long before 3 days ago), prebuilt binaries, so nothing joins
`allowBuilds`. The auditor approved it in D3, condition 4.

**Storage**: Part I adds migration `0069_tv_screen` (`tv_screen`, `tv_screen_device`), with RLS
and column grants like `stay_link`: the request role reads neither the link's hash or ciphertext
nor a screen's cookie hash, and only marks a link replaced, opens the window or removes a screen.
Retention deletes replaced links 30 days after the change, their screens with them.

**Testing**: Vitest (API integration on disposable PostgreSQL), Playwright in Linux Chromium, and
the iOS Simulator for the phone checks

**Constraints**: the guide's size budget; WCAG 2.2 AA (2.4.7 visible focus, 2.4.3 focus order)

## Constitution Check

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Host value first | The founder's QA item 9 | Pass |
| II. Official channels, optional guide | No platform change | Pass |
| III. Agent answers from the guide | No change | Pass |
| IV. Domain core independent | No change | Pass |
| V. Privacy and security | One field fewer in a guest response; the home still makes no Google request until «Cómo llegar» opens | Pass |
| VI. Money correct | No change | Pass |
| VII. Simple, tested, no unused code | One helper for every sheet; the old field leaves in this PR | Pass |
| VIII. Observable | No change | Pass |

## Project Structure

```text
apps/guide/src/client/guide.ts        showSheet() for every sheet; wireMap() loads frames when online
apps/guide/src/client/benefits.ts     the code and «¿Falta una compra?» sheets open with showSheet()
packages/guest-ui/styles/guide.css    no ring on the focused title; a round ring on the ✕
packages/contracts/src/benefits.ts    links without directions
apps/api/src/benefits/benefits-read.service.ts, apps/api/test/integration/guest-benefits.test.ts
apps/guide/src/fixtures/guide.ts
e2e/specs/guide-v2.spec.ts, benefits-guide.spec.ts, benefits-points.spec.ts, bookings-guest.spec.ts
```

## Research

- **R1 Where focus goes when a sheet opens.** Decision: the sheet's title, with `tabindex="-1"`.
  Rationale: a screen reader starts at the sheet's name; Tab reaches the ✕ next; iOS Safari has no
  control to ring. Alternatives: `autofocus` on the dialog (Safari's support for focusing a dialog
  element is uneven); removing the ring from the ✕ on touch only (`:focus-visible` can't tell a tap
  from a key on iOS, so a keyboard user on an iPad would lose it); `blur()` after open (focus leaves
  the dialog, which breaks WCAG 2.4.3 for a screen reader).
- **R2 The saved copy's map.** Decision: `wireMap()` sets `src` from `data-src` at load when
  `navigator.onLine`, skipping unopened sheets. Rationale: the sheets already do this when they
  open; the «Llegada» page and a business page had no other path while the phone stayed online.
  Alternative: the service worker keeps `src` when it served the copy after a timeout. Rejected: it
  can't tell a slow network from none, and the page script already knows.
- **R3 The TV's picture without SVG.** Decision: `tvImage()` draws from pixels: the photo, a scrim
  row tiled down the picture, the white logo as a 297 × 72 PNG kept in `tv-logo.ts`, and the QR
  card as raw RGBA from qrData's runs. Rationale: the API loads the sandbox's image decoders
  in-process, which block every libvips loader but JPEG, PNG and WebP, so an SVG overlay fails at
  run time; the block stays. A unit test draws the official SVG again and checks the PNG matches,
  and renders the picture with the block in place. Alternatives: unblocking the SVG loader (weakens
  the sandbox's rule for the whole process); building the PNG at deploy time (the API's image has
  no docs folder).
- **R4 Where the TV link is decrypted.** Decision: `apps/api/src/share/tv-link-secrets.ts`, added to
  the decrypt allowlist next to the stay link's file, and only for the host's «Copiar enlace».
  Rationale: FR-I01 keeps the link as vault ciphertext so the same link can be copied again; the
  guest side looks a link up by its hash only and never decrypts.