import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * `billing.declined` (spec 034b FR-019, FR-022): a month could not be charged, to the account's
 * owner, after each try. It says why, what happens next and that nothing stops for the guests.
 */
export interface BillingDeclinedDetails {
  accountName: string;
  monthLabel: string;
  total: string;
  reason: "card" | "no_card";
  /** The next automatic try, formatted; null after the last one. */
  retryOn: string | null;
  planLink: string;
}

export function renderBillingDeclined(
  locale: EmailLocale,
  details: BillingDeclinedDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.accountName}: we couldn't charge your plan for ${details.monthLabel}`,
      heading: "We couldn't charge your plan",
      paragraphs: [
        details.reason === "card"
          ? `The bank declined ${details.total} for ${details.monthLabel}.`
          : `There is no card to charge ${details.total} for ${details.monthLabel}.`,
        details.retryOn
          ? `We'll try again on ${details.retryOn}. If you save another card, we charge it right away.`
          : "We won't try again on our own. Until it's paid, your AI replies are 50 a month and the new days aren't billed. Save another card and we charge it right away.",
        "Your guides, your houses and Benefits keep working.",
        `${details.reason === "card" ? "Change the card" : "Add a card"}: ${details.planLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.accountName}: no pudimos cobrar tu plan de ${details.monthLabel}`,
    heading: "No pudimos cobrar tu plan",
    paragraphs: [
      details.reason === "card"
        ? `El banco rechazó el cobro de ${details.total} por ${details.monthLabel}.`
        : `No hay una tarjeta para cobrar ${details.total} por ${details.monthLabel}.`,
      details.retryOn
        ? `Lo intentamos otra vez el ${details.retryOn}. Si guardas otra tarjeta, la cobramos de inmediato.`
        : "No lo intentaremos más por nuestra cuenta. Hasta que se pague, tienes 50 respuestas de IA al mes y los días nuevos no se cobran. Guarda otra tarjeta y la cobramos de inmediato.",
      "Tus guías, tus casas y Benefits siguen funcionando.",
      `${details.reason === "card" ? "Cambiar la tarjeta" : "Agregar una tarjeta"}: ${details.planLink}`,
    ],
  });
}
