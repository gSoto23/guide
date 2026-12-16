import { describe, expect, it } from "vitest";
import { filtered, listPart } from "../src/client/benefits-filters.js";

/**
 * Spec 036b T031: the addresses the in-page filters ask for and write. The DOM swap, the history
 * entry and the focus are covered end to end (benefits-guide e2e).
 */
const page = "/g/demo/es/benefits";

describe("the in-page filters' addresses (FR-005)", () => {
  it("sets the distance and keeps the category", () => {
    expect(filtered(`${page}?r=10&c=tours`, { r: "50" })).toBe(`${page}?r=50&c=tours`);
    expect(filtered(page, { r: "country" })).toBe(`${page}?r=country`);
  });

  it("sets or clears the category and keeps the distance", () => {
    expect(filtered(`${page}?r=25`, { c: "food" })).toBe(`${page}?r=25&c=food`);
    expect(filtered(`${page}?r=25&c=food`, { c: null })).toBe(`${page}?r=25`);
  });

  it("drops the page number and the list part on any change", () => {
    expect(filtered(`${page}?r=25&c=food&p=3`, { r: "50" })).toBe(`${page}?r=50&c=food`);
    expect(filtered(`${page}?r=25&part=list`, {})).toBe(`${page}?r=25`);
  });

  it("keeps a full address on this site to its path", () => {
    expect(filtered(`https://guide.example${page}?r=10`, { r: "25" })).toBe(`${page}?r=25`);
  });

  it("asks for the list part of the same address", () => {
    expect(listPart(`${page}?r=25`)).toBe(`${page}?r=25&part=list`);
    expect(listPart(page)).toBe(`${page}?part=list`);
  });
});
