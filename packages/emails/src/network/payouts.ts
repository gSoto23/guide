import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * Spec 031 host payout emails, to the workspace's owners: payout details changed (FR-029), staff
 * asking for them (FR-033), and a payout paid (FR-037). Only the masked hint ever appears, never
 * the number, the holder's name or ID. Amounts and dates come formatted for the reader.
 */
export interface PayoutDetailsChangedDetails {
  /** «SINPE Móvil ···· 5634». */
  hint: string;
  /** The member who saved it. */
  changedBy: string;
  /** Formatted for the reader, in Costa Rica time. */
  changedAt: string;
  earningsLink: string;
}

/** `payout_details.changed` (FR-029). */
export function renderPayoutDetailsChanged(
  locale: EmailLocale,
  details: PayoutDetailsChangedDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: "Your Guidesk payout details changed",
      heading: "Payout details changed",
      paragraphs: [
        `${details.changedBy} saved new payout details on ${details.changedAt}: ${details.hint}.`,
        "If it wasn't someone on your team, check your workspace's members and security log.",
        `Your earnings: ${details.earningsLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject: "Cambiaron tus datos de pago de Guidesk",
    heading: "Cambiaron los datos de pago",
    paragraphs: [
      `${details.changedBy} guardó nuevos datos de pago el ${details.changedAt}: ${details.hint}.`,
      "Si no fue alguien de tu equipo, revisa los miembros y el registro de seguridad de tu espacio.",
      `Tus ganancias: ${details.earningsLink}`,
    ],
  });
}

/** `payout.details_request` (FR-033): Guidesk has a payout ready but no details to pay it. */
export function renderPayoutDetailsRequest(
  locale: EmailLocale,
  details: { amount: string; earningsLink: string },
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: "Tell Guidesk how to pay you",
      heading: "Add your payout details",
      paragraphs: [
        `Your guests' purchases earned you ${details.amount}, ready for this month's payout.`,
        "To receive it, add an IBAN account or a SINPE Móvil number in Earnings. Until then your payout waits.",
        `Your earnings: ${details.earningsLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject: "Dinos cómo pagarte en Guidesk",
    heading: "Agrega tus datos de pago",
    paragraphs: [
      `Las compras de tus huéspedes te generaron ${details.amount}, listos para el pago de este mes.`,
      "Para recibirlos, agrega una cuenta IBAN o un número de SINPE Móvil en Ganancias. Mientras tanto, tu pago espera.",
      `Tus ganancias: ${details.earningsLink}`,
    ],
  });
}

/** `payout.paid` (FR-037). */
export function renderPayoutPaid(
  locale: EmailLocale,
  details: { amount: string; paidOn: string; hint: string; earningsLink: string },
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `Guidesk paid you ${details.amount}`,
      heading: "Payout sent",
      paragraphs: [
        `Guidesk paid you ${details.amount} on ${details.paidOn}, to ${details.hint}.`,
        "Each purchase in it now shows as paid in Earnings.",
        `Your earnings: ${details.earningsLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject: `Guidesk te pagó ${details.amount}`,
    heading: "Pago enviado",
    paragraphs: [
      `Guidesk te pagó ${details.amount} el ${details.paidOn}, a ${details.hint}.`,
      "Cada compra incluida ya aparece como pagada en Ganancias.",
      `Tus ganancias: ${details.earningsLink}`,
    ],
  });
}
