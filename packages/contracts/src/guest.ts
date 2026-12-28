import { z } from "zod";
import type { CodeState } from "./benefits.js";
import type { GuideDocument } from "./guide-document.js";
import type { GuestMapLinks } from "./maps.js";
import {
  BENEFIT_VALUES,
  LOCKED_FIELD_KIND_VALUES,
  RECOMMENDATION_CATEGORY_VALUES,
  SECTION_KIND_VALUES,
} from "./values.js";

/** The optional `lang` query of the public guest routes. */
export const guestLanguageQuerySchema = z
  .object({ lang: z.enum(["es", "en"]).optional() })
  .strict();

/**
 * Guest routes under /api/v1/guest (feature 004 contracts/http-api.md). Reached only through the
 * guide origin; no member session. Locked values appear only in `RevealResponse`.
 */
type GuestLanguage = "es" | "en";

const publicIdSchema = z.string().regex(/^[a-z2-7]{26}$/);
const stayTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const guestGuideQuerySchema = z.object({ lang: z.enum(["es", "en"]).optional() }).strict();

export interface GuestMedia {
  kind: "image" | "video" | "document";
  /** Stable guest address that redirects to a short-lived signed URL (research R11). */
  url: string;
  /** Smaller image variant for narrow screens, when it exists. */
  smallUrl: string | null;
  width: number | null;
  height: number | null;
  /** Spec 026: a document's size, for «PDF · 1,2 MB». */
  bytes?: number;
}

export interface GuestRecommendation {
  name: string;
  category: (typeof RECOMMENDATION_CATEGORY_VALUES)[number];
  url: string | null;
  address: string | null;
  /** True when the host declared a commission, discount, or other benefit (FR-008, PC-07). */
  benefit: boolean;
  benefitKind: (typeof BENEFIT_VALUES)[number] | null;
  personalTip: boolean;
}

export interface GuestItem {
  id: string;
  kind: "text" | "image" | "video" | "recommendation" | "fact" | "step" | "document";
  /** The language this item is shown in; differs from the guide language when untranslated. */
  language: GuestLanguage;
  translated: boolean;
  doc: GuideDocument | null;
  fact?: {
    key: "check_in_time" | "checkout_time" | "max_guests" | "address";
    value: string | null;
  };
  media?: GuestMedia | null;
  recommendation?: GuestRecommendation;
}

export interface GuestSection {
  id: string;
  kind: (typeof SECTION_KIND_VALUES)[number];
  title: string | null;
  /** Spec 032b R2: the block's background photo, an image. */
  cover: GuestMedia | null;
  items: GuestItem[];
}

export interface GuestLockedField {
  id: string;
  kind: (typeof LOCKED_FIELD_KIND_VALUES)[number];
  label: string;
  /** False when the published guide references a field that has no value (edge case). */
  set: boolean;
}

/** The public guide in one language (FR-003 to FR-018). Never carries a locked value. */
export interface GuestGuide {
  /**
   * Spec 040 FR-H05: `stay` for a working session of this house; `house` otherwise, with only the
   * house's name, cover, zone, languages and Emergencias (the emergency section, number, health
   * center and urgent phone), every other part empty. `benefits` (ADR-0017): a session whose stay
   * window closed but whose Benefits still work, to 30 days after checkout; the house view plus the
   * stay's own Benefits code.
   */
  access: "stay" | "benefits" | "house";
  publicId: string;
  language: GuestLanguage;
  languages: GuestLanguage[];
  primaryLanguage: GuestLanguage;
  propertyName: string;
  /**
   * Spec 026 FR-001: the zone under the name, «Zapote, San José» (distrito and cantón) in Costa
   * Rica, else the city and region; null when unknown.
   */
  zone: string | null;
  timeZone: string;
  country: string | null;
  emergencyNumber: string | null;
  facts: {
    checkInTime: string | null;
    checkoutTime: string | null;
    maxGuests: number | null;
    address: string | null;
  };
  publishedAt: string | null;
  sections: GuestSection[];
  lockedFields: GuestLockedField[];
  /**
   * The Wi-Fi network, and the password only when the host made it public (FR-018); otherwise
   * `fieldId` is the locked field the stay link reveals.
   */
  wifi: { network: string | null; fieldId: string | null; password: string | null };
  /** Spec 026: the check-in card (FR-002). `fieldId` only for a code that is set. */
  checkIn: {
    rows: { method: "keybox" | "gate" | "in_person" | "reception"; fieldId: string | null }[];
    note: string | null;
    /** The arrival block, when it has steps. */
    stepsSectionId: string | null;
  };
  /**
   * Spec 028 FR-009, FR-010: Guidesk Benefits, or null when the house has no pin or no business in
   * its country is in the network with a current offer (Q12). Since spec 040 (FR-H09) the code is
   * the session stay's own; the house view gets null.
   */
  benefits: { code: CodeState } | null;
  /**
   * Spec 044 FR-C06: «Compartir con tu grupo», for a session the stay link or the booking's code
   * opened, while the stay's Benefits work; null otherwise (the house view, a TV session, a session
   * of unknown origin). `codeRequired`: the others will need the confirmation code. The link itself
   * is fetched when the sheet opens, never here.
   */
  share: { codeRequired: boolean } | null;
  /** Spec 026: «Cómo llegar» (FR-004, FR-005); null when the house has no address and no pin. */
  address: { printed: string; copyLine: string } | null;
  map:
    | (GuestMapLinks & {
        /** With a pin; the guide builds the Embed URL from it and its own key (research R6). */
        plusCode: string | null;
      })
    | null;
  /** Spec 026: the nearest health center the host entered (FR-015). */
  healthCenter: {
    name: string;
    hours: string | null;
    phone: string | null;
    /** Straight-line distance from the house, rounded (research R17). */
    distanceKm: number | null;
    directionsUrl: string | null;
  } | null;
  /** Spec 026: the host's enabled request channels and urgent phone (FR-024). */
  contact: { whatsapp: string | null; email: string | null; urgentPhone: string | null };
  /**
   * Spec 032a Q6: which channels this house's extras requests can use (the house's own channel
   * first, then the workspace's). Flags only: the API builds the link after saving a request.
   */
  extrasChannels: { whatsapp: boolean; email: boolean };
  /** Spec 026: block tiles (FR-007); every section but emergency, with its first photo. */
  blocks: {
    id: string;
    kind: (typeof SECTION_KIND_VALUES)[number];
    title: string | null;
    /** Spec 036b FR-013: the large variant's stored size, for `srcset`. */
    photo: {
      url: string;
      smallUrl: string | null;
      width: number | null;
      height: number | null;
      alt: string;
    } | null;
  }[];
  /** Feature 008: whether the property has visible extras. */
  extras: { visible: boolean };
  /** Feature 015: show the "Made with Guidesk" credit (Free-plan workspaces only). */
  credit: boolean;
  /** Feature 016: the property's cover photo, with the host's description. */
  cover: {
    url: string;
    smallUrl: string | null;
    width: number | null;
    height: number | null;
    alt: string;
  } | null;
}

/**
 * What a browser without a working stay session sees (spec 040 FR-H05): the house's name, cover,
 * zone and languages, and Emergencias (the emergency section, the emergency number, the health
 * center and the host's urgent phone and WhatsApp). Every other part is empty. A whitelist: a field
 * added to the guide later stays out until it is named here.
 */
/**
 * After the stay window closes and until 30 days after checkout (ADR-0017): the house view and the
 * stay's own Benefits card, nothing else of the guide.
 */
export function benefitsView(full: GuestGuide): GuestGuide {
  return { ...houseView(full), access: "benefits", benefits: full.benefits, share: full.share };
}

export function houseView(full: GuestGuide): GuestGuide {
  return {
    access: "house",
    publicId: full.publicId,
    language: full.language,
    languages: full.languages,
    primaryLanguage: full.primaryLanguage,
    propertyName: full.propertyName,
    zone: full.zone,
    timeZone: full.timeZone,
    country: full.country,
    emergencyNumber: full.emergencyNumber,
    facts: { checkInTime: null, checkoutTime: null, maxGuests: null, address: null },
    publishedAt: null,
    sections: full.sections.filter((section) => section.kind === "emergency"),
    lockedFields: [],
    wifi: { network: null, fieldId: null, password: null },
    checkIn: { rows: [], note: null, stepsSectionId: null },
    address: null,
    map: null,
    healthCenter: full.healthCenter,
    contact: {
      whatsapp: full.contact.whatsapp,
      email: null,
      urgentPhone: full.contact.urgentPhone,
    },
    extrasChannels: { whatsapp: false, email: false },
    blocks: [],
    extras: { visible: false },
    credit: full.credit,
    cover: full.cover,
    benefits: null,
    share: null,
  };
}

export const stayExchangeSchema = z.object({ token: stayTokenSchema }).strict();
export type StayExchangeBody = z.infer<typeof stayExchangeSchema>;

/**
 * `ended`: the stay is over. `inactive`: the host turned the link off, or the stay was cancelled,
 * before its end (spec 040 FR-H05). `device_limit`: 30 devices already opened it.
 */
export type StayNotice = null | "ended" | "inactive" | "device_limit";

export interface StayExchangeResponse {
  guideUrl: string;
  notice: StayNotice;
}

/**
 * Spec 040 FR-H01: the house link with Airbnb's confirmation code. The API checks the code's form
 * itself (`airbnbReference`), so a malformed one gets the same «no valid code» answer.
 */
export const reservationExchangeSchema = z
  .object({ publicId: publicIdSchema, reference: z.string().max(32) })
  .strict();
export type ReservationExchangeBody = z.infer<typeof reservationExchangeSchema>;

export type ReservationExchangeResponse =
  | { result: "open"; guideUrl: string; notice: StayNotice }
  /** Not in the calendar yet (FR-H03): the page tries again on its own schedule. */
  | { result: "waiting" }
  /** No valid code, or the stay's link was revoked: «Abre el enlace…». */
  | { result: "invalid" };

/**
 * Spec 040 Part I: the guide server sends the TV link in a body, never in an API path (FR-I07).
 * The API normalises it (dashes, case) before it hashes it.
 */
export const tvLinkSchema = z.object({ link: z.string().min(1).max(40) }).strict();
export type TvLinkBody = z.infer<typeof tvLinkSchema>;

/** «Usar este televisor» (FR-I02): what the guide does next. */
export interface TvPairResponse {
  screen: "paired" | "closed" | "full";
}

/** What the TV's page shows (FR-I06): never a guest's name or dates. */
export interface TvView {
  name: string;
  zone: string | null;
  /** A short-lived signed address of the photo's large variant, so the page names no guide link. */
  cover: { url: string; alt: string } | null;
  /**
   * `paired`: this browser is the house's TV. `pair`: it may pair now with «Usar este televisor».
   * `closed`: the host must press «Conectar otro televisor» first. `full`: five screens are paired.
   */
  screen: "paired" | "pair" | "closed" | "full";
  /** The stay's QR (a ticket), only on a paired screen during a stay. */
  qr: { size: number; path: string } | null;
}

/** The ticket in the TV's QR (FR-I05), posted by `/t/`'s script. */
export const tvTicketExchangeSchema = z.object({ ticket: z.string().min(1).max(100) }).strict();
export type TvTicketExchangeBody = z.infer<typeof tvTicketExchangeSchema>;

export const guestSessionQuerySchema = z.object({ publicId: publicIdSchema }).strict();

export interface GuestSession {
  state: "public" | "before" | "inside" | "ended";
  /** In `ended` only: the link was turned off before the stay's end (spec 040 FR-H05). */
  inactive?: true;
  /**
   * The last day this stay's Benefits work, while they do (founder 2026-12-27, ADR-0017): 30 days
   * after checkout. With `ended`, the guide shows Benefits only.
   */
  benefitsUntil?: string;
  stay?: {
    checkInDate: string;
    checkoutDate: string;
    checkInTime: string | null;
    checkoutTime: string | null;
  };
  opensAt?: string;
  closesAt?: string;
  timeZone?: string;
  codeRequired: boolean;
  verified: boolean;
  lockedUntil: string | null;
  /** Spec 026: the stay's booking channel, in `before` and `inside` only (research R3). */
  channel?: BookingChannel;
}

export const BOOKING_CHANNEL_VALUES = ["airbnb", "booking", "vrbo", "direct"] as const;
export type BookingChannel = (typeof BOOKING_CHANNEL_VALUES)[number];

export const guestVerifySchema = z
  .object({ publicId: publicIdSchema, code: z.string().trim().min(1).max(20) })
  .strict();
export type GuestVerifyBody = z.infer<typeof guestVerifySchema>;

export const guestRevealSchema = z.object({ publicId: publicIdSchema, fieldId: z.uuid() }).strict();
export type GuestRevealBody = z.infer<typeof guestRevealSchema>;

export interface RevealResponse {
  value: string;
}

/** Spec 044 FR-C04: the session's own stay link, to share with the group. The URL only. */
export const guestShareLinkSchema = z.object({ publicId: publicIdSchema }).strict();
export type GuestShareLinkBody = z.infer<typeof guestShareLinkSchema>;

export interface GuestShareLinkResponse {
  url: string;
}

export const guestOpenSchema = z
  .object({ publicId: publicIdSchema, kind: z.enum(["property", "stay"]) })
  .strict();
export type GuestOpenBody = z.infer<typeof guestOpenSchema>;
