import type { NeedsHostReason } from "./policy.js";
import type { Tone } from "./settings.js";

/**
 * The assistant's fixed texts (feature 005 FR-019, research R5): hand-off replies per reason, the
 * pointer to a locked field's section, the greeting, and the emergency card's first line. Reviewed
 * texts in the guide's shown language (Spanish or English), never written by the model. Pending
 * legal review (OQ-35).
 *
 * Feature 007 (research R5): every text has a formal variant ("usted" in Spanish, no exclamation
 * marks or emoji in either language). Spec 025 (research R2): the chat no longer relays messages to
 * the host, so every hand-off keeps its reason-specific opening and sends the guest to the booking
 * platform's messages; nothing promises a reply in the chat.
 */
export type ReplyLanguage = "es" | "en";

/**
 * Spec 026 (research R3): where the guest booked, from the stay's calendar feed; `direct` for a
 * stay the host created or an `other` feed. Null when the chat has no stay (the property link).
 */
export type HandoffChannel = "airbnb" | "booking" | "vrbo" | "direct";

const CHANNEL_NAMES: Record<Exclude<HandoffChannel, "direct">, string> = {
  airbnb: "Airbnb",
  booking: "Booking.com",
  vrbo: "Vrbo",
};

/** The stay's channel from its feed's channel: `other` and no feed are direct stays. */
export function handoffChannelOf(feedChannel: string | null | undefined): HandoffChannel {
  return feedChannel === "airbnb" || feedChannel === "booking" || feedChannel === "vrbo"
    ? feedChannel
    : "direct";
}

type Voice = "es" | "esFormal" | "en";

/** «Escríbele a tu anfitrión por Airbnb.», or the generic platform sentence without a stay. */
function toHost(voice: Voice, channel: HandoffChannel | null, also: boolean): string {
  const name = channel && channel !== "direct" ? CHANNEL_NAMES[channel] : null;
  if (voice === "en") {
    const where = name
      ? `on ${name}`
      : channel === "direct"
        ? "directly"
        : "through your booking platform";
    return `Please ${also ? "also " : ""}message your host ${where}.`;
  }
  const formal = voice === "esFormal";
  const verb = formal ? "Escríbale" : "Escríbele";
  const host = formal ? "su anfitrión" : "tu anfitrión";
  const where = name
    ? ` por ${name}`
    : channel === "direct"
      ? ""
      : ` por los mensajes de la plataforma de ${formal ? "su" : "tu"} reserva`;
  return `${verb} ${also ? "también " : ""}a ${host}${where}.`;
}

/** Each reason's opening; the emergency one asks to call first and then also write. */
const OPENINGS: Record<Voice, Record<NeedsHostReason, string>> = {
  esFormal: {
    emergency: "Si hay peligro, llame ya al número de emergencias.",
    malfunction: "Gracias por avisar.",
    complaint: "Lamentamos la molestia.",
    money: "Esto lo atiende su anfitrión personalmente.",
    reservation_change: "Los cambios de reserva los gestiona su anfitrión.",
    legal: "Esto lo atiende su anfitrión personalmente.",
    not_confident: "No encuentro esto en la guía.",
    check_failed: "No puedo confirmar esto con la guía.",
    limit: "Por ahora no puedo atender más preguntas.",
    monthly_limit: "Por ahora no puedo atender más preguntas.",
    unavailable: "El asistente no está disponible en este momento.",
  },
  es: {
    emergency: "Si hay peligro, llama ya al número de emergencias.",
    malfunction: "Gracias por avisar.",
    complaint: "Lamentamos la molestia.",
    money: "Esto lo atiende tu anfitrión personalmente.",
    reservation_change: "Los cambios de reserva los gestiona tu anfitrión.",
    legal: "Esto lo atiende tu anfitrión personalmente.",
    not_confident: "No encuentro esto en la guía.",
    check_failed: "No puedo confirmar esto con la guía.",
    limit: "Por ahora no puedo atender más preguntas.",
    monthly_limit: "Por ahora no puedo atender más preguntas.",
    unavailable: "El asistente no está disponible en este momento.",
  },
  en: {
    emergency: "If anyone is in danger, call the emergency number now.",
    malfunction: "Thanks for letting us know.",
    complaint: "We're sorry about this.",
    money: "Your host handles this personally.",
    reservation_change: "Your host handles reservation changes.",
    legal: "Your host handles this personally.",
    not_confident: "I can't find this in the guide.",
    check_failed: "I can't confirm this from the guide.",
    limit: "I can't take more questions right now.",
    monthly_limit: "I can't take more questions right now.",
    unavailable: "The assistant isn't available right now.",
  },
};

/**
 * The hand-off reply for a reason (spec 025 research R2): with a stay, it names where the guest
 * booked, or just the host for a direct stay (spec 026 research R3); without one, the booking
 * platform's messages.
 */
export function holdingReply(
  language: ReplyLanguage,
  reason: NeedsHostReason,
  tone: Tone = "casual",
  channel: HandoffChannel | null = null,
): string {
  const voice: Voice = language === "en" ? "en" : tone === "formal" ? "esFormal" : "es";
  return `${OPENINGS[voice][reason]} ${toHost(voice, channel, reason === "emergency")}`;
}

/** FR-010: codes and non-public Wi-Fi passwords are shown only in their section. */
export function pointerReply(language: ReplyLanguage, sectionTitle: string | null): string {
  if (language === "en") {
    return sectionTitle
      ? `For your security, that is shown only in the guide's “${sectionTitle}” section, to verified guests during their stay.`
      : "For your security, that is shown only in the guide, to verified guests during their stay.";
  }
  return sectionTitle
    ? `Por seguridad, ese dato se muestra solo en la sección «${sectionTitle}» de la guía, a huéspedes verificados durante su estadía.`
    : "Por seguridad, ese dato se muestra solo en la guía, a huéspedes verificados durante su estadía.";
}

export function greetingReply(
  language: ReplyLanguage,
  propertyName: string,
  tone: Tone = "casual",
): string {
  if (tone === "formal") {
    return language === "en"
      ? `Hello. I am the virtual assistant for ${propertyName}. Please ask me anything about your stay; my answers come from your host's guide.`
      : `Hola. Soy el asistente virtual de ${propertyName}. Pregúnteme lo que necesite sobre su estadía; respondo con la guía de su anfitrión.`;
  }
  return language === "en"
    ? `Hi! I'm the virtual assistant for ${propertyName}. Ask me anything about your stay; my answers come from your host's guide.`
    : `¡Hola! Soy el asistente virtual de ${propertyName}. Pregúntame lo que necesites sobre tu estadía; respondo con la guía de tu anfitrión.`;
}

/** The emergency card's first line (FR-018); the card also carries the guide's emergency text. */
export function emergencyReply(
  language: ReplyLanguage,
  emergencyNumber: string | null,
  tone: Tone = "casual",
): string {
  if (language === "en") {
    return emergencyNumber
      ? `Emergency: call ${emergencyNumber} now.`
      : "Emergency: call your local emergency number now.";
  }
  const call = tone === "formal" ? "llame" : "llama";
  return emergencyNumber
    ? `Emergencia: ${call} ya al ${emergencyNumber}.`
    : `Emergencia: ${call} ya al número de emergencias local.`;
}
