import { describe, expect, it } from "vitest";
import type { GuestItem, GuestMedia, GuestSection } from "@guidesk/contracts";
import { stepsSectionOf } from "../../src/guest/guest-guide.builder.js";

/** Spec 047 FR-C04: «See the steps with photos» needs an arrival step with a photo or a video. */
const media = (kind: GuestMedia["kind"]): GuestMedia => ({
  kind,
  url: `/media/${kind}`,
  smallUrl: null,
  width: kind === "document" ? null : 640,
  height: kind === "document" ? null : 480,
  ...(kind === "document" ? { bytes: 1024 } : {}),
});

const step = (id: string, photo: GuestMedia | null = null): GuestItem => ({
  id,
  kind: "step",
  doc: null,
  language: "es",
  translated: true,
  media: photo,
});

const arrival = (items: GuestItem[], kind: GuestSection["kind"] = "arrival"): GuestSection => ({
  id: `${kind}-block`,
  kind,
  title: null,
  cover: null,
  items,
});

describe("the steps row (spec 047 FR-C04)", () => {
  it("is hidden when the arrival steps are written only", () => {
    expect(stepsSectionOf([arrival([step("a"), step("b")])])).toBeNull();
  });

  it("shows with a step's photo or video, and points to the arrival block", () => {
    expect(stepsSectionOf([arrival([step("a"), step("b", media("image"))])])).toBe("arrival-block");
    expect(stepsSectionOf([arrival([step("a", media("video"))])])).toBe("arrival-block");
  });

  it("ignores a document on a step, and photos outside a step or outside the arrival block", () => {
    expect(stepsSectionOf([arrival([step("a", media("document"))])])).toBeNull();
    const photo: GuestItem = { ...step("p", media("image")), kind: "image" };
    expect(stepsSectionOf([arrival([step("a"), photo])])).toBeNull();
    expect(stepsSectionOf([arrival([step("a", media("image"))], "house_rules")])).toBeNull();
  });
});
