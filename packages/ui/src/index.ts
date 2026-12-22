/** Shared UI for the portal and, from spec 004, the guest guide. */
export const UI_PACKAGE = "@guidesk/ui";
export {
  GuideDocumentView,
  type GuideDocumentViewProps,
  type RenderableDocument,
} from "./guide-renderer/guide-document.js";
export { Icon } from "./icons/icon.js";
export * from "./icons/data.js";
export { ICONS, SECTION_ICONS, sectionIcon, type IconName } from "./icons/registry.js";
export { BrandMark, Illustration } from "./illustrations/illustration.js";
export { WhatsAppGlyph } from "./brands/whatsapp.js";
export { MapMark } from "./brands/map-mark.js";
export { MAP_MARKS, type MapBrand } from "./brands/map-marks.js";
export { PlatformMark } from "./brands/platform-mark.js";
export * from "./illustrations/data.js";
export { ILLUSTRATIONS, type IllustrationName } from "./illustrations/registry.js";
export { SECTION_ICON_DATA, sectionIconData } from "./icons/sections.js";
