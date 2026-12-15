"""Build the Guidesk logo files (SVG) from one geometry source.

Usage: python3 build.py
  Writes ../palette.svg, ../logo/*.svg and ../icons/*.svg.
  Also writes the portal's copies: apps/portal/app/icon.svg and apps/portal/public/brand/guidesk-logo.svg.
  PNG and ICO files come from raster.mjs and ico.py (see ../README.md, "Rebuilding the files").

Colours: selva green and white (founder decision 2026-12-15, V1-08); terracota and sol retired.
The wordmark is the word "guidesk" set in Poppins SemiBold (SIL Open Font License 1.1), tracked
-1 %, converted to outlines, with the dot of the i in selva. Outlines are cached in
wordmark.json so the build runs without the font; set POPPINS=/path/to/Poppins-SemiBold.ttf to
regenerate them.
"""
import json
import os
import re

from lib import fmt, load_font, text_paths, x_height
from tokens import BRAND

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND_DIR = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(BRAND_DIR))
SELVA, GRAFITO, WHITE = BRAND["selva"], BRAND["grafito"], BRAND["blanco"]
CARBON = BRAND["carbon"]  # the one-colour black versions only (unchanged by V1-08)

# ---- The mark, "Luz": a speech bubble with one square corner and an open doorway (24 grid). In
# the coloured versions the door is cut out of the bubble and then filled, so it reads white on any
# background and no sliver of the bubble's anti-aliased floor shows under the door.
BUBBLE = "M2 21V8a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v7a6 6 0 0 1-6 6Z"
DOOR = "M8.5 21v-8.5a3.5 3.5 0 0 1 7 0V21Z"
# Optical version for 16-32 px (16 grid, whole pixels): wider walls, a 4 px door.
BUBBLE_16 = "M1 14V5a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4Z"
DOOR_16 = "M6 14V8a2 2 0 0 1 4 0v6Z"

# ---- Wordmark
WORD_XH = 21.0          # x-height in lockup units (the mark is 38 units tall)
WORD_TRACKING = -0.01
CACHE = os.path.join(HERE, "wordmark.json")


def wordmark_outlines():
    """[(char, path d)] at baseline 0, x 0, plus (xmin, ymin, xmax, ymax) of the ink."""
    font_path = os.environ.get("POPPINS")
    if font_path or not os.path.exists(CACHE):
        from fontTools.pens.boundsPen import BoundsPen
        from fontTools.pens.transformPen import TransformPen

        f = load_font(font_path or "~/Library/Fonts/Poppins-SemiBold.ttf")
        size = WORD_XH / x_height(f)
        paths, _ = text_paths(f, "guidesk", size, tracking=WORD_TRACKING)
        # Ink bounds, glyph by glyph.
        gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
        scale = size / f["head"].unitsPerEm
        bp = BoundsPen(gs)
        x = 0.0
        for ch in "guidesk":
            g = cmap[ord(ch)]
            gs[g].draw(TransformPen(bp, (scale, 0, 0, -scale, x, 0)))
            x += hmtx[g][0] * scale + WORD_TRACKING * size
        json.dump({"paths": paths, "bounds": bp.bounds}, open(CACHE, "w"), indent=1)
    data = json.load(open(CACHE))
    return data["paths"], data["bounds"]


def split_i(d):
    """Split the i into (dot, stem): the dot is the sub-path that starts highest."""
    subs = ["M" + s for s in d.split("M") if s]
    subs.sort(key=lambda sp: float(re.findall(r"-?[\d.]+", sp)[1]))
    return subs[0], "".join(subs[1:])


def word_svg(ink, dot, dx, dy):
    paths, _ = wordmark_outlines()
    body, plain = [], []
    for ch, d in paths:
        if ch == "i":
            dot_d, stem = split_i(d)
            plain.append(stem)
            body.append(("dot", dot_d))
        else:
            plain.append(d)
    out = f'<path fill="{ink}" d="{"".join(plain)}"/>'
    dot_d = body[0][1]
    out += f'<path fill="{dot}" d="{dot_d}"/>'
    return f'<g transform="translate({fmt(dx)} {fmt(dy)})">{out}</g>'


def doc(w, h, body, label="Guidesk"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {fmt(w)} {fmt(h)}" role="img" '
            f'aria-label="{label}"><title>{label}</title>{body}</svg>\n')


def filled(bubble, door, bubble_d, door_d):
    """The bubble with the door cut out, then the door filled (no seam where they meet)."""
    return f'<path fill="{bubble}" fill-rule="evenodd" d="{bubble_d}{door_d}"/><path fill="{door}" d="{door_d}"/>'


def mark_body(bubble, door, mono=False):
    if mono:
        return f'<path fill="{bubble}" fill-rule="evenodd" d="{BUBBLE}{DOOR}"/>'
    return filled(bubble, door, BUBBLE, DOOR)


def mark(bubble, door, mono=False, label="Guidesk"):
    # Ink spans 2..22 x 2..21: crop the viewBox to the ink.
    return doc(20, 19, f'<g transform="translate(-2 -2)">{mark_body(bubble, door, mono)}</g>', label)


def lockup(bubble, door, ink, dot, mono=False):
    _, (xmin, ymin, xmax, ymax) = wordmark_outlines()
    s = 2.0                      # mark at 2x: 40 x 38 units of ink
    gap = 10.0                   # about a quarter of the mark's height
    base = 38.0                  # the wordmark sits on the bubble's floor
    top = min(0.0, base + ymin)  # ymin is negative (ascenders)
    bottom = max(38.0, base + ymax)
    m = f'<g transform="translate({fmt(-2 * s)} {fmt(-2 * s - top)}) scale({fmt(s)})">{mark_body(bubble, door, mono)}</g>'
    w = word_svg(ink, dot, 40 + gap - xmin, base - top)
    return doc(40 + gap + (xmax - xmin), bottom - top, m + w)


def wordmark_only(ink, dot):
    _, (xmin, ymin, xmax, ymax) = wordmark_outlines()
    return doc(xmax - xmin, ymax - ymin, word_svg(ink, dot, -xmin, -ymin))


def app_icon(rounded):
    # The reversed mark on a selva tile: a white bubble (5.28:1 on selva) with a selva door.
    # Full-bleed square: platforms apply their own mask, and the bubble stays inside the 80 % safe
    # circle of maskable icons. The rounded version is for documents and presentations.
    k = 48 * 0.672 / 24
    tx, ty = 24 - 12 * k, 24 - 11.5 * k
    radius = ' rx="10.8"' if rounded else ""
    bg = f'<rect width="48" height="48"{radius} fill="{SELVA}"/>'
    inner = (f'<g transform="translate({fmt(tx)} {fmt(ty)}) scale({fmt(k)})">'
             f'{filled(WHITE, SELVA, BUBBLE, DOOR)}</g>')
    return doc(48, 48, bg + inner, "Guidesk app icon")


def favicon():
    return doc(16, 16, filled(SELVA, WHITE, BUBBLE_16, DOOR_16))


def palette():
    """Swatches of the brand palette, in the order of the table in ../README.md (no text)."""
    names = ["selva", "selva-oscuro", "selva-suave", "menta", "grafito", "gris", "blanco", "carbon", "noche"]
    cells = "".join(
        f'<rect x="{i * 56 + 0.5}" y=".5" width="48" height="48" rx="10" fill="{BRAND[n]}" stroke="#D1D1D6"/>'
        for i, n in enumerate(names))
    return doc(len(names) * 56 - 7, 49, cells, "Guidesk brand palette")


FILES = {
    "palette.svg": palette,
    "logo/guidesk-logo.svg": lambda: lockup(SELVA, WHITE, GRAFITO, SELVA),
    "logo/guidesk-logo-dark.svg": lambda: lockup(WHITE, SELVA, WHITE, WHITE),
    "logo/guidesk-logo-mono-black.svg": lambda: lockup(CARBON, None, CARBON, CARBON, mono=True),
    "logo/guidesk-logo-mono-white.svg": lambda: lockup(WHITE, None, WHITE, WHITE, mono=True),
    "logo/guidesk-mark.svg": lambda: mark(SELVA, WHITE),
    "logo/guidesk-mark-mono-black.svg": lambda: mark(CARBON, None, mono=True),
    "logo/guidesk-mark-mono-white.svg": lambda: mark(WHITE, None, mono=True),
    "logo/guidesk-wordmark.svg": lambda: wordmark_only(GRAFITO, SELVA),
    "logo/guidesk-wordmark-dark.svg": lambda: wordmark_only(WHITE, WHITE),
    "icons/favicon.svg": favicon,
    "icons/app-icon.svg": lambda: app_icon(rounded=False),
    "icons/app-icon-rounded.svg": lambda: app_icon(rounded=True),
}

if __name__ == "__main__":
    for rel, make in FILES.items():
        path = os.path.join(BRAND_DIR, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        svg = make()
        open(path, "w").write(svg)
        print(f"{rel:36} {len(svg.encode()):5} bytes")
    # The portal's copies: its tab icon, and the logo it serves from /brand.
    for rel, make in (("apps/portal/app/icon.svg", favicon),
                      ("apps/portal/public/brand/guidesk-logo.svg", FILES["logo/guidesk-logo.svg"])):
        open(os.path.join(REPO, rel), "w").write(make())
        print(f"{rel:36} {os.path.getsize(os.path.join(REPO, rel)):5} bytes")
