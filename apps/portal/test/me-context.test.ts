import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { MeResponse } from "@guidesk/contracts";
import { MeProvider, ServerDrawn, useMeContext } from "../lib/me-context";
import { useWorkspace } from "../lib/use-workspace";

const ME: MeResponse = {
  user: { id: "u1", email: "ana@example.com", name: "Ana", preferredLanguage: "es" },
  memberships: [
    {
      workspaceId: "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91",
      workspaceName: "Casa Prueba",
      role: "owner",
      status: "active",
    },
  ],
  lastWorkspaceId: "3f6c2a1e-8b7d-4c2e-9f1a-0d5e6b7c8a91",
  mfa: { enabled: false },
  requiresMfaIn: [],
  isStaff: false,
  hasProviderAccess: false,
  support: null,
};

function Probe({ name }: { name: string }) {
  const me = useMeContext()?.me;
  const workspace = useWorkspace();
  return createElement("p", null, `${name}:${me?.user.name ?? "-"}:${workspace?.role ?? "-"}`);
}

function page(children: ReactNode): string {
  return renderToStaticMarkup(createElement(MeProvider, { locale: "es", initialMe: ME, children }));
}

describe("the account in the server's drawing (spec 042 FR-006)", () => {
  it("is drawn only inside ServerDrawn; elsewhere it waits for the page to be ready", () => {
    const html = page([
      createElement(Probe, { key: "a", name: "elsewhere" }),
      createElement(ServerDrawn, { key: "b", children: createElement(Probe, { name: "drawn" }) }),
    ]);
    expect(html).toContain("elsewhere:-:-");
    expect(html).toContain("drawn:Ana:owner");
  });

  it("wraps only the header and the four pages the server reads for", () => {
    const app = join(__dirname, "..", "app");
    const files = (function walk(folder: string): string[] {
      return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) return walk(path);
        return /\.tsx$/.test(entry.name) && !/ \d+\.tsx$/.test(entry.name) ? [path] : [];
      });
    })(app);
    const drawn = files
      .filter((file) => readFileSync(file, "utf8").includes("<ServerDrawn>"))
      .map((file) => relative(app, file).replaceAll("\\", "/"))
      .sort();
    expect(drawn).toEqual([
      "[locale]/(app)/home/page.tsx",
      "[locale]/(app)/layout.tsx",
      "[locale]/(app)/properties/[propertyId]/guide/page.tsx",
      "[locale]/(app)/properties/new/page.tsx",
      "[locale]/(app)/properties/page.tsx",
    ]);
  });
});
