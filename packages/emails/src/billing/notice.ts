import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * `billing.notice` (spec 034b FR-018): when Guidesk starts to charge, to the owner of an account with
 * houses on a paid plan, at least 30 days before.
 */
export interface BillingNoticeDetails {
  accountName: string;
  /** The first day that counts, formatted: «1 de marzo de 2027». */
  from: string;
  /** The first charge: the 1st of the next month, formatted. */
  firstChargeOn: string;
  /** What a whole month costs with the houses as they are, formatted. */
  monthly: string;
  hasCard: boolean;
  planLink: string;
}

export function renderBillingNotice(
  locale: EmailLocale,
  details: BillingNoticeDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.accountName}: your Guidesk plan is charged from ${details.from}`,
      heading: `We charge from ${details.from}`,
      paragraphs: [
        `The free pilot ends. With your houses as they are today, a whole month is ${details.monthly}.`,
        `The first charge is on ${details.firstChargeOn}, for the days each house was on a paid plan.`,
        details.hasCard
          ? "We charge the card you saved. You can change your plans or your card at any time."
          : "Add a card before then. You can also move your houses to Free: up to 2 cost nothing.",
        `Your plan: ${details.planLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.accountName}: tu plan de Guidesk se cobra desde el ${details.from}`,
    heading: `Cobramos desde el ${details.from}`,
    paragraphs: [
      `Termina el piloto gratis. Con tus casas como están hoy, un mes completo cuesta ${details.monthly}.`,
      `El primer cobro es el ${details.firstChargeOn}, por los días que cada casa estuvo en un plan de pago.`,
      details.hasCard
        ? "Cobramos a la tarjeta que guardaste. Puedes cambiar tus planes o tu tarjeta cuando quieras."
        : "Agrega una tarjeta antes de esa fecha. También puedes pasar tus casas a Free: hasta 2 no cuestan nada.",
      `Tu plan: ${details.planLink}`,
    ],
  });
}
