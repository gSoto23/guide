import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * `billing.receipt` (spec 034b FR-017): a paid month, to the account's owner. Amounts come formatted
 * for the reader. The reference is simulated until the electronic invoice exists (OQ-01).
 */
export interface BillingReceiptDetails {
  accountName: string;
  /** «marzo de 2027», "March 2027". */
  monthLabel: string;
  lines: { house: string; plan: "free" | "pro" | "business"; days: number; amount: string }[];
  total: string;
  card: { brand: string; last4: string } | null;
  reference: string;
  planLink: string;
}

const PLAN_NAMES = { free: "Free", pro: "Pro", business: "Business" } as const;

export function renderBillingReceipt(
  locale: EmailLocale,
  details: BillingReceiptDetails,
): Promise<Rendered> {
  const { card } = details;
  if (locale === "en") {
    return renderNotice(locale, {
      subject: `${details.accountName}: Guidesk receipt for ${details.monthLabel}`,
      heading: `Receipt for ${details.monthLabel}`,
      paragraphs: [
        ...details.lines.map(
          (line) =>
            `${line.house || "A removed house"}: ${PLAN_NAMES[line.plan]}, ${line.days} ${line.days === 1 ? "day" : "days"}, ${line.amount}`,
        ),
        `Total: ${details.total}${card ? `, charged to your ${card.brand} ending in ${card.last4}` : ""}.`,
        `Simulated receipt ${details.reference}. The electronic invoice comes once Guidesk can issue it.`,
        `Your plan: ${details.planLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject: `${details.accountName}: recibo de Guidesk de ${details.monthLabel}`,
    heading: `Recibo de ${details.monthLabel}`,
    paragraphs: [
      ...details.lines.map(
        (line) =>
          `${line.house || "Una casa eliminada"}: ${PLAN_NAMES[line.plan]}, ${line.days} ${line.days === 1 ? "día" : "días"}, ${line.amount}`,
      ),
      `Total: ${details.total}${card ? `, cobrado a tu tarjeta ${card.brand} terminada en ${card.last4}` : ""}.`,
      `Recibo simulado ${details.reference}. La factura electrónica llega cuando Guidesk pueda emitirla.`,
      `Tu plan: ${details.planLink}`,
    ],
  });
}
