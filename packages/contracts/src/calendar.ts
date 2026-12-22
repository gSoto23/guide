import { z } from "zod";
import type { MemberServiceRequest } from "./extras.js";
import type { ShareStay } from "./share.js";
import type { StayBenefitCode } from "./benefits.js";

/**
 * Feature 018 (contracts/http-api.md): the stay calendar and the stay view. Read-only: Guidesk
 * shows the stays it knows and never changes availability or bookings on any platform.
 */

/** The longest range one calendar read covers, in days (research R1). */
export const CALENDAR_MAX_DAYS = 62;

export const calendarQuerySchema = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
    propertyId: z.uuid().optional(),
    channel: z.string().trim().min(1).max(40).optional(),
    cancelled: z.enum(["true", "false"]).optional(),
  })
  .strict();
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export interface CalendarProperty {
  id: string;
  name: string;
  timeZone: string | null;
}

export interface CalendarStay {
  id: string;
  propertyId: string;
  checkInDate: string;
  checkoutDate: string;
  /** The stay's own times when set, otherwise the property's. */
  checkInTime: string | null;
  checkoutTime: string | null;
  source: "ical" | "manual";
  channel: string;
  status: "active" | "cancelled";
  mayBeBlock: boolean;
  overlaps: boolean;
  guestName: string | null;
  guestCount: number | null;
  bookingReference: string | null;
  marks: {
    linkOpened: boolean;
    waitingRequests: number;
    confirmedExtras: number;
  };
}

export interface CalendarResponse {
  properties: CalendarProperty[];
  stays: CalendarStay[];
}

export interface StayTotal {
  currency: string;
  /** Confirmed add-ons: price × quantity. */
  confirmed: number;
}

/** `GET stays/{stayId}` (FR-008 to FR-014). */
export interface StayOverview {
  stay: CalendarStay & {
    guestNameRemoved: boolean;
    guestDetails: {
      source: "feed" | "host" | null;
      setAt: string | null;
      setBy: string | null;
    };
    /**
     * Spec 039: the stage's public example stay. Anyone with its link opens the guide; it can't be
     * edited or cancelled, only its link changed.
     */
    publicExample: boolean;
  };
  property: CalendarProperty;
  link: ShareStay["link"];
  requests: MemberServiceRequest[];
  totals: StayTotal[];
  /** Owners and admins: may edit guest details and copy links on the Share screen. */
  canManage: boolean;
  /** Spec 028 FR-025, FR-027: the stay's Benefits code, or why it has none. */
  benefitCode: StayBenefitCode;
}
