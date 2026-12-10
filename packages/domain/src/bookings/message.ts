import { longDate } from "../extras/messages.js";
import { whatsAppUrl } from "../maps/links.js";

/**
 * The prefilled WhatsApp message to the business (spec 030 FR-007, research D13). Its facts carry
 * no field for the guest's name, the stay, the house or a guide link (SC-003, AC-SEC-006): the
 * business learns the guest's number from WhatsApp itself, and nothing else.
 */
export interface BookingMessageFacts {
  businessName: string;
  /** `YYYY-MM-DD`, the business-local day. */
  date: string;
  /** `HH:MM`, when the business asks the time. */
  time: string | null;
  /** When the business asks the number of people. */
  partySize: number | null;
  note: string | null;
  /** The Benefits code, as printed. */
  code: string;
  /** The booking link for the business, `{portal}/r/{token}`. */
  link: string;
}

const TEXT = {
  es: {
    hello: (business: string) => `Hola, ${business}. Quiero reservar con Guidesk Benefits.`,
    date: (date: string) => `Fecha: ${date}`,
    time: (time: string) => `Hora: ${time}`,
    party: (count: number) => `Personas: ${count}`,
    note: (note: string) => `Nota: ${note}`,
    code: (code: string) => `Código: ${code}`,
    link: (link: string) => `Para confirmar o responder: ${link}`,
  },
  en: {
    hello: (business: string) => `Hi, ${business}. I'd like to book with Guidesk Benefits.`,
    date: (date: string) => `Date: ${date}`,
    time: (time: string) => `Time: ${time}`,
    party: (count: number) => `People: ${count}`,
    note: (note: string) => `Note: ${note}`,
    code: (code: string) => `Code: ${code}`,
    link: (link: string) => `To confirm or answer: ${link}`,
  },
} as const;

export function bookingMessage(language: "es" | "en", facts: BookingMessageFacts): string {
  const text = TEXT[language];
  const lines = [text.hello(facts.businessName), "", text.date(longDate(facts.date, language))];
  if (facts.time) lines.push(text.time(facts.time));
  if (facts.partySize !== null) lines.push(text.party(facts.partySize));
  if (facts.note) lines.push(text.note(facts.note));
  lines.push("", text.code(facts.code), text.link(facts.link));
  return lines.join("\n");
}

/** The `wa.me` link to the business's booking number (digits with the country code). */
export function bookingWhatsAppUrl(digits: string, text: string): string {
  return whatsAppUrl(digits, text);
}
