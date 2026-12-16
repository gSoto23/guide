import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Phase 6 audit, STD-P6-03: `migrate` applies only the migrations whose journal time is later than
 * the newest one the database already has, and skips the others without a word. CI always starts
 * from an empty database, so only this test sees it. When two branches add a migration, the one that
 * merges second generates its own again on top of `main`.
 */
interface Entry {
  idx: number;
  when: number;
  tag: string;
}

const { entries } = JSON.parse(
  readFileSync(new URL("../migrations/meta/_journal.json", import.meta.url), "utf8"),
) as { entries: Entry[] };

describe("the migration journal", () => {
  it("has each migration later than the one before it, so none is skipped", () => {
    expect(entries.length).toBeGreaterThan(0);
    const skipped = entries
      .filter((entry, i) => i > 0 && entry.when <= entries[i - 1]!.when)
      .map((entry) => entry.tag);
    expect(skipped, "Generate these migrations again on top of main").toEqual([]);
    expect(entries.map((entry) => entry.idx)).toEqual(entries.map((_, i) => i));
  });
});
