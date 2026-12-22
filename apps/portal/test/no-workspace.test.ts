import { describe, expect, it } from "vitest";
import { needsWorkspace, noWorkspacePath, startTarget } from "../lib/no-workspace";

const MEMBERSHIP = {
  workspaceId: "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91",
  workspaceName: "Casa Prueba",
  role: "owner" as const,
  status: "active" as const,
};

function account(memberships: (typeof MEMBERSHIP)[], isStaff: boolean, hasProviderAccess: boolean) {
  return { memberships, isStaff, hasProviderAccess };
}

describe("/start (spec 041 FR-010; spec 029 FR-003)", () => {
  it("keeps anyone with a workspace in the host portal, staff and business accesses included", () => {
    expect(startTarget(account([MEMBERSHIP], false, false))).toBe("host");
    expect(startTarget(account([MEMBERSHIP], true, false))).toBe("host");
    expect(startTarget(account([MEMBERSHIP], false, true))).toBe("host");
    expect(startTarget(account([MEMBERSHIP], true, true))).toBe("host");
  });

  it("sends staff with no workspace to Administración, before a business access they also have", () => {
    expect(startTarget(account([], true, false))).toBe("admin");
    expect(startTarget(account([], true, true))).toBe("admin");
  });

  it("sends a business access with no workspace to its panel", () => {
    expect(startTarget(account([], false, true))).toBe("provider");
  });

  it("sends anyone else with no workspace to Inicio's empty state, never to onboarding", () => {
    expect(startTarget(account([], false, false))).toBe("empty");
    expect(noWorkspacePath("es", "empty")).toBe("/es/home");
    expect(noWorkspacePath("en", "admin")).toBe("/en/admin");
    expect(noWorkspacePath("es", "provider")).toBe("/es/provider");
  });
});

describe("pages that need a workspace (spec 041 FR-012)", () => {
  it("lets the person's own pages and /start through", () => {
    for (const path of [
      "/es/start",
      "/es/settings",
      "/en/settings/account",
      "/es/settings/security",
      "/es/settings/security-log",
      "/es/settings/account/",
    ]) {
      expect(needsWorkspace(path), path).toBe(false);
    }
  });

  it("stands in for every other host page, the workspace's settings included", () => {
    for (const path of [
      "/es/home",
      "/es/properties/new",
      "/es/properties/00000000-0000-4000-8000-000000000000/guide",
      "/es/calendar",
      "/en/extras",
      "/es/settings/plan",
      "/es/settings/workspace",
      "/es/settings/members",
    ]) {
      expect(needsWorkspace(path), path).toBe(true);
    }
  });
});
