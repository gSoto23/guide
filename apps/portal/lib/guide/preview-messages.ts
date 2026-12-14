import type es from "@guidesk/i18n/messages/es.json";

type Catalog = typeof es;

/**
 * The messages the preview's guide article reads (spec 032b FR-023): section names, the check-in
 * card, facts and recommendation labels. The page passes them for both languages, so a preview in
 * English shows the guest's labels in English while the host's screen stays in their language.
 */
export function previewArticleMessages(catalog: Catalog) {
  return {
    guide: {
      sections: catalog.guide.sections,
      preview: catalog.guide.preview,
      facts: catalog.guide.facts,
      recommendation: { categories: catalog.guide.recommendation.categories },
      editor: { lockedField: catalog.guide.editor.lockedField },
    },
    properties: { house: { access: { method: catalog.properties.house.access.method } } },
  };
}

export type PreviewArticleMessages = Record<"es" | "en", ReturnType<typeof previewArticleMessages>>;
