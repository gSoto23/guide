import { Fragment, type ReactNode } from "react";

/**
 * Renders a guide document (feature 003 research R2) as React elements, never as raw HTML, so
 * nothing in content can run as a script (SEC-11, AC-SEC-008). The same renderer serves the
 * portal's preview and, in spec 004, the guest guide.
 *
 * The document types are structural, matching `@guidesk/contracts` `GuideDocument`, so this
 * package keeps no dependency on the contracts.
 */
type Mark = { type: "bold" } | { type: "italic" } | { type: "link"; attrs: { href: string } };
type Inline =
  | { type: "text"; text: string; marks?: Mark[] }
  | { type: "hardBreak" }
  | { type: "lockedField"; attrs: { fieldId: string } };
interface TextBlock {
  type: "paragraph" | "heading";
  attrs?: { level: 3 | 4 };
  content?: Inline[];
}
interface List {
  type: "bulletList" | "orderedList";
  attrs?: { start: number };
  content: { type: "listItem"; content: (TextBlock | List)[] }[];
}
export interface RenderableDocument {
  type: "doc";
  content: (TextBlock | List)[];
}

export interface GuideDocumentViewProps {
  doc: RenderableDocument | null | undefined;
  /** How a locked-field reference shows: the field's label, or its value where spec 004 allows it. */
  renderLockedField: (fieldId: string) => ReactNode;
  /**
   * Spec 036b FR-016 (G-07): what follows a paragraph that holds locked fields (the guest's note on
   * how to see them), so the sentence stays whole. Optional; nothing follows without it.
   */
  renderLockedNote?: ((fieldIds: string[]) => ReactNode) | undefined;
  className?: string;
}

interface Renderers {
  lockedField: GuideDocumentViewProps["renderLockedField"];
  lockedNote: GuideDocumentViewProps["renderLockedNote"];
}

const SAFE_PROTOCOLS = new Set(["https:", "http:", "mailto:", "tel:"]);

function safeHref(href: string): string | null {
  try {
    return SAFE_PROTOCOLS.has(new URL(href).protocol) ? href : null;
  } catch {
    return null;
  }
}

function renderInline(node: Inline, key: number, lockedField: Renderers["lockedField"]): ReactNode {
  if (node.type === "hardBreak") return <br key={key} />;
  if (node.type === "lockedField") {
    return (
      <span key={key} className="locked-field-ref">
        {lockedField(node.attrs.fieldId)}
      </span>
    );
  }
  let element: ReactNode = node.text;
  const marks = node.marks ?? [];
  if (marks.some((mark) => mark.type === "italic")) element = <em>{element}</em>;
  if (marks.some((mark) => mark.type === "bold")) element = <strong>{element}</strong>;
  const link = marks.find((mark): mark is Extract<Mark, { type: "link" }> => mark.type === "link");
  const href = link ? safeHref(link.attrs.href) : null;
  if (href) {
    element = (
      <a href={href} rel="noopener noreferrer nofollow" target="_blank">
        {element}
      </a>
    );
  }
  return <span key={key}>{element}</span>;
}

function renderBlock(block: TextBlock | List, key: number, render: Renderers): ReactNode {
  const inline = (content: Inline[] | undefined) =>
    (content ?? []).map((node, index) => renderInline(node, index, render.lockedField));
  switch (block.type) {
    case "paragraph": {
      const fieldIds = (block.content ?? []).flatMap((node) =>
        node.type === "lockedField" ? [node.attrs.fieldId] : [],
      );
      const note = fieldIds.length > 0 && render.lockedNote ? render.lockedNote(fieldIds) : null;
      return note ? (
        <Fragment key={key}>
          <p>{inline(block.content)}</p>
          {note}
        </Fragment>
      ) : (
        <p key={key}>{inline(block.content)}</p>
      );
    }
    case "heading":
      return block.attrs?.level === 4 ? (
        <h4 key={key}>{inline(block.content)}</h4>
      ) : (
        <h3 key={key}>{inline(block.content)}</h3>
      );
    case "bulletList":
    case "orderedList": {
      const items = block.content.map((item, index) => (
        <li key={index}>
          {item.content.map((child, childIndex) => renderBlock(child, childIndex, render))}
        </li>
      ));
      return block.type === "bulletList" ? (
        <ul key={key}>{items}</ul>
      ) : (
        <ol key={key} start={block.attrs?.start}>
          {items}
        </ol>
      );
    }
    default:
      return null;
  }
}

/** A guide document as React elements. Unknown nodes are skipped. */
export function GuideDocumentView({
  doc,
  renderLockedField,
  renderLockedNote,
  className,
}: GuideDocumentViewProps) {
  if (!doc || doc.type !== "doc") return null;
  const render: Renderers = { lockedField: renderLockedField, lockedNote: renderLockedNote };
  return (
    <div className={className ?? "guide-document"}>
      {doc.content.map((block, index) => renderBlock(block, index, render))}
    </div>
  );
}
