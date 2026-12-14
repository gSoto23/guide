import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { MemberList } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { api } from "./invitation-helpers.js";
import { seedTeam, wsApi, type Member, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 032c US2 (T015, AC-SEC-007, AC-SEC-008): «Ajustes» puts the assistant, the contacts, the
 * plan and the team on one page, and «Cuenta» holds the workspace. The page only hides what a role
 * can't use; these are the rules the API keeps for each card. The role check runs before any
 * step-up, so every refusal here is a plain 403.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let adminMembership: string;

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "settings-roles");
  const members = (
    await wsApi(ctx, team.owner, "GET", team.workspaceId, "/members")
  ).json() as MemberList;
  adminMembership = members.members.find((member) => member.role === "admin")!.membershipId;
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

const forbidden = async (response: Awaited<ReturnType<typeof wsApi>>, label: string) => {
  expect(response.statusCode, label).toBe(403);
  expect(response.json(), label).toMatchObject({ code: "forbidden" });
};

const workspacePath = () => `/api/v1/workspaces/${team.workspaceId}`;
const asWorkspace = (member: Member, method: "POST" | "DELETE", suffix: string, body?: object) =>
  api(ctx, method, `${workspacePath()}${suffix}`, member.cookie, body);

describe("«Ajustes» by role", () => {
  it("lets an invitado read the Asistente card and nothing else on the page", async () => {
    const agent = team.agent;
    expect((await wsApi(ctx, agent, "GET", team.workspaceId, "/assistant")).statusCode).toBe(200);
    expect((await wsApi(ctx, agent, "GET", team.workspaceId, "/contact")).statusCode).toBe(200);

    await forbidden(
      await wsApi(ctx, agent, "PUT", team.workspaceId, "/assistant", {
        version: 1,
        tone: "formal",
        contacts: { mode: "all" },
        instructions: "",
      }),
      "PUT /assistant",
    );
    await forbidden(
      await wsApi(ctx, agent, "PUT", team.workspaceId, "/contact", {
        whatsappNumber: null,
        whatsappEnabled: false,
        email: null,
        emailEnabled: false,
        urgentPhone: null,
        version: 1,
      }),
      "PUT /contact",
    );
    await forbidden(await wsApi(ctx, agent, "GET", team.workspaceId, "/plan"), "GET /plan");
    await forbidden(await wsApi(ctx, agent, "GET", team.workspaceId, "/members"), "GET /members");
    await forbidden(
      await wsApi(ctx, agent, "PATCH", team.workspaceId, `/members/${adminMembership}`, {
        role: "agent",
      }),
      "PATCH /members/:id",
    );
    await forbidden(
      await wsApi(ctx, agent, "DELETE", team.workspaceId, `/members/${adminMembership}`),
      "DELETE /members/:id",
    );
    await forbidden(
      await wsApi(ctx, agent, "GET", team.workspaceId, "/invitations"),
      "GET /invitations",
    );
    await forbidden(
      await wsApi(
        ctx,
        agent,
        "POST",
        team.workspaceId,
        "/invitations",
        { email: "nuevo@example.com", role: "agent" },
        { "idempotency-key": crypto.randomUUID() },
      ),
      "POST /invitations",
    );
    const invitation = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/invitations").then(
      (response) => response.json() as { invitations: { id: string }[] },
    );
    const someId = invitation.invitations[0]?.id ?? crypto.randomUUID();
    await forbidden(
      await wsApi(ctx, agent, "POST", team.workspaceId, `/invitations/${someId}/resend`),
      "POST /invitations/:id/resend",
    );
    await forbidden(
      await wsApi(ctx, agent, "DELETE", team.workspaceId, `/invitations/${someId}`),
      "DELETE /invitations/:id",
    );
  });

  it("refuses an invitado the workspace name, and an admin the owner's actions in «Cuenta»", async () => {
    await forbidden(
      await api(ctx, "PATCH", workspacePath(), team.agent.cookie, { name: "Otro nombre" }),
      "agent PATCH /workspaces/:id",
    );
    await forbidden(
      await asWorkspace(team.admin, "POST", "/ownership-transfer", {
        membershipId: adminMembership,
      }),
      "admin ownership transfer",
    );
    await forbidden(
      await asWorkspace(team.admin, "DELETE", "", { confirmName: "x" }),
      "admin workspace delete",
    );
    await forbidden(await asWorkspace(team.admin, "POST", "/restore"), "admin restore");
  });

  it("lets an admin read and save the cards an owner does", async () => {
    for (const path of ["/assistant", "/contact", "/plan", "/members", "/invitations"]) {
      const response = await wsApi(ctx, team.admin, "GET", team.workspaceId, path);
      expect(response.statusCode, `admin GET ${path}`).toBe(200);
    }
    const assistant = (
      await wsApi(ctx, team.admin, "GET", team.workspaceId, "/assistant")
    ).json() as {
      version: number;
    };
    const saved = await wsApi(ctx, team.admin, "PUT", team.workspaceId, "/assistant", {
      version: assistant.version,
      tone: "formal",
      contacts: { mode: "all" },
      instructions: "",
    });
    expect(saved.statusCode).toBe(200);
  });
});
