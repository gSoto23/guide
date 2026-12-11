import { describe, expect, it } from "vitest";
import {
  renderPayoutDetailsChanged,
  renderPayoutDetailsRequest,
  renderPayoutPaid,
} from "../src/network/payouts.js";

/** Payout details changed (spec 031 FR-029): who and when, with the masked hint only. */
describe("payout_details.changed", () => {
  const details = {
    hint: "SINPE Móvil ···· 5634",
    changedBy: "Ana Mora",
    changedAt: "10 de diciembre de 2026, 3:40 p. m.",
    earningsLink: "http://localhost:3000/es/earnings",
  };

  it("says who changed them and when, in both languages", async () => {
    const es = await renderPayoutDetailsChanged("es", details);
    expect(es.subject).toBe("Cambiaron tus datos de pago de Guidesk");
    expect(es.text).toContain(
      "Ana Mora guardó nuevos datos de pago el 10 de diciembre de 2026, 3:40 p. m.: SINPE Móvil ···· 5634.",
    );
    expect(es.text).toContain("http://localhost:3000/es/earnings");
    const en = await renderPayoutDetailsChanged("en", { ...details, changedAt: "Dec 10, 2026" });
    expect(en.subject).toBe("Your Guidesk payout details changed");
    expect(en.text).toContain("Ana Mora saved new payout details on Dec 10, 2026");
  });

  it("never carries more than the last 4 digits", async () => {
    const es = await renderPayoutDetailsChanged("es", details);
    expect(es.text).not.toMatch(/\d{5,}/);
    expect(es.html).not.toMatch(/\d{5,}/);
  });
});

describe("payout.details_request and payout.paid (FR-033, FR-037)", () => {
  it("asks for the details with the amount waiting", async () => {
    const es = await renderPayoutDetailsRequest("es", {
      amount: "₡6 000",
      earningsLink: "http://localhost:3000/es/earnings",
    });
    expect(es.subject).toBe("Dinos cómo pagarte en Guidesk");
    expect(es.text).toContain("te generaron ₡6 000");
    const en = await renderPayoutDetailsRequest("en", {
      amount: "₡6,000",
      earningsLink: "http://localhost:3000/en/earnings",
    });
    expect(en.text).toContain("earned you ₡6,000");
  });

  it("says how much was paid, when and where", async () => {
    const es = await renderPayoutPaid("es", {
      amount: "₡9 400",
      paidOn: "29 de enero de 2027",
      hint: "SINPE Móvil ···· 5634",
      earningsLink: "http://localhost:3000/es/earnings",
    });
    expect(es.subject).toBe("Guidesk te pagó ₡9 400");
    expect(es.text).toContain("el 29 de enero de 2027, a SINPE Móvil ···· 5634.");
    expect(es.text).not.toMatch(/\d{5,}/);
  });
});
