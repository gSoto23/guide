/**
 * Brand colors for emails (docs/brand/README.md §3.1, palette B «Grafito», V1-03). Emails can't use
 * CSS variables, so the values live here; every text pair meets WCAG AA on the light background.
 */
export const BRAND = {
  /** Grafito: buttons (white text on it: 17.01:1). */
  primary: "#1C1C1E",
  /** Terracota tint: links (5.73:1 on white). */
  link: "#B83A1F",
  /** Near-black text (17.01:1 on white). */
  text: "#1C1C1E",
  /** Muted text for footnotes (5.23:1 on white). */
  muted: "#6C6C70",
  /** White: the page background (was cal until 2026-11-24). */
  background: "#FFFFFF",
  /** Line between the message and its footer. */
  line: "#E5E5EA",
} as const;
