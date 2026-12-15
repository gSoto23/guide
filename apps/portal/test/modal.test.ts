import { describe, expect, it } from "vitest";
import { present } from "../components/modal";

/** A stand-in for `<dialog>` that records the calls; the portal's unit tests have no DOM. */
function fakeDialog() {
  const calls: string[] = [];
  const state = { open: false, modal: false };
  const dialog = {
    get open() {
      return state.open;
    },
    close() {
      calls.push("close");
      state.open = false;
      state.modal = false;
    },
    show() {
      calls.push("show");
      state.open = true;
    },
    showModal() {
      calls.push("showModal");
      state.open = true;
      state.modal = true;
    },
    matches: (selector: string) => selector === ":modal" && state.modal,
  };
  return { dialog, calls, state };
}

/**
 * Staging, 2026-12-14: LastPass draws its passkey picker into the page, under the modal step-up
 * dialog's inert page, so it couldn't be clicked. While the passkey prompt runs, the dialog stays
 * open but not modal.
 */
describe("present", () => {
  it("opens a modal dialog", () => {
    const { dialog, calls, state } = fakeDialog();
    expect(present(dialog, true)).toBe(true);
    expect(calls).toEqual(["showModal"]);
    expect(state).toEqual({ open: true, modal: true });
  });

  it("leaves the page usable while the passkey prompt runs, then turns modal again", () => {
    const { dialog, calls, state } = fakeDialog();
    present(dialog, true);
    expect(present(dialog, false)).toBe(true);
    expect(state).toEqual({ open: true, modal: false });
    expect(present(dialog, true)).toBe(true);
    expect(state).toEqual({ open: true, modal: true });
    expect(calls).toEqual(["showModal", "close", "show", "close", "showModal"]);
  });

  it("does nothing when the dialog is already open in that mode", () => {
    const { dialog, calls } = fakeDialog();
    present(dialog, false);
    expect(present(dialog, false)).toBe(false);
    expect(calls).toEqual(["show"]);
  });
});
