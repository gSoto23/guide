import type { EmailLocale } from "../locale.js";
import type { ChatNeedsHostReason } from "./notices.js";

/**
 * Push texts (feature 006 contracts/notifications.md): a title and a short body, never guest text,
 * codes, or contact data (SEC-20). Pending legal review (OQ-35).
 */
const REASONS: Record<EmailLocale, Record<ChatNeedsHostReason, string>> = {
  en: {
    emergency: "Possible emergency",
    malfunction: "Something isn't working",
    complaint: "A guest has a complaint",
    money: "Refund or payment question",
    reservation_change: "Reservation change request",
    legal: "Legal or safety matter",
    not_confident: "A question the guide doesn't answer",
    check_failed: "An answer the guide couldn't confirm",
    limit: "Assistant limit reached: please reply",
    monthly_limit: "AI replies used up this month: please reply",
    unavailable: "Assistant unavailable: please reply",
  },
  es: {
    emergency: "Posible emergencia",
    malfunction: "Algo no funciona",
    complaint: "Un huésped tiene una queja",
    money: "Pregunta sobre reembolso o pago",
    reservation_change: "Pedido de cambio de reserva",
    legal: "Tema legal o de seguridad",
    not_confident: "Una pregunta que la guía no responde",
    check_failed: "Una respuesta que la guía no confirma",
    limit: "Límite del asistente alcanzado: responde tú",
    monthly_limit: "Se acabaron las respuestas de IA del mes: responde tú",
    unavailable: "Asistente no disponible: responde tú",
  },
};

export type PushText =
  | { kind: "needs_host"; propertyName: string; reason: ChatNeedsHostReason }
  | { kind: "test" }
  // Feature 008: a new add-on request; the extra's name is the host's own text.
  | { kind: "service_request"; propertyName: string; extraName: string };

export function renderPush(locale: EmailLocale, text: PushText): { title: string; body: string } {
  if (text.kind === "test") {
    return locale === "en"
      ? { title: "Guidesk", body: "Alerts are on for this device." }
      : { title: "Guidesk", body: "Las alertas están activadas en este dispositivo." };
  }
  if (text.kind === "service_request") {
    return {
      title: text.propertyName,
      body:
        locale === "en"
          ? `Pending request: ${text.extraName}`.slice(0, 120)
          : `Pedido pendiente: ${text.extraName}`.slice(0, 120),
    };
  }
  return { title: text.propertyName, body: REASONS[locale][text.reason] };
}
