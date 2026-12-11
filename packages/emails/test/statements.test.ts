import { describe, expect, it } from "vitest";
import { renderStatementIssued, renderStatementReminder } from "../src/network/statements.js";

/**
 * Statement emails (spec 031 FR-007, FR-014): counts, sales, the total and the due date, in both
 * languages; never a rate, a commission or the host's share. The reference is simulated.
 */
const issued = {
  businessName: "Soda La Choza",
  monthLabel: "noviembre de 2026",
  purchasesCount: 3,
  sales: "₡95 000",
  total: "₡4 750",
  direction: "due" as const,
  dueOn: "10 de diciembre de 2026",
  instructions: "Instrucciones de prueba",
  invoiceReference: "SIM-202611-000042",
  statementLink: "http://localhost:3000/es/provider/statement/history",
};

describe("statement.issued", () => {
  it("gives the total to pay, the due date, how to pay and the simulated reference", async () => {
    const es = await renderStatementIssued("es", issued);
    expect(es.subject).toBe("Soda La Choza: estado de cuenta de Guidesk de noviembre de 2026");
    expect(es.text).toContain("3 compras con Guidesk, ₡95 000 en ventas.");
    expect(es.text).toContain("Total a pagar: ₡4 750, a más tardar el 10 de diciembre de 2026.");
    expect(es.text).toContain("Cómo pagar: Instrucciones de prueba");
    expect(es.text).toContain("Factura simulada SIM-202611-000042.");
    expect(es.text).toContain("http://localhost:3000/es/provider/statement/history");
    expect(es.text).not.toMatch(/%|comisi|commission|anfitri/i);
  });

  it("says Guidesk pays a shop, without payment instructions, in English too", async () => {
    const en = await renderStatementIssued("en", {
      ...issued,
      monthLabel: "November 2026",
      direction: "guidesk_pays",
      total: "₡3,000",
    });
    expect(en.subject).toBe("Soda La Choza: Guidesk statement for November 2026");
    expect(en.text).toContain("Guidesk pays you ₡3,000 for the souvenirs you redeemed.");
    expect(en.text).not.toContain("How to pay");
    expect(en.text).not.toMatch(/%|commission|\bhosts?\b/i);
  });
});

describe("statement.reminder", () => {
  it("names the overdue statement and asks for the payment, or for its date if already paid", async () => {
    const es = await renderStatementReminder("es", { ...issued, reminder: 2 });
    expect(es.subject).toBe(
      "Soda La Choza: segundo recordatorio del estado de cuenta de noviembre de 2026",
    );
    expect(es.text).toContain("vencía el 10 de diciembre de 2026");
    expect(es.text).toContain("Si ya pagaste, responde con la fecha y el medio");
    const en = await renderStatementReminder("en", {
      ...issued,
      monthLabel: "November 2026",
      reminder: 1,
    });
    expect(en.subject).toBe("Soda La Choza: your Guidesk statement for November 2026 is overdue");
  });
});
