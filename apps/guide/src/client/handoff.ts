/**
 * Spec 026 (research R3): where the chat's hand-off sends the guest. A stay booked on Airbnb,
 * Booking.com or Vrbo opens that platform's own page; a direct stay opens the host's WhatsApp, or
 * else their email; without a stay (the property link) the reply's text is enough. An emergency
 * reply's card also calls the host's urgent phone.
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

/**
 * Each side of the last `@` encoded on its own, so an `@` inside a quoted local part stays
 * encoded (RFC 6068 §6.2: `mailto:%22not%40me%22@example.org`).
 */
function mailtoAddress(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 0) return encodeURIComponent(email);
  return `${encodeURIComponent(email.slice(0, at))}@${encodeURIComponent(email.slice(at + 1))}`;
}

/** Null without a stay: no card. `none` is a direct stay whose host enabled no channel. */
export function handoffAction(
  channel: HandoffChannel | null,
  contact: HandoffContact,
): HandoffAction | null {
  if (!channel) return null;
  if (channel !== "direct") return { kind: "platform", ...PLATFORMS[channel] };
  // The API validates both; the link still carries only digits and an encoded address.
  const digits = contact.whatsapp?.replace(/\D/g, "");
  if (digits) return { kind: "whatsapp", url: `https://wa.me/${digits}` };
  if (contact.email) return { kind: "email", url: `mailto:${mailtoAddress(contact.email)}` };
  return { kind: "none" };
}

/** A call on the chat's emergency card: its text key and its `tel:` link. */
export interface EmergencyCall {
  key: "chat.call" | "emergency.callHost";
  href: string;
}

/**
 * Spec 026 US5 scenario 4: the emergency card calls the local emergency number first, then the
 * host's urgent phone, which is stored as digits with the country code (research R5).
 */
export function emergencyCalls(number: string | null, urgentPhone: string | null): EmergencyCall[] {
  const calls: EmergencyCall[] = [];
  if (number) calls.push({ key: "chat.call", href: `tel:${number.replace(/[^\d+]/g, "")}` });
  const host = urgentPhone?.replace(/\D/g, "");
  if (host) calls.push({ key: "emergency.callHost", href: `tel:+${host}` });
  return calls;
}
