import { describe, expect, it } from "vitest";
import {
  DESTINATIONS,
  MORE_DESTINATIONS,
  currentDestination,
} from "../components/shell/destinations";

/** Destination matching for the shell's current-page mark (feature 015 T007, spec 025 FR-006). */
describe("currentDestination", () => {
  it.each([
    ["/es/home", "home"],
    ["/es/properties", "properties"],
    ["/es/properties/abc/guide/sections/1", "properties"],
    ["/es/properties/abc/settings", "properties"],
    ["/es/questions", "questions"],
    ["/es/extras", "extras"],
    ["/es/extras/catalog", "extras"],
    ["/es/analytics", "analytics"],
    ["/es/earnings", "earnings"],
    ["/es/calendar", "calendar"],
    ["/es/calendar/stays/abc", "calendar"],
    ["/es/settings", "settings"],
    ["/es/settings/account", "settings"],
    ["/es/settings/security", "settings"],
  ])("%s belongs to %s", (path, expected) => {
    expect(currentDestination(path)).toBe(expected);
  });

  it.each([
    "/es/start",
    "/es/onboarding",
    "/es",
    "/es/requests",
    "/es/inbox",
    "/es/shared-content",
    "/es/homes",
    "/es/settingsx",
  ])("%s belongs to no destination", (path) => {
    expect(currentDestination(path)).toBeNull();
  });

  it("puts Inicio, Propiedades and Calendario in the bottom bar, the rest under More (Q1)", () => {
    expect(DESTINATIONS.filter((item) => item.inBar).map((item) => item.id)).toEqual([
      "home",
      "properties",
      "calendar",
    ]);
    expect(MORE_DESTINATIONS).toEqual(["questions", "extras", "earnings", "analytics", "settings"]);
  });

  it("lists the eight entries of the final host menu in order (spec 032a FR-001)", () => {
    expect(DESTINATIONS.map((item) => item.id)).toEqual([
      "home",
      "properties",
      "calendar",
      "questions",
      "extras",
      "earnings",
      "analytics",
      "settings",
    ]);
  });

  it("keeps Ganancias for owners and admins only (spec 031 FR-024)", () => {
    expect(DESTINATIONS.filter((item) => item.managersOnly).map((item) => item.id)).toEqual([
      "earnings",
    ]);
  });
});
