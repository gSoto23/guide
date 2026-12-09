import { describe, expect, it } from "vitest";
import {
  DESTINATIONS,
  MORE_DESTINATIONS,
  currentDestination,
} from "../components/shell/destinations";

/** Destination matching for the shell's current-page mark (feature 015 T007, spec 025 FR-006). */
describe("currentDestination", () => {
  it.each([
    ["/es/requests", "requests"],
    ["/es/properties", "properties"],
    ["/es/properties/abc/guide/sections/1", "properties"],
    ["/es/properties/abc/analytics", "properties"],
    ["/es/analytics", "analytics"],
    ["/es/calendar", "calendar"],
    ["/es/calendar/stays/abc", "calendar"],
    ["/es/settings/members", "team"],
    ["/es/settings", "settings"],
    ["/es/settings/plan", "settings"],
  ])("%s belongs to %s", (path, expected) => {
    expect(currentDestination(path)).toBe(expected);
  });

  it.each([
    "/es/start",
    "/es/onboarding",
    "/es",
    "/es/inbox",
    "/en/inbox/copilot",
    "/es/shared-content",
    "/es/shared-content/block",
    "/es/settingsx",
  ])("%s belongs to no destination", (path) => {
    expect(currentDestination(path)).toBeNull();
  });

  it("puts requests, properties and the calendar in the bottom bar, the rest under More", () => {
    expect(DESTINATIONS.filter((item) => item.inBar).map((item) => item.id)).toEqual([
      "requests",
      "properties",
      "calendar",
    ]);
    expect(MORE_DESTINATIONS).toEqual(["analytics", "team", "settings"]);
  });

  it("lists Solicitudes, Propiedades, Calendario, Analítica, Equipo, Ajustes in that order", () => {
    expect(DESTINATIONS.map((item) => item.id)).toEqual([
      "requests",
      "properties",
      "calendar",
      "analytics",
      "team",
      "settings",
    ]);
  });

  it("groups the sidebar into daily work and the workspace", () => {
    expect(DESTINATIONS.filter((item) => item.group === "work").map((item) => item.id)).toEqual([
      "requests",
      "properties",
      "calendar",
      "analytics",
    ]);
  });
});
