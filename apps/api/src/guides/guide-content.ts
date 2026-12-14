import type { GuideDocument, MediaView, Recommendation } from "@guidesk/contracts";
import type {
  FACT_KEY_VALUES,
  GUIDE_ITEM_KIND_VALUES,
  SECTION_KIND_VALUES,
} from "@guidesk/contracts/values";
import type { GuideLanguage as Language } from "@guidesk/domain";

/** One item as guests will see it; locked fields stay references (feature 003 FR-054). */
export interface ContentItem {
  id: string;
  kind: (typeof GUIDE_ITEM_KIND_VALUES)[number];
  doc: GuideDocument | null;
  /** The language `doc` is in: the chosen language, or the item's source when untranslated. */
  docLanguage: Language;
  fact?: { key: (typeof FACT_KEY_VALUES)[number]; value: string | null };
  media?: MediaView | null;
  recommendation?: Recommendation;
}

/**
 * A guide's content in one language (the draft, the published guide or a version), with the
 * portal's media views. The guest route and the host's preview both build the guest page from it
 * (spec 032c R2).
 */
export interface GuideContent {
  source: "draft" | "published" | "version";
  versionNumber: number | null;
  language: Language;
  languages: Language[];
  propertyName: string;
  sections: {
    id: string;
    kind: (typeof SECTION_KIND_VALUES)[number];
    title: string | null;
    /** Spec 032b R2: the block's background photo. */
    cover: MediaView | null;
    items: ContentItem[];
  }[];
  /** Spec 032b R6: whether guests read a published guide now. */
  guidePublished: boolean;
}
