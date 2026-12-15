# Guidesk Brand Guide

> **Status:** v1.1, chosen 2026-11-17, logo in selva green and white since 2026-12-15 (V1-08) ·
> **Owner:** Founder · **Last updated:** 2026-12-15 ·
> **Related:** [Design system](../ux/design-system.md) · [Principles and IA](../ux/principles-and-ia.md) · [Performance](../architecture/performance.md) · [Open questions](../open-questions.md) (OQ-11)

This guide covers the logo, color, type, icons, imagery, and usage rules of Guidesk. The visual
identity was decided on 2026-11-17 (direction "Bienvenida", mark variant "Luz"); on 2026-12-15
the founder moved the logo from terracota and sol to selva green and white, to match the apps'
palette D «Selva» (V1-08). The shapes did not change. The name is
still subject to the trademark search in OQ-11; the domain is `guidesk.io` (decided 2026-11-23). UI tokens (semantic colors,
type scale, spacing) are defined in the [design system](../ux/design-system.md); this guide
explains the brand behind them.

<p>
  <img src="logo/guidesk-logo.svg" alt="Guidesk logo: a green speech bubble with an open white doorway, next to the word guidesk" width="320">
</p>

## 1. Idea

**A home that answers.** The mark is a speech bubble with one square corner (the simplest sign of
a message) and an open doorway. It joins the two things Guidesk does: it **answers** guests (the
bubble) and it **welcomes** them to the property (the door). The arched door recalls beach houses
and colonial architecture across Latin America; the green is Costa Rica's forest, and the white
door is the way in that a good host leaves open.

**Personality:** warm, hospitable, close, and plain-spoken. Guidesk sounds like a host waiting at
the door, not like a hotel chain or a tech product.

## 2. Logo

### 2.1 Files

All files are optimized SVG drawn on whole-unit grids, with no strokes, filters, or embedded
fonts. Colors are fixed in the files; pick the version that matches the background.

| File | Use |
|---|---|
| [`logo/guidesk-logo.svg`](logo/guidesk-logo.svg) | Primary logo (mark + wordmark) on light backgrounds: selva bubble, white door, grafito wordmark, selva dot on the i |
| [`logo/guidesk-logo-dark.svg`](logo/guidesk-logo-dark.svg) | Primary logo on selva and on dark backgrounds (decks, social images; the apps are light only): white bubble, selva door, white wordmark and dot |
| [`logo/guidesk-logo-mono-black.svg`](logo/guidesk-logo-mono-black.svg) | One color (carbón), for one-ink printing, stamps, and engraving |
| [`logo/guidesk-logo-mono-white.svg`](logo/guidesk-logo-mono-white.svg) | One color white, on busy photos (the door is a real hole) |
| [`logo/guidesk-mark.svg`](logo/guidesk-mark.svg) | Mark only, full color |
| [`logo/guidesk-mark-mono-black.svg`](logo/guidesk-mark-mono-black.svg) · [`-mono-white`](logo/guidesk-mark-mono-white.svg) | Mark only, one color (the door is a real hole) |
| [`logo/guidesk-wordmark.svg`](logo/guidesk-wordmark.svg) · [`-dark`](logo/guidesk-wordmark-dark.svg) | Wordmark only, for places where the mark already appears nearby |
| [`icons/favicon.svg`](icons/favicon.svg) · [`favicon.ico`](icons/favicon.ico) | Browser tab (optical version drawn for 16–32 px): selva bubble, white door |
| [`icons/app-icon.svg`](icons/app-icon.svg) | Square app icon: a white bubble with a selva door on a selva tile, full bleed; platforms apply their own corner mask, and the bubble stays inside the maskable safe zone (38.6 % from the center, limit 40 %) |
| [`icons/app-icon-rounded.svg`](icons/app-icon-rounded.svg) | App icon with corners, for documents and presentations |
| [`icons/apple-touch-icon.png`](icons/apple-touch-icon.png) | 180 px, iOS home screen |
| [`icons/icon-192.png`](icons/icon-192.png) · [`icon-512.png`](icons/icon-512.png) · [`icon-maskable-512.png`](icons/icon-maskable-512.png) | PWA manifest icons (`any` and `maskable`) |

The portal uses `apps/portal/app/icon.svg`, `apple-icon.png`, `favicon.ico`, and
`public/brand/guidesk-logo.svg`, and the guest guide copies the icons at build time; all are
written by the brand build (section 9).

### 2.2 Anatomy

<p>
  <img src="logo/guidesk-mark.svg" alt="The Guidesk mark" width="96">
</p>

- **Bubble:** a 20 × 19 rounded rectangle (corner radius 6 on a 24-unit grid) with a square
  bottom-left corner. The square corner is what makes it a speech bubble: never round it.
- **Door:** an arch 7 units wide, standing on the bubble's floor, cut out of the bubble and
  filled with **white** in the color versions, so it stays white on gris and on photos (the
  one-color versions keep it a real hole).
- **Wordmark:** "guidesk" in lowercase, set in Poppins SemiBold (SIL Open Font License 1.1),
  tracked −1 %, converted to outlines, with the dot of the **i** in **selva**. Never retype it:
  use the files.
- **Lockup:** horizontal only. The gap between mark and wordmark is about a quarter of the
  mark's height, and the wordmark's baseline sits on the bubble's floor.

### 2.3 Clear space and minimum size

- **Clear space:** keep empty space at least the width of the door (about a third of the mark's
  height) on every side of the logo or the mark.
- **Minimum size:** the full logo at 100 px wide on screens or 25 mm in print. The mark alone
  at 16 px. From 16 to 31 px use the favicon version (`icons/favicon.svg`), which has thicker
  walls aligned to whole pixels; from 32 px use `logo/guidesk-mark.svg`.
- In the guest guide on the Free plan, the "Made with Guidesk" / "Hecho con Guidesk" footer
  uses the mark at 16–20 px next to the text. The host's brand always leads.

### 2.4 Color versions

| Background | Version |
|---|---|
| White, gris (#F2F2F7), light photos with a calm area | Full color |
| Selva (#0B7A62), noche (#17120F) and other dark backgrounds | Dark (white bubble, selva door, white wordmark) |
| Busy photos, other colored backgrounds | One color white |
| One-ink printing, embossing, fax-like contexts | One color black (carbón) |

### 2.5 Do and don't

| Do | Don't |
|---|---|
| Use the supplied files as they are | Retype the wordmark or set it in another font |
| Scale proportionally | Stretch, rotate, skew, or flip the logo |
| Keep the clear space | Crowd it with text, borders, or other logos |
| Use the dark logo on selva | Put the full-color logo on selva (the bubble disappears) |
| Keep the bubble's square corner and the door on the floor | Round all four corners, move the door, or add a door knob |
| Use the favicon version under 32 px | Use the full logo below 100 px wide |
| Put the logo on calm, solid areas | Place it on busy photos without a solid backing |
| Keep it flat | Add shadows, gradients, outlines, glows, or 3D effects |
| Use the mark for Guidesk itself | Use the mark as a UI icon for "chat", "home", or "notifications" |

## 3. Color

### 3.1 Brand palette

<p>
  <img src="palette.svg" alt="Swatches, left to right: selva, selva oscuro, selva suave, menta, grafito, gris, blanco, carbón, noche" width="497">
</p>

Since 2026-12-14 the apps use palette D «Selva» (V1-03, the founder's choice; that day it replaced
option 3, the iOS neutrals with terracota buttons, and then B «Grafito», near-black buttons): the
iOS grouped gray page with white cards, near-black text, and a deep tropical-forest green for every
action, which speaks of Costa Rica's nature tourism. On 2026-12-15 the founder moved the logo, the
app icons and the illustrations to the same green and white (V1-08), so the brand is one family.

| Name | Hex | Role |
|---|---|---|
| **Selva** | `#0B7A62` | The logo's bubble and the dot of the i, the app icon's tile. In the apps: the one filled button per screen, the selected chip and segment, the active tab, the guide's code card. White on it: 5.28:1. Pressed and hover: `#095F4C` (7.63:1). |
| **Selva oscuro** | `#0B6E58` | Green text: links, «Ver todas», offers («10 % menos»), today in the calendar, the current navigation entry, icons on their tiles. 6.20:1 on blanco, 5.56:1 on gris, 5.41:1 on selva suave, 5.36:1 on the neutral tile `#EEEEF1`. |
| **Menta** | `#9AD5BF` | Illustrations only: suns, moons and small highlights (1.66:1 on blanco). **Never text, icons or the only sign of anything.** |
| **Selva suave** | `#E3F3EE` | Selected states only: the current navigation entry, a checked choice, a pressed tool; plus G5's tinted «Mostrar mi código» and the calendar's stay bars. Icon tiles, avatars and photo placeholders use the neutral tile `#EEEEF1` with green icons, so nothing soft green sits beside the success pill (`#E4F5E9`) and reads like it (founder decision, V1-06). |
| **Grafito** | `#1C1C1E` | Interface text: 17.01:1 on blanco, 15.25:1 on gris. |
| **Gris** | `#F2F2F7` | The apps' page background (the iOS grouped gray). Replaced piedra (`#F5F4F2`, 2026-11-24 to 2026-12-14), which had replaced arena (`#F7F1EA`) when partners found the cream and beige dated. |
| **Blanco** | `#FFFFFF` | Cards, cells, sheets, inputs and menus; the public site's page and the emails. Replaced cal (`#FFFCF8`) on 2026-11-24. |
| **Carbón** | `#2B211C` | The one-color black logo only. The wordmark of the color logo and interface text use grafito. |
| **Noche** | `#17120F` | Dark backgrounds made by hand (decks, social images), with the dark logo. The apps have no dark mode (feature 024, 2026-12-07). |

**Retired on 2026-12-15 (founder decision, V1-08):** **terracota** `#B4452A` and **sol** `#F5BC4C`,
the logo's colors since 2026-11-17; the founder wanted the logo green and white, part of the selva
palette. Terracota claro (`#F0906F`), cal (`#FFFCF8`, the old app icon tile) and arena (`#F7F1EA`)
went with them. Do not use them in new work.

The interface neutrals and status colors around them (all in
[design system §2](../ux/design-system.md#2-color)): muted text `#6C6C70` (4.69:1 on gris), borders
`#E5E5EA` (decorative) and `#7C7C80` (controls, 3.73:1 on gris), the fill `#E9E9EE` for unselected
chips and segmented tracks, and five status pairs: success, waiting, danger, info and neutral.

**Proportions:** mostly gris and blanco with grafito text; one selva filled button per screen; selva
oscuro for links and offers; menta only inside illustrations.

### 3.2 Contrast rules

- All UI text pairs meet WCAG 2.2 AA (the apps are light only); the full list, with ratios, is in
  [design system §2](../ux/design-system.md#2-color). `build/tokens.py` recomputes every pair
  and fails if one drops below its minimum.
- **Muted text never sits on the fill** (`#6C6C70` on `#E9E9EE` is 4.32:1) **or on selva suave**
  (4.56:1, too close to the floor): chips and segments use grafito text, gray boxes inside white
  cards use the page gris (4.69:1), and a selected entry's detail turns grafito.
- **Menta** reaches only 1.66:1 on white: decoration inside illustrations, never text, icons that
  carry meaning, or focus.
- **The logo** keeps 3:1 as a graphic everywhere it goes: selva on blanco 5.28:1, on gris 4.74:1,
  and the white door or the dark logo's white bubble on selva 5.28:1.
- **Selva** (`#0B7A62`) is for fills with white text (5.28:1). Green text uses **selva oscuro**
  (`#0B6E58`), which keeps more margin: 6.20:1 on blanco, 5.56:1 on gris, 5.13:1 on the fill. The
  active tab's label is the one place selva is text: 4.60:1 even with black content under the
  translucent bar.
- **Links** use selva oscuro, always underlined in running text: the underline, not the color, is
  what tells a link from body text.
- **Green actions are not the success pill.** The success tone (`#1E7B3A` on `#E4F5E9`) is a
  different green and always a soft pill, never a filled button; check new screens where the two
  sit side by side.
- **Danger** is the iOS red (`#C3151B`, 6.10:1 with white); a destructive button always carries a
  text label.
- The **focus ring** is blue (`#1E5BD6`, 5.34:1 on gris) on purpose: it must stand out against
  green buttons and links.

## 4. Typography

| Use | Typeface | Why |
|---|---|---|
| Product (portal and guest guide) | System font stack (`--font-sans`) | No downloads, fastest load, native in every language; recorded in the [performance budget](../architecture/performance.md) |
| Wordmark | Outlines of Poppins SemiBold, in the logo files | Works without any font installed |
| Marketing headlines (website, social, print) | [Fraunces](https://fonts.google.com/specimen/Fraunces) SemiBold, optional | A warm, soft serif for big headlines. SIL Open Font License 1.1. Never in the product. |

- Sizes, weights, and line heights for the product are the type scale in
  [design system §3](../ux/design-system.md#3-typography): 16 px body, 600 for labels and
  titles, 700 for key numbers.
- If the marketing site self-hosts Fraunces, subset it to Latin with Spanish and Portuguese
  characters and load one weight.

## 5. Icons

- **Grid and style:** 24 × 24 px with 2 px of padding, 2 px strokes, round caps and joins,
  corner radius about 2 px. Shapes echo the mark: rounded rectangles, arches, circles.
- **Color:** `currentColor`, so icons follow the text color. Meaningful icons need 3:1 against
  their background; menta is never an icon color.
- **Delivery:** the set lives in `packages/ui/src/icons` (44 icons, one export each) and renders as
  small server-side inline SVGs, so it adds no JavaScript; no icon fonts and no icon libraries
  (feature 015). Client components import only the icons they show.
- **Where:** every guest guide tile and section title, the portal navigation, and key actions (add
  a property, paste a listing, copy a link, ask, call emergency, sign in with a passkey). The inbox
  reason chips went with the inbox on 2026-12-08 ([spec 025](../../specs/025-simplification/spec.md)).
- **Labels:** status icons always come with text ("Locked", "Confirmed", "Emergency"). Icon-only
  buttons have an `aria-label`.
- The logo mark is not a UI icon.

## 6. Illustration and photography

**Illustration** (empty states, onboarding, marketing):

- Flat shapes from the mark's vocabulary: arches, bubbles with one square corner, sun circles,
  simple horizons.
- Palette (since V1-08, 2026-12-15): selva `#0B7A62` for the main shapes (`il-main`), its tint
  `#CDE9DE` (`il-soft`), menta `#9AD5BF` for suns and moons (`il-sun`), the gray ground `#E5E5EA`
  (`il-ground`), the line `#8E8E93` (`il-line`), and white for doors and cut-outs (`il-bg`), like
  the logo's door. The tints are a step stronger than selva suave and the UI tile so the shapes
  still show on the gris page. No gradients, 3D, or glossy AI-generated imagery.
- No text inside illustrations (each language needs its own text).
- Decorative illustrations have empty `alt` text; informative ones describe what they show.
- **The set** (feature 015, `packages/ui/src/illustrations`): door (sign-in), welcome
  (onboarding), no properties, no requests, no data, offline, unavailable, and wait.
  Shapes carry classes (`il-main`, `il-sun`, …) that each app colors with its `--il-*` tokens.

**Photography** (marketing and examples):

- Real places and arrivals: doors, entrances, keys, views, a lamp left on. Warm natural light.
- People shown naturally, from behind or in action; no posed stock smiles.
- Every photo has written alternative text. Guide photos belong to the host and follow the
  host's brand.

## 7. Layout, shape, and elevation

- **Spacing:** a 4 px base (4, 8, 12, 16, 24, 32, 48). Phone gutter 16 px.
- **Corner radius:** 8 px for inputs and chips, 12 px for cards and buttons, 16 px for sheets,
  full for pills and avatars. The rounded corners of the mark (6 on a 24-unit grid) set this
  soft, friendly shape.
- **Elevation:** flat. A 1 px border separates surfaces; only sheets and dialogs get a soft
  shadow (`--shadow-sheet`).
- **Motion:** 200 ms or less, ease-out, and none under `prefers-reduced-motion`.

## 8. Voice

The interface rules are in [design system §9](../ux/design-system.md#9-voice-and-microcopy);
the brand adds warmth.

- **Like a host at the door:** warm and personal, never effusive. One exclamation mark at most,
  only in welcomes.
- **Plain and short:** verbs first, no jargon, the same quality in Spanish and English.
- **Explain, then reassure:** say what happens and why ("Codes appear on arrival day, from
  3:00 pm").

| | Spanish | English |
|---|---|---|
| Welcome | ¡Bienvenida, Emily! Aquí está todo lo de tu estadía. | Welcome, Emily! Everything for your stay is right here. |
| Error | Ese código no funcionó. Revisa los 6 dígitos y prueba otra vez. | That code didn't work. Check the 6 digits and try again. |
| Tagline (marketing) | Tu casa, siempre lista para responder. | Your home, always ready to answer. |

## 9. Rebuilding the files

Every file in `logo/` and `icons/` comes from one geometry source, `build/build.py`. To change
the logo, edit the geometry there and rebuild; never edit the SVG files by hand.

```bash
cd docs/brand/build
python3 tokens.py            # contrast check of every color pair
python3 build.py             # SVG files, including the portal's icon.svg and public/brand/guidesk-logo.svg
cd ../../.. && node docs/brand/build/raster.mjs && cd docs/brand/build
                             # PNG icons, including apps/portal/app/apple-icon.png (uses sharp from node_modules)
python3 ico.py               # favicon.ico for docs and the portal (standard library)
cd ../../.. && node docs/brand/build/og.mjs
                             # link-preview images apps/portal/public/brand/og-{es,en}.png (uses sharp)
```

The Python scripts need only Python 3; the Node scripts need `pnpm install` (they use the sharp
that Next.js installs). The wordmark outlines are cached in `build/wordmark.json`, so Poppins and
`fontTools` are needed only to regenerate them (`POPPINS=/path/to/Poppins-SemiBold.ttf python3
build.py`). The inline logo in `apps/portal/components/brand-logo.tsx` repeats the logo's paths and
colors; update it with the files.

## 10. Ownership and licenses

- The mark, the logo files, and this guide are original work made for Guidesk.
- The wordmark is drawn from Poppins (Indian Type Foundry, SIL Open Font License 1.1); the
  license allows using the font's shapes in a logo. Fraunces (optional, marketing) is also under
  the SIL Open Font License 1.1.
- No third-party logos, icons, or images are used.
- The domain is `guidesk.io` (2026-11-23). Trademark registration is still open (OQ-11).
