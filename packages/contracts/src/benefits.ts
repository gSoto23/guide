import { z } from "zod";
import type { businessCategorySchema, businessHoursSchema } from "./admin.js";
import type { GuestMapLinks } from "./maps.js";
import { BENEFITS_RADIUS_VALUES, QR_PATH_PATTERN } from "./values.js";

export { BENEFITS_RADIUS_VALUES, QR_PATH_PATTERN };

type BusinessCategory = z.infer<typeof businessCategorySchema>;
type BusinessHours = z.infer<typeof businessHoursSchema>;
type Weekday = keyof BusinessHours;
type HoursRange = BusinessHours[Weekday][number];

/**
 * Spec 036b FR-017: a business's week, matching days in a row grouped, and when it next opens or
 * closes on the house's clock (`summarizeHours` in the domain package).
 */
export interface GuestHoursSummary {
  groups: { days: Weekday[]; ranges: HoursRange[] | "closed" }[];
  next: { kind: "opens" | "closes"; day: "today" | "tomorrow" | Weekday; time: string } | null;
}

/**
 * Spec 028: Guidesk Benefits for guests and the code on the host's stay page (contracts/api.md).
 * Dates are `YYYY-MM-DD` in the property's time zone; money is whole colones.
 */

/** A QR as data: an SVG path of 1×1 modules on a `size` grid (research R8). Never markup. */
export interface QrData {
  size: number;
  path: string;
}

export type CodeState =
  | { state: "active"; code: string; validUntil: string; qr: QrData }
  | { state: "upcoming"; validFrom: string }
  | { state: "expired"; validUntil: string }
  | { state: "none" };

export interface GuestPhoto {
  /** The large variant. */
  url: string;
  /** Spec 036b FR-013: the small variant, and the large one's stored size, for `srcset`. */
  smallUrl: string | null;
  width: number | null;
  height: number | null;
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

/** A distance chip, or «Todo el país». */
export type BenefitsScope = (typeof BENEFITS_RADIUS_VALUES)[number] | "country";

/** The query of `GET v1/guest/guides/:publicId/benefits` (FR-011a, FR-011b). */
export const guestBenefitsQuerySchema = z
  .object({
    scope: z
      .enum(["10", "25", "50", "100", "country"])
      .default("10")
      .transform((value): BenefitsScope =>
        value === "country" ? value : (Number(value) as (typeof BENEFITS_RADIUS_VALUES)[number]),
      ),
    category: z.enum(["food", "tours", "souvenirs"]).optional(),
    page: z.coerce.number().int().min(1).max(50).default(1),
  })
  .strict();
export type GuestBenefitsQuery = z.infer<typeof guestBenefitsQuerySchema>;

export interface BenefitsGroup {
  category: BusinessCategory;
  /** Every business of this category in the scope, not only the ones listed. */
  total: number;
  businesses: BenefitsBusinessCard[];
}

/** `GET v1/guest/guides/:publicId/benefits`. */
export interface GuestBenefits {
  propertyLinkCode: CodeState;
  scope: BenefitsScope;
  /** Null for «Todos». */
  category: BusinessCategory | null;
  /**
   * Under «Todos», the categories with businesses in the scope, at most 6 each; in one category,
   * that category's page of 24. Empty when nothing is in the scope.
   */
  groups: BenefitsGroup[];
  page: number;
  hasMore: boolean;
  /** The chip after this distance, for the empty message; null after 100 km and for the country. */
  nextRadius: (typeof BENEFITS_RADIUS_VALUES)[number] | null;
}

/** `GET v1/guest/guides/:publicId/benefits/businesses/:businessId`. */
export interface GuestBenefitsBusiness extends Omit<BenefitsBusinessCard, "photo"> {
  photos: GuestPhoto[];
  /** Null without hours. */
  openNow: boolean | null;
  hours: BusinessHours;
  /** Spec 036b FR-017: null without hours. */
  hoursSummary: GuestHoursSummary | null;
  /** The written address in Costa Rica order, on one line (directions, the map's placeholder). */
  address: string | null;
  /** Spec 036b FR-017: the same address as printed: the signs, then distrito, cantón, provincia. */
  addressLines: string[];
  pin: { latitude: number; longitude: number } | null;
  /** Spec 038 FR-001: the map apps, from the pin or the address; null without both. */
  map: GuestMapLinks | null;
  links: {
    instagram: string | null;
    tiktok: string | null;
    /**
     * The Google Maps link the guide used before `map`. The API and the guide deploy apart, so it
     * stays for one release (spec 038 research R2); nothing new reads it.
     */
    directions: string | null;
  };
  /** Souvenir shops only: their active souvenirs. */
  souvenirs: { id: string; name: string; points: number; photo: GuestPhoto | null }[] | null;
  propertyLinkCode: CodeState;
  /**
   * Spec 030: what the booking form asks and the business's time zone for its days and times, or
   * null when the business takes no bookings. Never the WhatsApp number, which only the booking
   * route uses. `demo` (spec 031b FR-005): the button shows disabled with a «Demo» note, and the
   * API refuses its bookings.
   */
  booking: { asksTime: boolean; asksParty: boolean; timeZone: string; demo: boolean } | null;
}

export interface PointsEntryView {
  id: string;
  /** Spec 029: a correction of a purchase, either sign. Spec 033b: a redemption Guidesk reversed. */
  kind: "purchase" | "redemption" | "correction" | "reversal";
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
  /** The missing-purchase sheet: the 100 network businesses nearest the house in its country. */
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
  | { missing: "no_pin" | "no_country" | "not_a_stay" | "past_stay" };

/** `PUT v1/workspaces/:ws/stays/:stayId/benefit-code`. */
export const stayBenefitCodePutSchema = z.object({ extendedUntil: isoDate.nullable() }).strict();
export type StayBenefitCodePut = z.infer<typeof stayBenefitCodePutSchema>;

/** `GET v1/workspaces/:ws/properties/:propertyId/benefits`. */
export interface PropertyBenefits {
  /** The zone the pin gives, or null outside every zone (codes then use the country code). */
  zone: { name: string } | null;
  /** FR-027: no pin yet, so no codes («Marca la ubicación de la casa»). */
  needsPin: boolean;
  /** A pin outside every zone and no country: no codes until the address has its country. */
  needsCountry: boolean;
  /** Spec 032a FR-018 adds the channel and guests for «Estadía de hoy». */
  today: {
    stayId: string;
    checkInDate: string;
    checkoutDate: string;
    channel: string;
    guests: number | null;
    code: string | null;
  } | null;
}
