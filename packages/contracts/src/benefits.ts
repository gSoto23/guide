import { z } from "zod";
import type { businessCategorySchema, businessHoursSchema } from "./admin.js";

type BusinessCategory = z.infer<typeof businessCategorySchema>;
type BusinessHours = z.infer<typeof businessHoursSchema>;

/**
 * Spec 028: Guidesk Benefits for guests and the code on the host's stay page (contracts/api.md).
 * Dates are `YYYY-MM-DD` in the property's time zone; money is whole colones.
 */

/** A QR as data: an SVG path of 1×1 modules on a `size` grid (research R8). Never markup. */
export interface QrData {
  size: number;
  path: string;
}
/** What a QR path may contain; anything else is not drawn. */
export const QR_PATH_PATTERN = /^[MhvVHz0-9 ]+$/;

export type CodeState =
  | { state: "active"; code: string; validUntil: string; qr: QrData }
  | { state: "upcoming"; validFrom: string }
  | { state: "expired"; validUntil: string }
  | { state: "none" };

export interface GuestPhoto {
  url: string;
  alt: string;
}

export interface GuestOffer {
  text: string;
  condition: string | null;
}

export interface BenefitsBusinessCard {
  id: string;
  name: string;
  category: BusinessCategory;
  offer: GuestOffer;
  /** Null without both pins. */
  distanceMeters: number | null;
  photo: GuestPhoto | null;
}

/** `GET v1/guest/guides/:publicId/benefits`. */
export interface GuestBenefits {
  zoneName: string;
  propertyLinkCode: CodeState;
  businesses: BenefitsBusinessCard[];
}

/** `GET v1/guest/guides/:publicId/benefits/businesses/:businessId`. */
export interface GuestBenefitsBusiness extends Omit<BenefitsBusinessCard, "photo"> {
  photos: GuestPhoto[];
  /** Null without hours. */
  openNow: boolean | null;
  hours: BusinessHours;
  /** The written address in Costa Rica order. */
  address: string | null;
  pin: { latitude: number; longitude: number } | null;
  links: { instagram: string | null; tiktok: string | null; directions: string | null };
  /** Souvenir shops only: their active souvenirs. */
  souvenirs: { id: string; name: string; points: number; photo: GuestPhoto | null }[] | null;
  propertyLinkCode: CodeState;
}

export interface PointsEntryView {
  id: string;
  kind: "purchase" | "redemption";
  points: number;
  createdAt: string;
  /** Filled once spec 029 links purchases and redemptions. */
  businessName: string | null;
  amountCrc: number | null;
}

/** `GET v1/guest/benefits/me` (stay-link session, no-store). */
export interface GuestBenefitsMe {
  code: CodeState;
  points: { balance: number; entries: PointsEntryView[] };
  canReport: boolean;
  /** The zone's businesses for the missing-purchase sheet. */
  businesses: { id: string; name: string }[];
}

const isoDate = z.iso.date();

/** `POST v1/guest/benefits/missing-purchases`. */
export const missingPurchaseInputSchema = z
  .object({
    publicId: z.string().regex(/^[a-z2-7]{26}$/),
    businessId: z.uuid(),
    purchaseDate: isoDate,
    approxAmountCrc: z
      .number()
      .int()
      .min(1, "amount_out_of_range")
      .max(5_000_000, "amount_out_of_range"),
    note: z.string().trim().max(500, "note_too_long").optional(),
  })
  .strict();
export type MissingPurchaseInput = z.infer<typeof missingPurchaseInputSchema>;

/** The code on the host's stay page (`StayOverview.benefitCode`). */
export type StayBenefitCode =
  | {
      code: string;
      state: "upcoming" | "active" | "expired" | "revoked";
      validUntil: string;
      extendedUntil: string | null;
      maxExtension: string;
      canExtend: boolean;
    }
  | { missing: "no_district" | "no_zone" | "not_a_stay" | "outside_costa_rica" | "past_stay" };

/** `PUT v1/workspaces/:ws/stays/:stayId/benefit-code`. */
export const stayBenefitCodePutSchema = z.object({ extendedUntil: isoDate.nullable() }).strict();
export type StayBenefitCodePut = z.infer<typeof stayBenefitCodePutSchema>;

/** `GET v1/workspaces/:ws/properties/:propertyId/benefits`. */
export interface PropertyBenefits {
  zone: { name: string } | null;
  needsDistrict: boolean;
  outsideCostaRica: boolean;
  today: { stayId: string; checkInDate: string; checkoutDate: string; code: string | null } | null;
}
