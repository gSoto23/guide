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

const TO_PLATFORM_ES = "Escríbele a tu anfitrión por los mensajes de la plataforma de tu reserva.";
const TO_PLATFORM_FORMAL_ES =
  "Escríbale a su anfitrión por los mensajes de la plataforma de su reserva.";
const TO_PLATFORM_EN = "Please message your host through your booking platform.";

const HANDOFF_FORMAL_ES: Record<NeedsHostReason, string> = {
  emergency: `Si hay peligro, llame ya al número de emergencias. Escríbale también a su anfitrión por los mensajes de la plataforma de su reserva.`,
  malfunction: `Gracias por avisar. ${TO_PLATFORM_FORMAL_ES}`,
  complaint: `Lamentamos la molestia. ${TO_PLATFORM_FORMAL_ES}`,
  money: `Esto lo atiende su anfitrión personalmente. ${TO_PLATFORM_FORMAL_ES}`,
  reservation_change: `Los cambios de reserva los gestiona su anfitrión. ${TO_PLATFORM_FORMAL_ES}`,
  legal: `Esto lo atiende su anfitrión personalmente. ${TO_PLATFORM_FORMAL_ES}`,
  not_confident: `No encuentro esto en la guía. ${TO_PLATFORM_FORMAL_ES}`,
  check_failed: `No puedo confirmar esto con la guía. ${TO_PLATFORM_FORMAL_ES}`,
  limit: `Por ahora no puedo atender más preguntas. ${TO_PLATFORM_FORMAL_ES}`,
  monthly_limit: `Por ahora no puedo atender más preguntas. ${TO_PLATFORM_FORMAL_ES}`,
  unavailable: `El asistente no está disponible en este momento. ${TO_PLATFORM_FORMAL_ES}`,
};

const HANDOFF: Record<ReplyLanguage, Record<NeedsHostReason, string>> = {
  es: {
    emergency: `Si hay peligro, llama ya al número de emergencias. Escríbele también a tu anfitrión por los mensajes de la plataforma de tu reserva.`,
    malfunction: `Gracias por avisar. ${TO_PLATFORM_ES}`,
    complaint: `Lamentamos la molestia. ${TO_PLATFORM_ES}`,
    money: `Esto lo atiende tu anfitrión personalmente. ${TO_PLATFORM_ES}`,
    reservation_change: `Los cambios de reserva los gestiona tu anfitrión. ${TO_PLATFORM_ES}`,
    legal: `Esto lo atiende tu anfitrión personalmente. ${TO_PLATFORM_ES}`,
    not_confident: `No encuentro esto en la guía. ${TO_PLATFORM_ES}`,
    check_failed: `No puedo confirmar esto con la guía. ${TO_PLATFORM_ES}`,
    limit: `Por ahora no puedo atender más preguntas. ${TO_PLATFORM_ES}`,
    monthly_limit: `Por ahora no puedo atender más preguntas. ${TO_PLATFORM_ES}`,
    unavailable: `El asistente no está disponible en este momento. ${TO_PLATFORM_ES}`,
  },
  en: {
    emergency: `If anyone is in danger, call the emergency number now. Please also message your host through your booking platform.`,
    malfunction: `Thanks for letting us know. ${TO_PLATFORM_EN}`,
    complaint: `We're sorry about this. ${TO_PLATFORM_EN}`,
    money: `Your host handles this personally. ${TO_PLATFORM_EN}`,
    reservation_change: `Your host handles reservation changes. ${TO_PLATFORM_EN}`,
    legal: `Your host handles this personally. ${TO_PLATFORM_EN}`,
    not_confident: `I can't find this in the guide. ${TO_PLATFORM_EN}`,
    check_failed: `I can't confirm this from the guide. ${TO_PLATFORM_EN}`,
    limit: `I can't take more questions right now. ${TO_PLATFORM_EN}`,
    monthly_limit: `I can't take more questions right now. ${TO_PLATFORM_EN}`,
    unavailable: `The assistant isn't available right now. ${TO_PLATFORM_EN}`,
  },
};

/** The hand-off reply for a reason (spec 025 research R2). */
export function holdingReply(
  language: ReplyLanguage,
  reason: NeedsHostReason,
  tone: Tone = "casual",
): string {
  return tone === "formal" && language === "es"
    ? HANDOFF_FORMAL_ES[reason]
    : HANDOFF[language][reason];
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
