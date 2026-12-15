import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * In-guide chat emails (feature 005 contracts/emails.md). None carries a locked value, a stay token,
 * or guest contact data; links point only to the portal. Since spec 025 the assistant sends the
 * guest to the booking platform's messages, so the host replies there (research R3).
 */
export type ChatNeedsHostReason =
  | "emergency"
  | "malfunction"
  | "complaint"
  | "money"
  | "reservation_change"
  | "legal"
  | "not_confident"
  | "check_failed"
  | "limit"
  | "monthly_limit"
  | "unavailable";

const REASONS: Record<EmailLocale, Record<ChatNeedsHostReason, string>> = {
  en: {
    emergency: "The guest may have an emergency.",
    malfunction: "The guest reports damage or something that doesn't work.",
    complaint: "The guest has a complaint.",
    money: "The guest asks about a refund, a payment, or compensation.",
    reservation_change: "The guest asks to change the reservation.",
    legal: "The message touches a legal or safety matter.",
    not_confident: "The assistant couldn't answer from the guide.",
    check_failed: "The assistant couldn't confirm its answer from the guide.",
    limit: "The daily assistant budget is used up.",
    monthly_limit: "This month's AI replies are used up.",
    unavailable: "The assistant was unavailable.",
  },
  es: {
    emergency: "El huésped podría tener una emergencia.",
    malfunction: "El huésped reporta un daño o algo que no funciona.",
    complaint: "El huésped tiene una queja.",
    money: "El huésped pregunta por un reembolso, un pago o una compensación.",
    reservation_change: "El huésped pide cambiar la reserva.",
    legal: "El mensaje trata un tema legal o de seguridad.",
    not_confident: "El asistente no pudo responder con la guía.",
    check_failed: "El asistente no pudo confirmar su respuesta con la guía.",
    limit: "Se agotó el presupuesto diario del asistente.",
    monthly_limit: "Se acabaron las respuestas de IA de este mes.",
    unavailable: "El asistente no estaba disponible.",
  },
};

export interface ChatNeedsHostDetails {
  propertyName: string;
  reason: ChatNeedsHostReason;
  /** Stay dates when the conversation has a stay. */
  stay: { checkInDate: string; checkoutDate: string } | null;
  /** The guest's latest message; only the first 300 characters are used. */
  guestMessage: string;
  /** The unanswered questions for `not_confident`, the property page otherwise (research R3). */
  link: string;
}

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 300 ? `${flat.slice(0, 299)}…` : flat;
}

/** `chat.needs_host` (FR-023): at most one per conversation per 30 minutes. */
export function renderChatNeedsHost(
  locale: EmailLocale,
  details: ChatNeedsHostDetails,
): Promise<Rendered> {
  const message = excerpt(details.guestMessage);
  const urgent = details.reason === "emergency";
  if (locale === "en") {
    const stay = details.stay
      ? `Stay: ${details.stay.checkInDate} → ${details.stay.checkoutDate}.`
      : "No stay linked to this chat.";
    return renderNotice(locale, {
      subject: `${urgent ? "Urgent: " : ""}A guest at ${details.propertyName} needs you`,
      heading: urgent ? "A guest may have an emergency" : "A guest needs your reply",
      paragraphs: [
        REASONS.en[details.reason],
        stay,
        `Latest message: “${message}”`,
        "The assistant asked the guest to message you through the booking platform; reply there.",
        details.reason === "not_confident"
          ? `Add the answer to your guide: ${details.link}`
          : `Property: ${details.link}`,
      ],
    });
  }
  const stay = details.stay
    ? `Estadía: ${details.stay.checkInDate} → ${details.stay.checkoutDate}.`
    : "Este chat no tiene estadía.";
  return renderNotice(locale, {
    subject: `${urgent ? "Urgente: " : ""}Un huésped de ${details.propertyName} te necesita`,
    heading: urgent ? "Un huésped podría tener una emergencia" : "Un huésped espera tu respuesta",
    paragraphs: [
      REASONS.es[details.reason],
      stay,
      `Último mensaje: «${message}»`,
      "El asistente le pidió al huésped que te escriba por los mensajes de la plataforma de su reserva; respóndele ahí.",
      details.reason === "not_confident"
        ? `Agrega la respuesta a tu guía: ${details.link}`
        : `Propiedad: ${details.link}`,
    ],
  });
}

export interface ChatLimitReachedDetails {
  /** Null when the workspace's total budget is reached. */
  propertyName: string | null;
  limit: number;
  planLink: string;
}

/** `chat.limit_reached` (FR-028): once per property per day, to owners. */
export function renderChatLimitReached(
  locale: EmailLocale,
  details: ChatLimitReachedDetails,
): Promise<Rendered> {
  if (locale === "en") {
    const where = details.propertyName ?? "all your properties";
    return renderNotice(locale, {
      subject: `The assistant reached its daily limit for ${where}`,
      heading: "Daily assistant limit reached",
      paragraphs: [
        `The assistant used its daily budget of ${details.limit} replies for ${where}.`,
        "Until midnight Costa Rica time, the assistant asks guests to message you through the booking platform.",
        `Your plan: ${details.planLink}`,
      ],
    });
  }
  const where = details.propertyName ?? "todas tus propiedades";
  return renderNotice(locale, {
    subject: `El asistente llegó a su límite diario en ${where}`,
    heading: "Límite diario del asistente alcanzado",
    paragraphs: [
      `El asistente usó su presupuesto diario de ${details.limit} respuestas en ${where}.`,
      "Hasta la medianoche (hora de Costa Rica), el asistente les pide a los huéspedes que te escriban por los mensajes de la plataforma de su reserva.",
      `Tu plan: ${details.planLink}`,
    ],
  });
}
