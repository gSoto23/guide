import { mailtoUrl, whatsAppUrl } from "../maps/links.js";
import { textHasCode } from "../properties/house-data.js";

/**
 * The prefilled WhatsApp text and email of an extras request (spec 026, FR-013, research R7). They
 * name the house, the extra, the date and time and the note, and never carry an access code or the
 * stay link: a note holding one of the house's codes is left out.
 */
export interface RequestMessageInput {
  language: "es" | "en";
  houseName: string;
  extraName: string;
  /** YYYY-MM-DD, as requested. */
  date: string | null;
  /** HH:MM, as requested. */
  time: string | null;
  quantity: number;
  note: string | null;
  guestName: string | null;
}

const TEXT = {
  es: {
    hello: (house: string, guest: string | null) =>
      guest ? `Hola, soy ${guest}, huésped de ${house}.` : `Hola, te escribo desde ${house}.`,
    ask: (extra: string) => `Quisiera pedir: ${extra}.`,
    quantity: (count: number) => `Cantidad: ${count}`,
    date: (date: string) => `Fecha: ${date}`,
    time: (time: string) => `Hora: ${time}`,
    note: (note: string) => `Nota: ${note}`,
    hiddenNote: "Nota: (nota con un código, no incluida)",
    footer: "Lo pedí desde la guía de la casa.",
    subject: (extra: string, house: string) => `Pedido: ${extra} · ${house}`,
  },
  en: {
    hello: (house: string, guest: string | null) =>
      guest ? `Hi, I'm ${guest}, a guest at ${house}.` : `Hi, I'm writing from ${house}.`,
    ask: (extra: string) => `I'd like to request: ${extra}.`,
    quantity: (count: number) => `Quantity: ${count}`,
    date: (date: string) => `Date: ${date}`,
    time: (time: string) => `Time: ${time}`,
    note: (note: string) => `Note: ${note}`,
    hiddenNote: "Note: (a note with a code, not included)",
    footer: "I requested it from the house guide.",
    subject: (extra: string, house: string) => `Request: ${extra} · ${house}`,
  },
} as const;

/** «sábado, 12 de diciembre de 2026» / "Saturday, December 12, 2026" (a calendar date, no zone). */
export function longDate(date: string, language: "es" | "en"): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(language === "es" ? "es-CR" : "en-US", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, month! - 1, day!, 12)));
}

/** The message body; `codes` are the house's stored codes, compared in memory only. */
export function requestText(input: RequestMessageInput, codes: readonly string[]): string {
  const text = TEXT[input.language];
  const lines = [text.hello(input.houseName, input.guestName), "", text.ask(input.extraName)];
  if (input.quantity > 1) lines.push(text.quantity(input.quantity));
  if (input.date) lines.push(text.date(longDate(input.date, input.language)));
  if (input.time) lines.push(text.time(input.time));
  if (input.note)
    lines.push(textHasCode(input.note, codes) ? text.hiddenNote : text.note(input.note));
  lines.push("", text.footer);
  return lines.join("\n");
}

export function requestSubject(input: RequestMessageInput): string {
  return TEXT[input.language].subject(input.extraName, input.houseName);
}

/** The link that opens the prefilled message on the chosen channel, or null when it is off. */
export function requestChannelUrl(
  channel: "whatsapp" | "email",
  contact: { whatsapp: string | null; email: string | null },
  input: RequestMessageInput,
  codes: readonly string[],
): string | null {
  if (channel === "whatsapp") {
    return contact.whatsapp ? whatsAppUrl(contact.whatsapp, requestText(input, codes)) : null;
  }
  return contact.email
    ? mailtoUrl(contact.email, requestSubject(input), requestText(input, codes))
    : null;
}
