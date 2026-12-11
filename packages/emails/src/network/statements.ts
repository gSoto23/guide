import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * Spec 031 (FR-007, FR-014): the month's statement and its reminders, to the business's owners
 * only. Counts, sales, the total and the due date: never a rate, a commission per purchase, the
 * credits as their own figure or the host's share (founder decision of 2026-12-10). Amounts and
 * dates come formatted for the reader. The invoice reference is simulated until OQ-01.
 */
export interface StatementEmailDetails {
  businessName: string;
  /** «noviembre de 2026», "November 2026". */
  monthLabel: string;
  purchasesCount: number;
  sales: string;
  /** The total's absolute value, formatted. */
  total: string;
  direction: "due" | "guidesk_pays" | "zero";
  dueOn: string;
  /** Guidesk's payment instructions, from configuration (test text on staging). */
  instructions: string;
  invoiceReference: string;
  statementLink: string;
}

/** `statement.issued` (FR-007). */
export function renderStatementIssued(
  locale: EmailLocale,
  details: StatementEmailDetails,
): Promise<Rendered> {
  if (locale === "en") {
    const owed =
      details.direction === "due"
        ? `Total to pay: ${details.total}, by ${details.dueOn}.`
        : details.direction === "guidesk_pays"
          ? `Guidesk pays you ${details.total} for the souvenirs you redeemed.`
          : "Nothing to pay this month.";
    return renderNotice(locale, {
      subject: `${details.businessName}: Guidesk statement for ${details.monthLabel}`,
      heading: `Statement for ${details.monthLabel}`,
      paragraphs: [
        `${details.purchasesCount} purchases with Guidesk, ${details.sales} in sales.`,
        owed,
        ...(details.direction === "due" ? [`How to pay: ${details.instructions}`] : []),
        `Simulated invoice ${details.invoiceReference}. The electronic invoice comes once Guidesk can issue it.`,
        `Your statement: ${details.statementLink}`,
      ],
    });
  }
  const owed =
    details.direction === "due"
      ? `Total a pagar: ${details.total}, a más tardar el ${details.dueOn}.`
      : details.direction === "guidesk_pays"
        ? `Guidesk te paga ${details.total} por los souvenirs que canjeaste.`
        : "Este mes no hay nada que pagar.";
  return renderNotice(locale, {
    subject: `${details.businessName}: estado de cuenta de Guidesk de ${details.monthLabel}`,
    heading: `Estado de cuenta de ${details.monthLabel}`,
    paragraphs: [
      `${details.purchasesCount} compras con Guidesk, ${details.sales} en ventas.`,
      owed,
      ...(details.direction === "due" ? [`Cómo pagar: ${details.instructions}`] : []),
      `Factura simulada ${details.invoiceReference}. La factura electrónica llega cuando Guidesk pueda emitirla.`,
      `Tu estado de cuenta: ${details.statementLink}`,
    ],
  });
}

export interface StatementReminderDetails {
  businessName: string;
  monthLabel: string;
  total: string;
  dueOn: string;
  reminder: 1 | 2;
  instructions: string;
  invoiceReference: string;
  statementLink: string;
}

/** `statement.reminder` (FR-014): on the 11th and the 15th, each once. */
export function renderStatementReminder(
  locale: EmailLocale,
  details: StatementReminderDetails,
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject:
        details.reminder === 1
          ? `${details.businessName}: your Guidesk statement for ${details.monthLabel} is overdue`
          : `${details.businessName}: second reminder, Guidesk statement for ${details.monthLabel}`,
      heading: "Your statement is overdue",
      paragraphs: [
        `The statement for ${details.monthLabel} (${details.total}) was due on ${details.dueOn} and we haven't received the payment.`,
        `How to pay: ${details.instructions}`,
        `If you already paid, reply with the date and method so we can mark it. Simulated invoice ${details.invoiceReference}.`,
        `Your statement: ${details.statementLink}`,
      ],
    });
  }
  return renderNotice(locale, {
    subject:
      details.reminder === 1
        ? `${details.businessName}: tu estado de cuenta de ${details.monthLabel} está vencido`
        : `${details.businessName}: segundo recordatorio del estado de cuenta de ${details.monthLabel}`,
    heading: "Tu estado de cuenta está vencido",
    paragraphs: [
      `El estado de cuenta de ${details.monthLabel} (${details.total}) vencía el ${details.dueOn} y aún no recibimos el pago.`,
      `Cómo pagar: ${details.instructions}`,
      `Si ya pagaste, responde con la fecha y el medio para marcarlo. Factura simulada ${details.invoiceReference}.`,
      `Tu estado de cuenta: ${details.statementLink}`,
    ],
  });
}
