import { describe, expect, it } from "vitest";
import type { AdminStatementRow, StatementDisplay } from "@guidesk/contracts";
import {
  collectionTiles,
  isUnpaid,
  missesOwnerEmail,
  statementDisplayClass,
  statementGroupOf,
} from "../lib/admin/collections";
import { closedMonths, costaRicaToday } from "../lib/money";

/** A5 helpers (spec 031 US2): the month picker, Costa Rica's today and pills by meaning (C3). */
describe("collections helpers", () => {
  it("lists the closed months, newest first, across a year change", () => {
    expect(closedMonths("2027-02-03", 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
  });

  it("reads today in Costa Rica, not in UTC", () => {
    // 05:30 UTC on 1 December is still 30 November in Costa Rica.
    expect(costaRicaToday(new Date("2026-12-01T05:30:00Z"))).toBe("2026-11-30");
  });

  it("marks what is due, overdue, settled or neutral (UI plan §5.3)", () => {
    expect(statementDisplayClass("due")).toBe("badge badge-waiting");
    expect(statementDisplayClass("overdue")).toBe("badge badge-danger");
    expect(statementDisplayClass("call")).toBe("badge badge-danger");
    expect(statementDisplayClass("guidesk_paid")).toBe("badge badge-success");
    expect(statementDisplayClass("guidesk_pays")).toBe("badge badge-waiting");
    expect(isUnpaid("guidesk_pays")).toBe(true);
    expect(isUnpaid("settled_zero")).toBe(false);
  });
});

/** Spec 039 drawing 06: the chips and the three numbers over the table. */
describe("«Cobros» chips and numbers", () => {
  const row = (
    name: string,
    display: StatementDisplay,
    commissionCrc: number,
    creditsCrc = 0,
  ): AdminStatementRow => ({
    id: name,
    business: { id: name, name },
    salesCrc: commissionCrc * 8,
    commissionCrc,
    creditsCrc,
    totalCrc: commissionCrc - creditsCrc,
    status: display === "paid" || display === "guidesk_paid" ? "paid" : "overdue",
    display,
    invoiceReference: "SIM-202611-000001",
    dueOn: "2026-12-10",
    paidOn: null,
    paidMethod: null,
    reminders: 2,
    call: null,
    hasOwnerEmail: true,
  });
  const month = [
    row("Bosque Nuboso Tours", "call", 11_520),
    row("Soda La Ceiba", "overdue", 8_940),
    row("Artesanía El Guayabo", "guidesk_pays", 7_320, 9_500),
    row("Marisquería Brisa", "paid", 25_440),
    row("Café y Cacao La Loma", "paid", 17_820),
  ];

  it("says «Sin dueño con correo» only where a reminder is still to go out (FR-111)", () => {
    const shown = (
      ["due", "overdue", "call", "paid", "guidesk_pays", "guidesk_paid", "settled_zero"] as const
    ).filter((display) => missesOwnerEmail({ hasOwnerEmail: false, display }));
    expect(shown).toEqual(["due", "overdue"]);
    expect(missesOwnerEmail({ hasOwnerEmail: true, display: "overdue" })).toBe(false);
  });

  it("puts each state under one chip", () => {
    expect(month.map((item) => statementGroupOf(item.display))).toEqual([
      "owed",
      "owed",
      "guidesk",
      "paid",
      "paid",
    ]);
    expect(statementGroupOf("due")).toBe("owed");
    expect(statementGroupOf("guidesk_paid")).toBe("guidesk");
    expect(statementGroupOf("settled_zero")).toBe("paid");
  });

  it("adds what is owed, collected and what Guidesk pays the shops", () => {
    expect(collectionTiles(month)).toEqual({
      owed: { amountCrc: 20_460, count: 2, late: true, dueOn: "2026-12-10" },
      collected: { amountCrc: 43_260, count: 2 },
      guidesk: { amountCrc: 2_180, count: 1 },
    });
    expect(collectionTiles([row("Soda", "due", 1_000)]).owed.late).toBe(false);
    expect(collectionTiles([]).owed).toEqual({ amountCrc: 0, count: 0, late: false, dueOn: null });
    // Spec 039 review: «Guidesk paga» with no shop is ₡0, not -₡0.
    expect(collectionTiles([]).guidesk.amountCrc).toBe(0);
  });
});
