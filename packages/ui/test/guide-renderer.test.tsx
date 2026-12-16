import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  GuideDocumentView,
  type RenderableDocument,
} from "../src/guide-renderer/guide-document.js";

/** The guide renderer (feature 003 T044, research R2, AC-SEC-008). */
const FIELD = "3f0c9a52-8a43-4c1e-9d6e-2b7f1c0a9e11";

function render(doc: RenderableDocument): string {
  return renderToStaticMarkup(
    <GuideDocumentView doc={doc} renderLockedField={() => "[Lockbox code]"} />,
  );
}

describe("GuideDocumentView", () => {
  it("renders every node and mark as elements", () => {
    const html = render({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Llegada" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Código ", marks: [{ type: "bold" }] },
            { type: "lockedField", attrs: { fieldId: FIELD } },
            { type: "hardBreak" },
            {
              type: "text",
              text: "mapa",
              marks: [
                { type: "italic" },
                { type: "link", attrs: { href: "https://example.com/mapa" } },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 2 },
          content: [
            {
              type: "listItem",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Paso" }] }],
            },
          ],
        },
      ],
    });
    expect(html).toContain("<h3>");
    expect(html).toContain("<strong>Código </strong>");
    expect(html).toContain('<span class="locked-field-ref">[Lockbox code]</span>');
    expect(html).toContain("<br/>");
    expect(html).toContain(
      '<a href="https://example.com/mapa" rel="noopener noreferrer nofollow" target="_blank"><em>mapa</em></a>',
    );
    expect(html).toContain('<ol start="2"><li><p>');
  });

  it("puts one note after a paragraph with locked fields, and none elsewhere (spec 036b FR-016)", () => {
    const html = renderToStaticMarkup(
      <GuideDocumentView
        doc={{
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Usa " },
                { type: "lockedField", attrs: { fieldId: FIELD } },
                { type: "text", text: " y " },
                { type: "lockedField", attrs: { fieldId: FIELD } },
                { type: "text", text: " al llegar." },
              ],
            },
            { type: "paragraph", content: [{ type: "text", text: "Bienvenidos." }] },
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "lockedField", attrs: { fieldId: FIELD } }],
                    },
                  ],
                },
              ],
            },
          ],
        }}
        renderLockedField={() => "[code]"}
        renderLockedNote={(ids) => <p className="locked-note">{ids.length} codes</p>}
      />,
    );
    expect(html).toContain(
      '<p><span>Usa </span><span class="locked-field-ref">[code]</span><span> y </span><span class="locked-field-ref">[code]</span><span> al llegar.</span></p><p class="locked-note">2 codes</p><p><span>Bienvenidos.</span></p>',
    );
    expect(html).toContain(
      '<ul><li><p><span class="locked-field-ref">[code]</span></p><p class="locked-note">1 codes</p></li></ul>',
    );
  });

  it("escapes text and never renders raw HTML or unsafe links", () => {
    const html = render({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "<img src=x onerror=alert(1)>" },
            {
              type: "text",
              text: "clic",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
      ],
    });
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<a ");
  });

  it("skips unknown nodes and renders nothing for an empty value", () => {
    expect(render({ type: "doc", content: [{ type: "script" } as never] })).toBe(
      '<div class="guide-document"></div>',
    );
    expect(
      renderToStaticMarkup(<GuideDocumentView doc={null} renderLockedField={() => null} />),
    ).toBe("");
  });
});
