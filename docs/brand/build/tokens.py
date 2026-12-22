"""Guidesk colour tokens (palette D «Selva», V1-03) and the WCAG 2.2 contrast checks behind them.

Run: python3 tokens.py            -> prints every checked pair and fails if one is below its minimum
     python3 tokens.py --css      -> prints the portal's :root colour block for globals.css
"""
import sys

from lib import contrast

# Brand palette (names used in docs/brand/README.md). Since 2026-12-15 the logo is selva and white
# (founder decision, V1-08); terracota #B4452A and sol #F5BC4C are retired. Carbón stays only in
# the one-colour black logo.
BRAND = {
    "selva": "#0B7A62",
    "selva-oscuro": "#0B6E58",
    "selva-suave": "#E3F3EE",
    "menta": "#9AD5BF",
    "grafito": "#1C1C1E",
    "gris": "#F2F2F7",
    "blanco": "#FFFFFF",
    "carbon": "#2B211C",
    "noche": "#17120F",
}

# The UI tokens of palette D «Selva» (founder decision 2026-12-14, V1-03; it replaced option 3, the
# iOS neutrals with terracota buttons, and then B «Grafito», the same day). Light only (feature 024).
# The portal's names; the guide's are in docs/ux/design-system.md §2.1.
LIGHT = {
    "bg": "#F2F2F7",
    "surface": "#FFFFFF",
    "fill": "#E9E9EE",
    "text": "#1C1C1E",
    "text-muted": "#6C6C70",
    "primary": "#0B7A62",
    "primary-strong": "#095F4C",
    "on-primary": "#FFFFFF",
    "tint": "#0B6E58",
    "link": "#0B6E58",
    "primary-tint": "#E3F3EE",
    "tile": "#EEEEF1",
    "border": "#E5E5EA",
    "border-strong": "#7C7C80",
    "focus": "#1E5BD6",
    "danger": "#C3151B",
    "on-danger": "#FFFFFF",
    "danger-bg": "#FDE8E8",
    "warning": "#8A5200",
    "warning-bg": "#FFF2D9",
    "success": "#1E7B3A",
    "success-bg": "#E4F5E9",
    "info": "#0B5CC7",
    "info-bg": "#E6EFFD",
    "disclosure": "#55555A",
    "disclosure-bg": "#EEEEF1",
    # The phone header and tab bar, rgb(249 249 249 / 0.96), over black content: the worst case.
    "bar-over-black": "#EFEFEF",
}

TEXT, LARGE, UI = 4.5, 3.0, 3.0

# (foreground, background, minimum, what it is used for). Muted text is never on the fill (4.32:1),
# and the portal keeps it off the soft green too (4.56:1, too close to the floor).
PAIRS = [
    ("text", "bg", TEXT, "Body text on the page"),
    ("text", "surface", TEXT, "Text on cards"),
    ("text", "fill", TEXT, "Chips, segmented controls, secondary buttons"),
    ("text-muted", "bg", TEXT, "Secondary text on the page and in gray boxes inside cards"),
    ("text-muted", "surface", TEXT, "Secondary text on cards"),
    ("text-muted", "bar-over-black", TEXT, "Tab bar labels over the darkest content"),
    ("on-primary", "primary", TEXT, "Filled button, selected chip and segment, the code card"),
    ("on-primary", "primary-strong", TEXT, "Filled button, hover and pressed"),
    ("primary", "bar-over-black", TEXT, "The active tab's label over the darkest content"),
    ("primary", "surface", UI, "Selected outline and radio on cards"),
    ("primary", "bg", UI, "Selected outline on the page"),
    ("primary", "primary-tint", UI, "The current entry's icon on its tint"),
    ("link", "bg", TEXT, "Links (underlined), «Ver todas»"),
    ("link", "surface", TEXT, "Links and offers on cards"),
    ("link", "fill", TEXT, "The guide's link pills and copy buttons"),
    ("tint", "primary-tint", TEXT, "The current navigation entry; G5's tinted «Mostrar mi código»"),
    ("tint", "tile", TEXT, "Icons and initials on neutral tiles, the booking chip (V1-06)"),
    ("text", "primary-tint", TEXT, "A checked choice, a stay bar in the calendar"),
    ("link", "info-bg", TEXT, "Links in info banners"),
    ("link", "danger-bg", TEXT, "Links in error banners"),
    ("link", "warning-bg", TEXT, "Links in warning banners"),
    ("link", "success-bg", TEXT, "Links in success banners"),
    ("border-strong", "bg", UI, "Input and control borders on the page"),
    ("border-strong", "surface", UI, "Control borders on cards"),
    ("border-strong", "fill", UI, "Control borders on the fill"),
    ("focus", "bg", UI, "Focus ring (2 px offset keeps it on the page)"),
    ("focus", "surface", UI, "Focus ring on cards"),
    ("danger", "bg", TEXT, "Field errors"),
    ("danger", "surface", TEXT, "Field errors in cards"),
    ("danger", "danger-bg", TEXT, "Danger pill and error banner"),
    ("on-danger", "danger", TEXT, "Destructive button label"),
    ("warning", "warning-bg", TEXT, "Waiting pill and warning banner"),
    ("success", "success-bg", TEXT, "Success pill and banner"),
    ("success", "surface", TEXT, "Success text"),
    ("info", "info-bg", TEXT, "Info pill and banner"),
    ("info", "surface", TEXT, "Info text"),
    ("disclosure", "disclosure-bg", TEXT, "Neutral pill"),
    ("disclosure", "fill", TEXT, "Counts in unselected segments, on the track"),
    ("disclosure", "surface", TEXT, "Counts in the selected segment"),
]


def check(theme, name):
    failures = 0
    print(f"\n{name}")
    for fg, bg, minimum, use in PAIRS:
        ratio = contrast(theme[fg], theme[bg])
        ok = ratio >= minimum
        failures += not ok
        print(f"  {fg:15} on {bg:15} {theme[fg]} / {theme[bg]}  {ratio:5.2f}:1  min {minimum}  "
              f"{'ok' if ok else 'FAIL'}  {use}")
    return failures


def css():
    return "\n".join(f"  --color-{k}: {v.lower()};" for k, v in LIGHT.items() if k != "bar-over-black")


if __name__ == "__main__":
    if "--css" in sys.argv:
        print(css())
        sys.exit(0)
    bad = check(LIGHT, "Light")
    print("\nLogo (graphic, WCAG 1.4.11 minimum 3:1)")
    for fg, bg, use in (("blanco", "selva", "The white door on the bubble; the white bubble on the app icon"),
                        ("selva", "blanco", "Mark on the light page"),
                        ("selva", "gris", "Mark on the gray page"),
                        ("grafito", "blanco", "Wordmark on the light page"),
                        ("blanco", "noche", "Dark logo (all white) on the dark page")):
        ratio = contrast(BRAND[fg], BRAND[bg])
        bad += ratio < UI
        print(f"  {fg:15} on {bg:15} {BRAND[fg]} / {BRAND[bg]}  {ratio:5.2f}:1  {'ok' if ratio >= UI else 'FAIL'}  {use}")
    # Muted text must stay off the fill: record the ratio that rules it out.
    print(f"\ntext-muted on fill {contrast(LIGHT['text-muted'], LIGHT['fill']):.2f}:1 (below 4.5: never used)")
    print(f"\n{'All pairs pass.' if not bad else f'{bad} pair(s) fail.'}")
