import { z } from "zod";

/**
 * Spec 030 shapes (contracts/bookings-api.md): zod for inputs, TypeScript for views. No view has a
 * field for the guest's name, number, stay, house, guide link or stay link. Dates are `YYYY-MM-DD`
 * and times `HH:MM`, in the business's time zone.
 */
const publicIdSchema = z.string().regex(/^[a-z2-7]{26}$/);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/**
 * Control characters (C0 but the line break, DEL, C1) and the bidi controls U+202A–U+202E and
 * U+2066–U+2069: refused in free text sent to WhatsApp (V-05), so nobody can hide or reorder what
 * the business reads, and PostgreSQL never sees a NUL.
 */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const UNSAFE_TEXT = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;

/** The guest's note: a form post's line breaks (`\r\n`) read as `\n`. */
const noteSchema = z
  .string()
  .transform((value) => value.replace(/\r\n?/g, "\n"))
  .pipe(
    z
      .string()
      .trim()
      .min(1)
      .max(300)
      .refine((value) => !UNSAFE_TEXT.test(value), { message: "unsafe_characters" }),
  );

/** `POST v1/guest/bookings`, as JSON or urlencoded from the page without script. */
export const guestBookingSchema = z
  .object({
    publicId: publicIdSchema,
    businessId: z.uuid(),
    date: z.iso.date(),
    time: timeSchema.optional(),
    party: z.coerce.number().int().min(1).max(20).optional(),
    note: noteSchema.optional(),
  })
  .strict();
export type GuestBookingBody = z.infer<typeof guestBookingSchema>;

/** The stay's guide: the query of `GET v1/guest/bookings` and the body of a guest action. */
export const guestBookingStaySchema = z.object({ publicId: publicIdSchema }).strict();

/** `POST v1/guest/bookings/:bookingId/{accept,decline,cancel}` (R1, FR-018, FR-019). */
export const GUEST_BOOKING_ACTIONS = ["accept", "decline", "cancel"] as const;
export type GuestBookingAction = (typeof GUEST_BOOKING_ACTIONS)[number];

/** `POST v1/provider/businesses/:businessId/bookings/:bookingId/propose`. */
export const providerBookingProposeSchema = z
  .object({ date: z.iso.date(), time: timeSchema.optional() })
  .strict();
export type ProviderBookingProposeBody = z.infer<typeof providerBookingProposeSchema>;

export const PROVIDER_BOOKING_VIEWS = ["answer", "upcoming", "past"] as const;
export type ProviderBookingListView = (typeof PROVIDER_BOOKING_VIEWS)[number];
export const providerBookingsQuerySchema = z
  .object({ view: z.enum(PROVIDER_BOOKING_VIEWS) })
  .strict();

/** The guest-facing status (data model, "Views computed on read"). */
export type BookingGuestStatus =
  "pending" | "proposed" | "confirmed" | "past" | "came" | "declined" | "unconfirmed" | "cancelled";

export type BookingReason = "no_space" | "guest" | "stay_changed" | "business_out";

export interface BookingProposal {
  date: string;
  time: string | null;
}

export interface GuestBookingView {
  id: string;
  businessId: string;
  businessName: string;
  date: string;
  time: string | null;
  party: number | null;
  status: BookingGuestStatus;
  reason: BookingReason | null;
  proposal: BookingProposal | null;
  createdAt: string;
  /** What the guest may do now (R1): a proposal accepts, declines or cancels; else cancel. */
  actions: GuestBookingAction[];
}

/** `POST v1/guest/bookings`: 201, or 200 for a repeat within 60 seconds. */
export interface GuestBookingCreated {
  booking: GuestBookingView;
  whatsappUrl: string;
}

export type ProviderBookingStatus =
  | "pending"
  | "proposed"
  | "confirmed"
  | "unconfirmed"
  | "declined"
  | "cancelled"
  | "came"
  | "no_show";

export interface ProviderBookingRow {
  id: string;
  date: string;
  time: string | null;
  party: number | null;
  status: ProviderBookingStatus;
  /** Confirmed, past its time and with no purchase. */
  past: boolean;
  arrivedAt: string;
  /** The business's proposal while the booking is proposed («Propuesta: 1:00 p. m.»). */
  proposal: BookingProposal | null;
}

export interface ProviderBookingList {
  items: ProviderBookingRow[];
  counts: Record<ProviderBookingListView, number>;
}

export interface ProviderBookingView extends ProviderBookingRow {
  note: string | null;
  /** The code as on the validation result. */
  code: string;
  codeValidUntil: string;
  reason: BookingReason | null;
  answeredAt: string | null;
  actions: ("confirm" | "propose" | "decline" | "no_show" | "visit")[];
  asks: { time: boolean; party: boolean };
}

/** `GET v1/provider/booking-links/:token`. */
export interface ProviderBookingLink {
  businessId: string;
  bookingId: string;
}

/** `POST …/bookings/:bookingId/visit` («Vinieron: registrar»). */
export interface ProviderBookingVisit {
  validationId: string;
  code: string;
}
