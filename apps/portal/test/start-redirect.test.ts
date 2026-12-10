import { describe, expect, it } from "vitest";
import { startTarget } from "../components/start-redirect";

const MEMBERSHIP = {
  workspaceId: "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91",
  workspaceName: "Casa Prueba",
  role: "owner" as const,
  status: "active" as const,
};

describe("/start (spec 029 FR-003)", () => {
  it("sends a business access with no workspace to the provider panel", () => {
    expect(startTarget({ memberships: [], hasProviderAccess: true })).toBe("provider");
  });

  it("keeps hosts, including hosts who are also accesses, in the host portal", () => {
    expect(startTarget({ memberships: [MEMBERSHIP], hasProviderAccess: true })).toBe("host");
    expect(startTarget({ memberships: [], hasProviderAccess: false })).toBe("host");
  });
});
