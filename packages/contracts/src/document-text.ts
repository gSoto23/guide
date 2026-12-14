/**
 * Reading a guide document: its text, length, locked fields and links. No zod here: the guest
 * page's parts import these from "@guidesk/contracts/document-text", so the host's preview keeps
 * zod out of the browser bundle (spec 032c, like "./values").
 */
import type { GuideBlock, GuideDocument, GuideInline, GuideListItem } from "./guide-document.js";

/** Walks every inline node in reading order, with a callback at the end of each block. */
function walk(
  doc: GuideDocument,
  onInline: (node: GuideInline) => void,
  onBlockEnd: () => void,
): void {
  const visitBlock = (block: GuideBlock | GuideListItem): void => {
    if (block.type === "paragraph" || block.type === "heading") {
      for (const inline of block.content ?? []) onInline(inline);
      onBlockEnd();
      return;
    }
    for (const child of block.content) visitBlock(child);
  };
  for (const block of doc.content) visitBlock(block);
}

/** Plain text, one line per block; hard breaks are new lines and locked fields `[locked]`. */
export function documentPlainText(doc: GuideDocument): string {
  const lines: string[] = [];
  let current = "";
  walk(
    doc,
    (node) => {
      if (node.type === "text") current += node.text;
      else if (node.type === "hardBreak") current += "\n";
      else current += "[locked]";
    },
    () => {
      lines.push(current);
      current = "";
    },
  );
  return lines.join("\n");
}

/** Characters of text, for the 20,000-character limit (FR-010). */
export function documentTextLength(doc: GuideDocument): number {
  let length = 0;
  walk(
    doc,
    (node) => {
      if (node.type === "text") length += node.text.length;
    },
    () => undefined,
  );
  return length;
}

/** The locked fields a document references, in order, without repeats. */
export function documentLockedFieldIds(doc: GuideDocument): string[] {
  const ids: string[] = [];
  walk(
    doc,
    (node) => {
      if (node.type === "lockedField" && !ids.includes(node.attrs.fieldId))
        ids.push(node.attrs.fieldId);
    },
    () => undefined,
  );
  return ids;
}

/** Every link address in a document, in order, without repeats. */
export function documentLinks(doc: GuideDocument): string[] {
  const links: string[] = [];
  walk(
    doc,
    (node) => {
      if (node.type !== "text") return;
      for (const mark of node.marks ?? []) {
        if (mark.type === "link" && !links.includes(mark.attrs.href)) links.push(mark.attrs.href);
      }
    },
    () => undefined,
  );
  return links;
}

/** A document with one paragraph per line of `text`, for drafted content. */
export function documentFromPlainText(text: string): GuideDocument {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
  return {
    type: "doc",
    content: paragraphs.map((block) => {
      const lines = block.split("\n");
      const content: GuideInline[] = [];
      lines.forEach((line, index) => {
        if (index > 0) content.push({ type: "hardBreak" });
        if (line.length > 0) content.push({ type: "text", text: line });
      });
      return { type: "paragraph", content };
    }),
  };
}
