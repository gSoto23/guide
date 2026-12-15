import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * Spec 033 FR-023: staff's question about one purchase, to the business's owners only. The code is
 * masked; amounts and dates come formatted for the reader. Staff's question is plain text (the
 * layout escapes it). Without a configured contact address the line about answering is left out.
 */
export interface PurchaseClarificationDetails {
  businessName: string;
  /** «12 de diciembre de 2026, 12:40 p. m.», "Dec 12, 2026, 12:40 PM". */
  madeAt: string;
  amount: string;
  /** `LF-••••-7KQ2`. */
  maskedCode: string;
  question: string;
  contactEmail: string | null;
}

/** `network.purchase_clarification`. */
export function renderPurchaseClarification(
  locale: EmailLocale,
  details: PurchaseClarificationDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.businessName}: a question about a purchase on ${details.madeAt}`,
      heading: "A question about a purchase",
      paragraphs: [
        `Guidesk is checking a purchase registered at ${details.businessName}: ${details.madeAt}, ${details.amount}, code ${details.maskedCode}.`,
        `Our question: ${details.question}`,
        ...(details.contactEmail ? [`Please answer by writing to ${details.contactEmail}.`] : []),
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.businessName}: una pregunta sobre una compra del ${details.madeAt}`,
    heading: "Una pregunta sobre una compra",
    paragraphs: [
      `Guidesk está revisando una compra registrada en ${details.businessName}: ${details.madeAt}, ${details.amount}, código ${details.maskedCode}.`,
      `Nuestra pregunta: ${details.question}`,
      ...(details.contactEmail ? [`Respóndenos escribiendo a ${details.contactEmail}.`] : []),
    ],
  });
}
