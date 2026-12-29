import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { waitForPasskey } from "../components/admin/support-entry-dialog";
import { addPropertyHref } from "../lib/support";

/**
 * Spec 047 part B: the faults the staging check of support access found (2026-12-28), each kept
 * from coming back.
 */
const portal = path.join(__dirname, "..");
const read = (file: string) => readFileSync(path.join(portal, file), "utf8");

/** Every .tsx file under `dir`, Finder copies («name 2.tsx») aside. */
function sources(dir: string): string[] {
  return readdirSync(path.join(portal, dir)).flatMap((name) => {
    const relative = path.join(dir, name);
    if (statSync(path.join(portal, relative)).isDirectory()) return sources(relative);
    return name.endsWith(".tsx") && !/ \d\.tsx$/.test(name) ? [relative] : [];
  });
}

describe("the passkey request in a dialog (FR-B01)", () => {
  it("leaves the dialog not modal while the request waits, and modal again however it ends", async () => {
    const states: boolean[] = [];
    let finish: (ok: boolean) => void = () => undefined;
    const pending = waitForPasskey(
      (waiting) => states.push(waiting),
      () => new Promise<boolean>((resolve) => (finish = resolve)),
    );
    expect(states).toEqual([true]);
    finish(false);
    await expect(pending).resolves.toBe(false);
    expect(states).toEqual([true, false]);

    const failed = waitForPasskey(
      (waiting) => states.push(waiting),
      () => Promise.reject(new Error("passkey unavailable")),
    );
    await expect(failed).rejects.toThrow("passkey unavailable");
    expect(states).toEqual([true, false, true, false]);
  });

  it("passes `modal` to the dialog wherever a component asks for a passkey itself", () => {
    const callers = sources("components").filter((file) => read(file).includes("passkeyStepUp("));
    expect(callers.sort()).toEqual([
      path.join("components", "admin", "support-entry-dialog.tsx"),
      path.join("components", "step-up-dialog.tsx"),
    ]);
    for (const file of callers) expect(read(file), file).toMatch(/<Modal[^>]*\smodal=\{/s);
  });
});

describe("the support house page (FR-B02)", () => {
  it("has a rule in the stylesheet for every class it names", () => {
    const page = read("components/properties/support-house.tsx");
    const css = read("app/globals.css");
    const names = [...page.matchAll(/className="([^"]+)"/g)].flatMap((match) =>
      match[1]!.split(/\s+/).filter((name) => name.startsWith("support-house")),
    );
    expect(new Set(names)).toEqual(
      new Set(["support-house", "support-house-link", "support-house-title"]),
    );
    for (const name of names) {
      expect(css, name).toMatch(new RegExp(`\\.${name}(?![\\w-])[^{]*\\{`));
    }
  });
});

describe("«Agregar propiedad» (FR-B03)", () => {
  it("opens the blank form in a support access and the start options otherwise", () => {
    expect(addPropertyHref("es", "support")).toBe("/es/properties/new/blank");
    expect(addPropertyHref("en", "owner")).toBe("/en/properties/new");
  });
});
