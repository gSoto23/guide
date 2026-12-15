import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * Spec 033b FR-013: Guidesk changed one of the business's purchases or redemptions. To the
 * business's owners only, with the code masked; amounts, dates, items and points come formatted
 * for the reader. Staff's reason is plain text (the layout escapes it). Without a configured
 * contact address the line about writing back is left out.
 */
interface StaffChangeBase {
  businessName: string;
  /** When the purchase or redemption was made: «12 de diciembre de 2026, 12:40 p. m.». */
  madeAt: string;
  /** `LF-••••-7KQ2`. */
  maskedCode: string;
  reason: string;
  contactEmail: string | null;
}

export interface PurchaseCorrectedDetails extends StaffChangeBase {
  from: string;
  to: string;
}

export interface PurchaseCancelledDetails extends StaffChangeBase {
  amount: string;
}

export interface RedemptionReversedDetails extends StaffChangeBase {
  /** «Taza de cerámica, Postal». */
  items: string;
  /** «80 puntos». */
  points: string;
}

function contact(locale: EmailLocale, email: string | null): string[] {
  if (!email) return [];
  return locale === "en"
    ? [`Questions? Write to ${email}.`]
    : [`¿Preguntas? Escríbenos a ${email}.`];
}

/** `network.purchase_corrected`. */
export function renderPurchaseCorrected(
  locale: EmailLocale,
  details: PurchaseCorrectedDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.businessName}: Guidesk corrected a purchase from ${details.madeAt}`,
      heading: "Guidesk corrected a purchase",
      paragraphs: [
        `The purchase registered at ${details.businessName} on ${details.madeAt}, code ${details.maskedCode}, now totals ${details.to}: we changed it from ${details.from} to ${details.to}. Its commission follows the new amount on your statement.`,
        `Reason: ${details.reason}`,
        ...contact(locale, details.contactEmail),
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.businessName}: Guidesk corrigió una compra del ${details.madeAt}`,
    heading: "Guidesk corrigió una compra",
    paragraphs: [
      `La compra registrada en ${details.businessName} el ${details.madeAt}, código ${details.maskedCode}, ahora suma ${details.to}: la cambiamos de ${details.from} a ${details.to}. Su comisión sigue el monto nuevo en tu estado de cuenta.`,
      `Motivo: ${details.reason}`,
      ...contact(locale, details.contactEmail),
    ],
  });
}

/** `network.purchase_cancelled`. */
export function renderPurchaseCancelled(
  locale: EmailLocale,
  details: PurchaseCancelledDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.businessName}: Guidesk cancelled a purchase from ${details.madeAt}`,
      heading: "Guidesk cancelled a purchase",
      paragraphs: [
        `We cancelled the purchase registered at ${details.businessName} on ${details.madeAt}, code ${details.maskedCode}, for ${details.amount}: no commission is charged for it, and your statement shows the change.`,
        `Reason: ${details.reason}`,
        ...contact(locale, details.contactEmail),
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.businessName}: Guidesk anuló una compra del ${details.madeAt}`,
    heading: "Guidesk anuló una compra",
    paragraphs: [
      `Anulamos la compra registrada en ${details.businessName} el ${details.madeAt}, código ${details.maskedCode}, por ${details.amount}: ya no se cobra comisión por ella, y tu estado de cuenta muestra el cambio.`,
      `Motivo: ${details.reason}`,
      ...contact(locale, details.contactEmail),
    ],
  });
}

/** `network.redemption_reversed`. */
export function renderRedemptionReversed(
  locale: EmailLocale,
  details: RedemptionReversedDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.businessName}: Guidesk reversed a redemption from ${details.madeAt}`,
      heading: "Guidesk reversed a redemption",
      paragraphs: [
        `We reversed the redemption at ${details.businessName} on ${details.madeAt}, code ${details.maskedCode}: ${details.items} (${details.points}). The guest gets the points back, and Guidesk does not credit these souvenirs on your statement.`,
        `Reason: ${details.reason}`,
        ...contact(locale, details.contactEmail),
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.businessName}: Guidesk revirtió un canje del ${details.madeAt}`,
    heading: "Guidesk revirtió un canje",
    paragraphs: [
      `Revertimos el canje en ${details.businessName} del ${details.madeAt}, código ${details.maskedCode}: ${details.items} (${details.points}). El huésped recupera sus puntos, y Guidesk no reconoce estos souvenirs en tu estado de cuenta.`,
      `Motivo: ${details.reason}`,
      ...contact(locale, details.contactEmail),
    ],
  });
}
