import { describe, expect, it } from "vitest";
import { renderBillingDeclined } from "../src/billing/declined.js";
import { renderBillingNotice } from "../src/billing/notice.js";
import { renderBillingReceipt } from "../src/billing/receipt.js";

/** Card billing emails (spec 034b FR-017 to FR-022), in both languages. Fictional data. */
const planLink = "http://localhost:3000/es/settings/plan";

describe("billing.receipt", () => {
  const receipt = {
    accountName: "Hospedajes Colibrí",
    monthLabel: "marzo de 2027",
    lines: [
      { house: "Casa Colibrí", plan: "pro" as const, days: 31, amount: "USD 5" },
      { house: "", plan: "business" as const, days: 1, amount: "USD 0,32" },
    ],
    total: "USD 5,32",
    card: { brand: "Visa", last4: "4242" },
    reference: "SIM-GD-202703-ABCDEF123456-1",
    planLink,
  };

  it("lists each house with its plan, days and amount, the total, the card and the reference", async () => {
    const es = await renderBillingReceipt("es", receipt);
    expect(es.subject).toBe("Hospedajes Colibrí: recibo de Guidesk de marzo de 2027");
    for (const text of [
      "Casa Colibrí: Pro, 31 días, USD 5",
      "Una casa eliminada: Business, 1 día, USD 0,32",
      "Total: USD 5,32, cobrado a tu tarjeta Visa terminada en 4242.",
      "Recibo simulado SIM-GD-202703-ABCDEF123456-1.",
    ]) {
      expect(es.text).toContain(text);
    }
    const en = await renderBillingReceipt("en", { ...receipt, card: null });
    expect(en.text).toContain("A removed house: Business, 1 day, USD 0,32");
    expect(en.text).toContain("Total: USD 5,32.");
  });
});

describe("billing.declined", () => {
  const declined = {
    accountName: "Hospedajes Colibrí",
    monthLabel: "marzo de 2027",
    total: "USD 8,23",
    reason: "card" as const,
    retryOn: "4 de abril de 2027",
    planLink,
  };

  it("says the next try while there is one, and that nothing stops", async () => {
    const es = await renderBillingDeclined("es", declined);
    expect(es.subject).toBe("Hospedajes Colibrí: no pudimos cobrar tu plan de marzo de 2027");
    expect(es.text).toContain("El banco rechazó el cobro de USD 8,23");
    expect(es.text).toContain("otra vez el 4 de abril de 2027");
    expect(es.text).toContain("Tus guías, tus casas y Benefits siguen funcionando.");
    expect(es.text).toContain(`Cambiar la tarjeta: ${planLink}`);
  });

  it("explains the last failure and an account with no card", async () => {
    const es = await renderBillingDeclined("es", { ...declined, reason: "no_card", retryOn: null });
    expect(es.text).toContain("No hay una tarjeta para cobrar USD 8,23");
    expect(es.text).toContain("50 respuestas de IA al mes y los días nuevos no se cobran");
    expect(es.text).toContain("Agregar una tarjeta:");
    const en = await renderBillingDeclined("en", { ...declined, retryOn: null });
    expect(en.text).toContain("We won't try again on our own.");
    expect(en.text).toContain("Change the card:");
  });
});

describe("billing.notice", () => {
  it("gives the first day, the first charge and the month's cost, and asks for a card", async () => {
    const details = {
      accountName: "Hospedajes Colibrí",
      from: "1 de marzo de 2027",
      firstChargeOn: "1 de abril de 2027",
      monthly: "USD 15",
      hasCard: false,
      planLink,
    };
    const es = await renderBillingNotice("es", details);
    expect(es.subject).toBe(
      "Hospedajes Colibrí: tu plan de Guidesk se cobra desde el 1 de marzo de 2027",
    );
    expect(es.text).toContain("un mes completo cuesta USD 15");
    expect(es.text).toContain("El primer cobro es el 1 de abril de 2027");
    expect(es.text).toContain("Agrega una tarjeta antes de esa fecha.");
    const en = await renderBillingNotice("en", { ...details, hasCard: true });
    expect(en.text).toContain("We charge the card you saved.");
  });
});
