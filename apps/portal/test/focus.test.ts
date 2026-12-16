import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusSoon } from "../lib/admin/focus";

/** Spec 027 FR-041: focus goes back to the button that opened a form, however late it is drawn. */
describe("focusSoon", () => {
  let frames: (() => void)[] = [];
  let drawn: { focus: () => void; getClientRects: () => unknown[] }[] = [];
  const nextFrame = () => frames.splice(0).forEach((frame) => frame());

  beforeEach(() => {
    frames = [];
    drawn = [];
    vi.stubGlobal("CSS", { escape: (text: string) => text });
    vi.stubGlobal("document", { querySelectorAll: () => drawn });
    vi.stubGlobal("requestAnimationFrame", (frame: () => void) => frames.push(frame));
  });
  afterEach(() => vi.unstubAllGlobals());

  const button = (shown = true) => ({
    focus: vi.fn<() => void>(),
    getClientRects: () => (shown ? [{}] : []),
  });

  it("focuses the marked element that is shown", () => {
    const [hidden, shown] = [button(false), button()];
    drawn = [hidden, shown];
    focusSoon("open");
    nextFrame();
    expect(shown.focus).toHaveBeenCalledOnce();
    expect(hidden.focus).not.toHaveBeenCalled();
    expect(frames).toHaveLength(0);
  });

  it("waits for an element React draws a few frames later, and focuses it once", () => {
    const late = button();
    focusSoon("open");
    nextFrame();
    nextFrame();
    drawn = [late];
    nextFrame();
    nextFrame();
    expect(late.focus).toHaveBeenCalledOnce();
  });

  it("gives up when the element never comes", () => {
    focusSoon("gone");
    let count = 0;
    while (frames.length > 0 && count < 100) {
      nextFrame();
      count += 1;
    }
    expect(count).toBe(30);
  });
});
