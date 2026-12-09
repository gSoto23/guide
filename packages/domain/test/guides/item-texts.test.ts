import { describe, expect, it } from "vitest";
import { itemTextFits } from "../../src/guides/item-texts.js";

describe("itemTextFits (spec 026 R14)", () => {
  it("takes a step's title (≤ 60) and line (≤ 160)", () => {
    expect(itemTextFits("step", ["Abrí el portón", "El control está en la caja de llaves."])).toBe(
      true,
    );
    expect(itemTextFits("step", ["Solo el título"])).toBe(true);
    expect(itemTextFits("step", ["x".repeat(61)])).toBe(false);
    expect(itemTextFits("step", ["Título", "x".repeat(161)])).toBe(false);
    expect(itemTextFits("step", ["Título", "Línea", "Otra"])).toBe(false);
    expect(itemTextFits("step", ["  "])).toBe(false);
  });

  it("takes a document's title (≤ 80) and a video caption (≤ 140)", () => {
    expect(itemTextFits("document", ["Reglamento del condominio"])).toBe(true);
    expect(itemTextFits("document", ["x".repeat(81)])).toBe(false);
    expect(itemTextFits("document", [])).toBe(false);
    expect(itemTextFits("video", ["Así se abre la caja."])).toBe(true);
    expect(itemTextFits("video", ["x".repeat(141)])).toBe(false);
  });

  it("leaves other kinds to the section's limits", () => {
    expect(itemTextFits("text", ["x".repeat(5000), "y"])).toBe(true);
  });
});
