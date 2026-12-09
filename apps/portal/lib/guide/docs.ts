import type { GuideDocument } from "@guidesk/contracts";

/** One paragraph per non-empty text: a caption, a document's title, a step's title and line. */
export function paragraphs(...texts: string[]): GuideDocument {
  return {
    type: "doc",
    content: texts
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
  };
}

/** The plain text of each top-level paragraph or heading, in order. */
export function paragraphTexts(doc: GuideDocument | null | undefined): string[] {
  return (doc?.content ?? []).map((block) =>
    "content" in block && block.type !== "bulletList" && block.type !== "orderedList"
      ? (block.content ?? []).map((node) => (node.type === "text" ? node.text : "")).join("")
      : "",
  );
}
