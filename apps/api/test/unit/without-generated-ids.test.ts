import { withoutGeneratedIds } from "@guidesk/testing/text";
import { describe, expect, it } from "vitest";

describe("withoutGeneratedIds", () => {
  it("removes UUIDs and long hex runs that can hold a code's digits, and keeps the code itself", () => {
    const body = JSON.stringify({
      id: "5264f629-0c1b-4ea8-9fcc-6f0fb4821a3e",
      etag: "a94821f0c3b2d1e0a94821f0",
      note: "code 4821",
    });
    const cleaned = withoutGeneratedIds(body);
    expect(cleaned).toBe('{"id":"<id>","etag":"<hex>","note":"code 4821"}');
    expect(withoutGeneratedIds('{"id":"5264f629-0c1b-4ea8-9fcc-6f0fb4821a3e"}')).not.toContain(
      "4821",
    );
  });
});
