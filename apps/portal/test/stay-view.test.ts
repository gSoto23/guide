import { describe, expect, it } from "vitest";
import type { StayOverview } from "@guidesk/contracts";
import { guideCardState, openedLine } from "../components/calendar/stay-view";

/**
 * Spec 044 FR-A06: the «Guía del huésped» card says where the guest's link stands, the first
 * matching state wins. The page itself is checked in the browser (stay-page.spec.ts). Fictional data.
 */
type View = Pick<StayOverview, "stay" | "link" | "guide">;

function view(
  stay: Partial<View["stay"]> = {},
  link: Partial<View["link"]> = {},
  guide: Partial<View["guide"]> = {},
): View {
  return {
    stay: { status: "active", ...stay } as View["stay"],
    link: {
      status: "active",
      devices: 0,
      firstOpenedAt: null,
      valuesShown: 0,
      lockedUntil: null,
      lastCopiedAt: null,
      ...link,
    },
    guide: {
      published: true,
      windowClosed: false,
      benefitsUntil: "2027-01-30",
      opensWithReservation: false,
      openedAt: null,
      ...guide,
    },
  };
}

describe("the guest guide card's state (spec 044 FR-A06)", () => {
  it("asks to send the link while the guest hasn't opened it", () => {
    expect(guideCardState(view())).toEqual({ kind: "unopened" });
  });

  it("says it is ready when the Airbnb automated message opens it", () => {
    expect(guideCardState(view({}, {}, { opensWithReservation: true }))).toEqual({
      kind: "ready",
    });
  });

  it("says when it was first opened, kept after the link changes", () => {
    expect(guideCardState(view({}, {}, { openedAt: "2026-12-20T15:00:00.000Z" }))).toEqual({
      kind: "opened",
      at: "2026-12-20T15:00:00.000Z",
    });
    expect(
      guideCardState(view({}, { devices: 2, firstOpenedAt: "2026-12-21T10:00:00.000Z" })),
    ).toEqual({ kind: "opened", at: "2026-12-21T10:00:00.000Z" });
  });

  it("sends the device limit and an unpublished guide to where they are fixed", () => {
    expect(guideCardState(view({}, { status: "device_limit" }))).toEqual({ kind: "deviceLimit" });
    expect(guideCardState(view({}, {}, { published: false }))).toEqual({ kind: "unpublished" });
  });

  it("is closed once the stay window ends, with Benefits until their last day or not at all", () => {
    expect(guideCardState(view({}, { status: "ended" }, { windowClosed: true }))).toEqual({
      kind: "closed",
      benefitsUntil: "2027-01-30",
    });
    expect(
      guideCardState(view({}, {}, { windowClosed: true, benefitsUntil: null, openedAt: "x" })),
    ).toEqual({ kind: "closed", benefitsUntil: null });
  });

  it("puts a cancelled stay and a turned-off link first", () => {
    expect(guideCardState(view({ status: "cancelled" }, { status: "revoked" }))).toEqual({
      kind: "cancelled",
    });
    expect(guideCardState(view({}, { status: "revoked" }, { windowClosed: true }))).toEqual({
      kind: "revoked",
    });
  });
});

describe("the line under «La abrió el …» (spec 045 FR-A01)", () => {
  it("leaves out the devices when the current link has none, so «Sin abrir» never contradicts it", () => {
    expect(openedLine({ devices: 0, valuesShown: 0 })).toEqual([{ key: "valuesShown", count: 0 }]);
    expect(openedLine({ devices: 0, valuesShown: 3 })).toEqual([{ key: "valuesShown", count: 3 }]);
  });

  it("names the devices from the first one", () => {
    expect(openedLine({ devices: 1, valuesShown: 0 })).toEqual([
      { key: "devices", count: 1 },
      { key: "valuesShown", count: 0 },
    ]);
    expect(openedLine({ devices: 2, valuesShown: 4 })).toEqual([
      { key: "devices", count: 2 },
      { key: "valuesShown", count: 4 },
    ]);
  });
});
