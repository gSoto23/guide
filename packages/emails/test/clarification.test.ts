import { describe, expect, it } from "vitest";
import { renderPurchaseClarification } from "../src/network/clarification.js";

/** Staff's «Pedir aclaración» (spec 033 FR-023, AC-SEC-004): the purchase, masked, and the question. */
describe("network.purchase_clarification", () => {
  const details = {
    businessName: "Soda La Choza",
    madeAt: "12 de diciembre de 2026, 12:40 p. m.",
    amount: "₡17 500",
    maskedCode: "LF-••••-7KQ2",
    question: "¿El monto de la factura es ₡17 500 o ₡7 500?",
    contactEmail: "hola@example.com",
  };

  it("names the purchase and asks the question, in both languages", async () => {
    const es = await renderPurchaseClarification("es", details);
    expect(es.subject).toBe(
      "Soda La Choza: una pregunta sobre una compra del 12 de diciembre de 2026, 12:40 p. m.",
    );
    expect(es.text).toContain("₡17 500, código LF-••••-7KQ2");
    expect(es.text).toContain("Nuestra pregunta: ¿El monto de la factura es ₡17 500 o ₡7 500?");
    expect(es.text).toContain("Respóndenos escribiendo a hola@example.com.");
    const en = await renderPurchaseClarification("en", { ...details, madeAt: "Dec 12, 2026" });
    expect(en.subject).toBe("Soda La Choza: a question about a purchase on Dec 12, 2026");
    expect(en.text).toContain("Please answer by writing to hola@example.com.");
  });

  it("leaves the answer line out without a contact address, and escapes the question", async () => {
    const es = await renderPurchaseClarification("es", {
      ...details,
      contactEmail: null,
      question: "<b>¿Monto?</b>",
    });
    expect(es.text).not.toContain("Respóndenos");
    expect(es.html).not.toContain("<b>¿Monto?</b>");
    expect(es.html).toContain("&lt;b&gt;");
  });
});
