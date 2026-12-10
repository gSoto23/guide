import { WHATSAPP_GLYPH } from "./whatsapp-glyph.js";

/**
 * The WhatsApp glyph on the WhatsApp button (spec 026 Q19, its glyph follow-up). It always sits
 * beside a label that names WhatsApp, so it is hidden from assistive technology. Meta's guidelines
 * give no clear space or minimum size, so ours are 20 px with at least a quarter of that clear on
 * every side: the button's gap and padding keep it.
 */
export function WhatsAppGlyph() {
  return (
    <svg
      viewBox={WHATSAPP_GLYPH.viewBox}
      width={20}
      height={20}
      aria-hidden="true"
      focusable="false"
      className="whatsapp-glyph"
    >
      {WHATSAPP_GLYPH.paths.map((d) => (
        <path key={d} fill={WHATSAPP_GLYPH.fill} d={d} />
      ))}
    </svg>
  );
}
