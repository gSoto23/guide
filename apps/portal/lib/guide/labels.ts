import type { ItemView, SectionView } from "@guidesk/contracts";

type Translate = (key: string, values?: Record<string, string | number>) => string;

/**
 * A guide topic's name. Topic ids hold a dot («arrival.directions») and the catalogs nest them the
 * same way, since next-intl's build splits message keys on dots; so the name is read by its path.
 * An id without a name shows as itself rather than breaking the screen.
 */
export function topicName(t: Translate & { has(key: string): boolean }, topicId: string): string {
  const key = `topics.${topicId}.name`;
  return t.has(key) ? t(key) : topicId;
}

/** A section's title: the template name, or the custom title in the reader's language. */
export function sectionTitle(
  t: Translate,
  section: Pick<SectionView, "kind" | "title">,
  locale: string,
): string {
  if (section.kind !== "custom") return t(`sections.${section.kind}`);
  const title = section.title ?? {};
  return (locale === "en" ? (title.en ?? title.es) : (title.es ?? title.en)) ?? "";
}

/** The source label of an item (FR-005): who wrote it, or where it came from until reviewed. */
export function sourceLabel(
  t: Translate,
  item: Pick<ItemView, "source" | "sourceDetail" | "reviewed">,
): string {
  if (item.source === "host") return t("source.host");
  if (item.reviewed) return t("source.reviewed");
  switch (item.source) {
    case "document":
      return t("source.document", { file: item.sourceDetail ?? "" });
    case "copy":
      return t("source.copy", { name: item.sourceDetail ?? "" });
    default:
      return t(`source.${item.source}`);
  }
}

/**
 * Whether a document has any text, without loading the contracts package's schemas into the
 * page (bundle budget).
 */
export function documentHasText(doc: unknown): boolean {
  if (!doc || typeof doc !== "object") return false;
  const node = doc as { type?: string; text?: string; content?: unknown[] };
  if (node.type === "text") return Boolean(node.text?.trim());
  if (node.type === "lockedField") return true;
  return Array.isArray(node.content) && node.content.some(documentHasText);
}
