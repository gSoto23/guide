/**
 * Spec 026 (research R3): where the chat's hand-off sends the guest. A stay booked on Airbnb,
 * Booking.com or Vrbo opens that platform's own page; a direct stay opens the host's WhatsApp, or
 * else their email; without a stay (the property link) the reply's text is enough.
 */
export type HandoffChannel = "airbnb" | "booking" | "vrbo" | "direct";

export interface HandoffContact {
  whatsapp: string | null;
  email: string | null;
}

export type HandoffAction =
  | { kind: "platform"; name: string; url: string }
  | { kind: "whatsapp"; url: string }
  | { kind: "email"; url: string }
  | { kind: "none" };

const PLATFORMS: Record<Exclude<HandoffChannel, "direct">, { name: string; url: string }> = {
  airbnb: { name: "Airbnb", url: "https://www.airbnb.com/guest/messages" },
  booking: { name: "Booking.com", url: "https://secure.booking.com/mytrips.html" },
  vrbo: { name: "Vrbo", url: "https://www.vrbo.com/trips" },
};

/** Null without a stay: no card. `none` is a direct stay whose host enabled no channel. */
export function handoffAction(
  channel: HandoffChannel | null,
  contact: HandoffContact,
): HandoffAction | null {
  if (!channel) return null;
  if (channel !== "direct") return { kind: "platform", ...PLATFORMS[channel] };
  if (contact.whatsapp) return { kind: "whatsapp", url: `https://wa.me/${contact.whatsapp}` };
  if (contact.email) return { kind: "email", url: `mailto:${contact.email}` };
  return { kind: "none" };
}
