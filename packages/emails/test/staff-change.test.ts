import { describe, expect, it } from "vitest";
import {
  renderPurchaseCancelled,
  renderPurchaseCorrected,
  renderRedemptionReversed,
} from "../src/network/staff-change.js";

/**
 * Spec 033b FR-013: what Guidesk changed on a business's purchase or redemption, to its owners only,
 * with the code masked and staff's reason.
 */
describe("network staff-change notices", () => {
  const base = {
    businessName: "Soda La Choza",
    madeAt: "12 de diciembre de 2026, 12:40 p. m.",
    maskedCode: "LF-••••-7KQ2",
    reason: "La factura dice ₡7 500.",
    contactEmail: "hola@example.com",
  };

  it("gives the old and new amount of a correction, in both languages", async () => {
    const es = await renderPurchaseCorrected("es", { ...base, from: "₡75 000", to: "₡7 500" });
    expect(es.subject).toBe(
      "Soda La Choza: Guidesk corrigió una compra del 12 de diciembre de 2026, 12:40 p. m.",
    );
    expect(es.text).toContain("código LF-••••-7KQ2");
    expect(es.text).toContain("₡75 000 a ₡7 500");
    expect(es.text).toContain("Motivo: La factura dice ₡7 500.");
    expect(es.text).toContain("Escríbenos a hola@example.com.");
    const en = await renderPurchaseCorrected("en", {
      ...base,
      madeAt: "Dec 12, 2026, 12:40 PM",
      reason: "The invoice says ₡7,500.",
      from: "₡75,000",
      to: "₡7,500",
    });
    expect(en.subject).toBe(
      "Soda La Choza: Guidesk corrected a purchase from Dec 12, 2026, 12:40 PM",
    );
    expect(en.text).toContain("from ₡75,000 to ₡7,500");
    expect(en.text).toContain("Reason: The invoice says ₡7,500.");
  });

  it("names the amount of a cancelled purchase", async () => {
    const es = await renderPurchaseCancelled("es", { ...base, amount: "₡17 500" });
    expect(es.subject).toBe(
      "Soda La Choza: Guidesk anuló una compra del 12 de diciembre de 2026, 12:40 p. m.",
    );
    expect(es.text).toContain("₡17 500");
    expect(es.text).toContain("ya no se cobra comisión");
    const en = await renderPurchaseCancelled("en", { ...base, amount: "₡17,500" });
    expect(en.text).toContain("no commission is charged for it");
  });

  it("lists the items and points of a reversed redemption", async () => {
    const es = await renderRedemptionReversed("es", {
      ...base,
      items: "Taza de cerámica, Postal",
      points: "80 puntos",
    });
    expect(es.subject).toBe(
      "Soda La Choza: Guidesk revirtió un canje del 12 de diciembre de 2026, 12:40 p. m.",
    );
    expect(es.text).toContain("Taza de cerámica, Postal (80 puntos)");
    expect(es.text).toContain("El huésped recupera sus puntos");
    const en = await renderRedemptionReversed("en", { ...base, items: "Mug", points: "80 points" });
    expect(en.text).toContain("Mug (80 points)");
  });

  it("leaves the contact line out without an address, and escapes the reason", async () => {
    const es = await renderPurchaseCancelled("es", {
      ...base,
      amount: "₡1",
      contactEmail: null,
      reason: "<b>duplicada</b>",
    });
    expect(es.text).not.toContain("Escríbenos");
    expect(es.html).not.toContain("<b>duplicada</b>");
    expect(es.html).toContain("&lt;b&gt;");
  });
});
