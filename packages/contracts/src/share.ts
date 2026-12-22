import { z } from "zod";

/**
 * The Share screen routes under /properties/{propertyId}/share (feature 004 contracts/http-api.md).
 * Stay link URLs and confirmation codes come only from the step-up routes, never the overview.
 */
export const STAY_LINK_STATUS_VALUES = [
  "not_created",
  "active",
  "device_limit",
  "revoked",
  "ended",
] as const;
export type StayLinkStatus = (typeof STAY_LINK_STATUS_VALUES)[number];

export interface ShareStay {
  stayId: string;
  checkInDate: string;
  checkoutDate: string;
  /** The guest's first name, as Calendario shows it to the same roles (spec 038 FR-024). */
  guestName: string | null;
  channel: string;
  mayBeBlock: boolean;
  /**
   * Spec 040 FR-H11: an Airbnb booking whose code the calendar carries, so the automated message
   * opens its guide; the host sends no personal link.
   */
  opensWithReservation: boolean;
  /** Spec 039: the stage's public example stay; its link can be changed but not turned off. */
  publicExample: boolean;
  link: {
    status: StayLinkStatus;
    devices: number;
    firstOpenedAt: string | null;
    valuesShown: number;
    lockedUntil: string | null;
    lastCopiedAt: string | null;
  };
}

export interface ShareOverview {
  published: boolean;
  propertyName: string;
  propertyLink: { url: string; createdAt: string } | null;
  opensLast30Days: number;
  templates: { es: string; en: string } | null;
  /** Owners and admins only. */
  settings?: { requireConfirmationCode: boolean };
  /** Owners and admins only. */
  stays?: ShareStay[];
  /** Owners and admins only: «Pantalla del televisor» (spec 040 Part I). */
  tv?: ShareTv;
}

/** A browser paired with the house's TV link (spec 040 FR-I09): no address or device detail. */
export interface ShareTvScreen {
  id: string;
  /** A TV's browser shows the page; a screen that only loads images shows the picture. */
  kind: "page" | "image";
  pairedAt: string;
  /** Written at most every 10 minutes. */
  lastSeenAt: string;
}

export interface ShareTv {
  /** The link is created on the first «Copiar enlace». */
  hasLink: boolean;
  /** Whether the next screen needs «Conectar otro televisor» first (C2). */
  needsWindow: boolean;
  /** While «Conectar otro televisor» lets one screen pair. */
  pairingOpenUntil: string | null;
  screens: ShareTvScreen[];
  /** How many screens may be paired at once (5). */
  limit: number;
}

export interface TvLinkCopy {
  url: string;
}

export const replaceTvLinkSchema = z.object({ confirm: z.literal(true) }).strict();

export interface TvPairingWindow {
  pairingOpenUntil: string;
}

export const regeneratePropertyLinkSchema = z.object({ confirm: z.literal(true) }).strict();

export const shareSettingsSchema = z.object({ requireConfirmationCode: z.boolean() }).strict();
export type ShareSettingsBody = z.infer<typeof shareSettingsSchema>;

export interface StayLinkCopy {
  url: string;
  confirmationCode: string | null;
}

export const stayMessageSchema = z
  .object({ language: z.enum(["es", "en"]), withValues: z.boolean().default(false) })
  .strict();
export type StayMessageBody = z.infer<typeof stayMessageSchema>;

export interface StayMessage {
  text: string;
}
