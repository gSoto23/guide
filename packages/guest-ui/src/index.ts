/**
 * The guest page's parts (spec 032c R1): the guide renders them in its documents, and the host's
 * preview renders the same parts in a frame, so the preview cannot drift from what guests see.
 */
export * from "./components/benefits.js";
export {
  CodePlaceholder,
  ItemList,
  MapPills,
  sectionTitle,
  WhatsAppButton,
  WhatsAppLink,
} from "./components/content.js";
export { EmergencyAddress, HealthCenterCard, UrgentContact } from "./components/emergency.js";
export { CopyButton, drawsMap, mapEmbedUrl } from "./components/home.js";
export { GuestFrame, guideChrome, type GuestTab, type GuideChrome } from "./frame.js";
export { createGuestTranslator, type GuestLocale, type Translate } from "./i18n.js";
export { GuestHome, GuestSection, type GuestPageProps } from "./pages.js";
export { GuestViewContext, type GuestViewState } from "./view-state.js";
