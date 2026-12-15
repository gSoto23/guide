import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuideView,
  HostQuestionDetail,
  HostQuestionPage,
  PropertyDetail,
  PublishCheck,
  QuestionSaveResult,
} from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import { queryCounter } from "./provider-helpers.js";
import {
  READY_FACTS,
  insertProperty,
  seedTeam,
  wsApi,
  type TeamWorkspace,
} from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Preguntas (spec 032a US4, T025; contracts/host-api.md): the guests' questions the assistant
 * could not answer, saved into the house guide (published or not) or discarded, once, by role.
 * Synthetic data only.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let other: TeamWorkspace;
let casa = "";
let cerro = "";
let otherHouse = "";
/** A third house (the API asks larger workspaces for a second factor). */
let unready = "";
const conversations = new Map<string, string>();
let seq = 0;

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

async function aHouse(member: TeamWorkspace, name: string): Promise<string> {
  const created = await wsApi(ctx, member.owner, "POST", member.workspaceId, "/properties", {
    ...READY_FACTS,
    name,
  });
  expect(created.statusCode, created.body).toBe(201);
  return (created.json() as PropertyDetail).id;
}

async function conversationOf(workspaceId: string, propertyId: string): Promise<string> {
  const known = conversations.get(propertyId);
  if (known) return known;
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO conversation (workspace_id, property_id, cookie_hash, language, status,
       needs_host_reason)
     VALUES ($1, $2, md5(random()::text) || md5(random()::text), 'es', 'needs_host',
       'not_confident') RETURNING id`,
    [workspaceId, propertyId],
  );
  conversations.set(propertyId, rows[0]!.id);
  return rows[0]!.id;
}

/** A guest message the assistant didn't answer, and its trace. */
async function aQuestion(
  propertyId: string,
  options: { at?: string; reason?: string; text?: string; workspaceId?: string } = {},
): Promise<string> {
  const workspaceId = options.workspaceId ?? team.workspaceId;
  const conversationId = await conversationOf(workspaceId, propertyId);
  const at = options.at ?? new Date().toISOString();
  seq += 1;
  const { rows: message } = await db.query<{ id: string }>(
    `INSERT INTO chat_message (workspace_id, conversation_id, seq, author, body, created_at)
     VALUES ($1, $2, $3, 'guest', $4, $5) RETURNING id`,
    [workspaceId, conversationId, seq, options.text ?? "¿Hay farmacia cerca?", at],
  );
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO agent_trace (workspace_id, conversation_id, guest_message_id, decision, reason,
       created_at)
     VALUES ($1, $2, $3, 'held', $4, $5) RETURNING id`,
    [workspaceId, conversationId, message[0]!.id, options.reason ?? "not_confident", at],
  );
  return rows[0]!.id;
}

async function publish(propertyId: string): Promise<void> {
  const check = (
    await wsApi(
      ctx,
      team.owner,
      "GET",
      team.workspaceId,
      `/properties/${propertyId}/guide/publish-check`,
    )
  ).json() as PublishCheck;
  const published = await wsApi(
    ctx,
    team.owner,
    "POST",
    team.workspaceId,
    `/properties/${propertyId}/guide/publish`,
    { expectedRevisionHash: check.revisionHash },
  );
  expect(published.statusCode, published.body).toBeLessThan(300);
}

async function guideOf(propertyId: string): Promise<GuideView> {
  return (
    await wsApi(ctx, team.owner, "GET", team.workspaceId, `/properties/${propertyId}/guide`)
  ).json() as GuideView;
}

const list = async (query = "") =>
  (
    await wsApi(ctx, team.owner, "GET", team.workspaceId, `/questions${query}`)
  ).json() as HostQuestionPage;

const save = (traceId: string, body: object, member = team.owner) =>
  wsApi(ctx, member, "POST", team.workspaceId, `/questions/${traceId}/save`, body);

const discard = (traceId: string, member = team.owner) =>
  wsApi(ctx, member, "POST", team.workspaceId, `/questions/${traceId}/discard`);

async function resolutionOf(traceId: string) {
  const { rows } = await db.query<{
    outcome: string;
    published: boolean;
    item_id: string | null;
    section_id: string | null;
  }>(
    `SELECT outcome, published, item_id, section_id FROM question_resolution WHERE trace_id = $1`,
    [traceId],
  );
  return rows[0] ?? null;
}

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "preguntas");
  other = await seedTeam(ctx, db, "preguntas-otro");
  await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
    team.workspaceId,
  ]);
  casa = await aHouse(team, "Casa Colibrí");
  cerro = await aHouse(team, "Cabina del Cerro");
  unready = await aHouse(team, "Casa sin datos");
  otherHouse = await aHouse(other, "Casa Ajena");
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

describe("the list (FR-021, FR-022)", () => {
  it("lists pending questions newest first with their reason, as plain text", async () => {
    const older = await aQuestion(casa, { at: daysAgo(2), text: "¿Dónde dejo la basura?" });
    const capped = await aQuestion(cerro, { at: daysAgo(1), reason: "monthly_limit" });
    const markup = await aQuestion(casa, { text: "¿Hay <b>piscina</b>? <script>x</script>" });
    await aQuestion(casa, { at: daysAgo(100), text: "Muy vieja" });
    await aQuestion(casa, { reason: "emergency", text: "No es una pregunta sin respuesta" });
    const removed = await insertProperty(db, team.workspaceId, { status: "removed" });
    await aQuestion(removed, { text: "Casa quitada" });

    const page = await list();
    const ids = page.items.map((item) => item.traceId);
    expect(ids).toEqual([markup, capped, older]);
    expect(page.counts.pending).toBe(3);
    expect(page.next).toBeNull();
    expect(page.items[0]).toMatchObject({
      propertyId: casa,
      propertyName: "Casa Colibrí",
      text: "¿Hay <b>piscina</b>? <script>x</script>",
      reason: "no_info",
    });
    expect(page.items[1]).toMatchObject({ propertyName: "Cabina del Cerro", reason: "reply_cap" });
    expect(page.items[0]!.resolution).toBeUndefined();

    const filtered = await list(`?propertyId=${cerro}`);
    expect(filtered.items.map((item) => item.traceId)).toEqual([capped]);
    expect(filtered.counts.pending).toBe(1);

    for (const traceId of ids) expect((await discard(traceId)).statusCode).toBe(200);
  });

  it("pages 50 at a time and refuses a broken cursor", async () => {
    const house = await insertProperty(db, team.workspaceId, { name: "Casa con dudas" });
    for (let i = 0; i < 52; i += 1) {
      await aQuestion(house, { at: daysAgo(3 + i / 100), text: `Pregunta ${i}` });
    }
    const first = await list(`?propertyId=${house}`);
    expect(first.items).toHaveLength(50);
    expect(first.counts.pending).toBe(52);
    const times = first.items.map((item) => item.at);
    expect([...times].sort().reverse()).toEqual(times);
    const second = await list(`?propertyId=${house}&cursor=${first.next}`);
    expect(second.items).toHaveLength(2);
    expect(second.next).toBeNull();
    const all = new Set([...first.items, ...second.items].map((item) => item.traceId));
    expect(all.size).toBe(52);
    const bad = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/questions?cursor=nope");
    expect(bad.statusCode).toBe(422);
  });

  it("reads a page in at most 3 queries beyond the route's own", async () => {
    const count = queryCounter(ctx);
    const baseline = await count(async () => {
      const response = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/questions?status=x");
      expect(response.statusCode).toBe(422);
    });
    const reading = await count(async () => {
      const response = await wsApi(ctx, team.owner, "GET", team.workspaceId, "/questions");
      expect(response.statusCode, response.body).toBe(200);
    });
    expect(reading - baseline).toBeLessThanOrEqual(3);
  });

  it("forgets questions whose conversation was deleted", async () => {
    const house = await insertProperty(db, team.workspaceId, { name: "Casa efímera" });
    await aQuestion(house, { text: "Se borrará" });
    await db.query(`DELETE FROM conversation WHERE id = $1`, [conversations.get(house)]);
    expect((await list(`?propertyId=${house}`)).items).toEqual([]);
  });
});

describe("the card (FR-023)", () => {
  it("offers the house guide's own blocks and says who may save", async () => {
    const traceId = await aQuestion(casa);
    const guide = await guideOf(casa);
    const owner = (
      await wsApi(ctx, team.owner, "GET", team.workspaceId, `/questions/${traceId}`)
    ).json() as HostQuestionDetail;
    expect(owner.question.traceId).toBe(traceId);
    expect(owner.blocks.map((block) => block.id)).toEqual(
      guide.sections.map((section) => section.id),
    );
    expect(owner.canSave).toBe(true);
    expect(typeof owner.hasUnpublishedChanges).toBe("boolean");
    const agent = (
      await wsApi(ctx, team.agent, "GET", team.workspaceId, `/questions/${traceId}`)
    ).json() as HostQuestionDetail;
    expect(agent.canSave).toBe(false);
    expect((await discard(traceId)).statusCode).toBe(200);
  });
});

describe("saving into the guide (FR-024, FR-025)", () => {
  it("adds the answer at the end of the block and publishes the guide", async () => {
    const traceId = await aQuestion(casa);
    const section = (await guideOf(casa)).sections[0]!;
    const response = await save(traceId, {
      sectionId: section.id,
      text: "La farmacia está a 300 m, frente al parque.",
      publish: true,
    });
    expect(response.statusCode, response.body).toBe(200);
    const result = response.json() as QuestionSaveResult;
    expect(result).toMatchObject({ outcome: "saved", published: true });
    const guide = await guideOf(casa);
    expect(guide.status).toBe("published");
    expect(guide.hasUnpublishedChanges).toBe(false);
    const items = guide.sections.find((s) => s.id === section.id)!.items;
    expect(items.at(-1)!.id).toBe(result.itemId);
    expect(await resolutionOf(traceId)).toMatchObject({
      outcome: "saved",
      published: true,
      item_id: result.itemId,
      section_id: section.id,
    });
    const resolved = await list("?status=resolved");
    expect(resolved.items.find((item) => item.traceId === traceId)?.resolution).toMatchObject({
      outcome: "saved",
    });
    const again = await save(traceId, { sectionId: section.id, text: "Otra", publish: true });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "already_resolved" });
  });

  it("keeps the answer as a draft with «Guardar sin publicar»", async () => {
    await publish(cerro);
    const traceId = await aQuestion(cerro);
    const section = (await guideOf(cerro)).sections[1]!;
    const response = await save(traceId, {
      sectionId: section.id,
      text: "Hay parqueo para dos carros.",
      publish: false,
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toMatchObject({ published: false });
    const guide = await guideOf(cerro);
    expect(guide.hasUnpublishedChanges).toBe(true);
    expect(await resolutionOf(traceId)).toMatchObject({ outcome: "saved", published: false });
    const detail = (
      await wsApi(ctx, team.owner, "GET", team.workspaceId, `/questions/${await aQuestion(cerro)}`)
    ).json() as HostQuestionDetail;
    expect(detail.hasUnpublishedChanges).toBe(true);
  });

  it("saves nothing when the guide can't be published", async () => {
    const house = unready;
    await db.query(`UPDATE property SET setup_status = 'needs_details' WHERE id = $1`, [house]);
    const traceId = await aQuestion(house);
    const section = (await guideOf(house)).sections[0]!;
    const before = section.items.length;
    const response = await save(traceId, { sectionId: section.id, text: "Sí.", publish: true });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: "not_ready_to_publish" });
    expect(await resolutionOf(traceId)).toBeNull();
    const after = (await guideOf(house)).sections.find((s) => s.id === section.id)!;
    expect(after.items).toHaveLength(before);
  });

  it("refuses another house's block (404) and a block that is gone (410)", async () => {
    const traceId = await aQuestion(casa);
    const cerroSection = (await guideOf(cerro)).sections[0]!;
    const elsewhere = await save(traceId, {
      sectionId: cerroSection.id,
      text: "x",
      publish: false,
    });
    expect(elsewhere.statusCode).toBe(404);
    const gone = await save(traceId, {
      sectionId: "00000000-0000-4000-8000-000000000000",
      text: "x",
      publish: false,
    });
    expect(gone.statusCode).toBe(410);
    expect(gone.json()).toMatchObject({ code: "section_gone" });
    expect(await resolutionOf(traceId)).toBeNull();
  });

  it("asks before saving an access code, then keeps it acknowledged", async () => {
    const traceId = await aQuestion(casa);
    const section = (await guideOf(casa)).sections[0]!;
    const body = { sectionId: section.id, text: "El código de la puerta es 4821.", publish: false };
    const first = await save(traceId, body);
    expect(first.statusCode).toBe(409);
    expect(first.json()).toMatchObject({ code: "contains_access_code" });
    const confirmed = await save(traceId, { ...body, confirmCodes: true });
    expect(confirmed.statusCode, confirmed.body).toBe(200);
    const { itemId } = confirmed.json() as QuestionSaveResult;
    const { rows } = await db.query<{ ack: string | null }>(
      `SELECT code_warning_ack AS ack FROM guide_item WHERE id = $1`,
      [itemId],
    );
    expect(rows[0]!.ack).toMatch(/^[a-f0-9]+$/);
  });

  it("resolves once when two saves race", async () => {
    const traceId = await aQuestion(casa);
    const section = (await guideOf(casa)).sections[0]!;
    const body = { sectionId: section.id, text: "Sí, hay toallas de playa.", publish: false };
    const [a, b] = await Promise.all([save(traceId, body), save(traceId, body)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
  });
});

describe("roles and workspaces (FR-025a, SEC-14, SEC-28)", () => {
  it("lets an invitado read and discard but not save", async () => {
    const traceId = await aQuestion(casa);
    const section = (await guideOf(casa)).sections[0]!;
    const listed = await wsApi(ctx, team.agent, "GET", team.workspaceId, "/questions");
    expect(listed.statusCode).toBe(200);
    const saved = await save(
      traceId,
      { sectionId: section.id, text: "x", publish: false },
      team.agent,
    );
    expect(saved.statusCode).toBe(403);
    expect((await discard(traceId, team.agent)).statusCode).toBe(200);
    expect(await resolutionOf(traceId)).toMatchObject({ outcome: "discarded", item_id: null });
    expect((await discard(traceId, team.admin)).statusCode).toBe(409);
  });

  it("keeps workspaces apart", async () => {
    const foreign = await aQuestion(otherHouse, { workspaceId: other.workspaceId });
    const outsider = await wsApi(ctx, other.owner, "GET", team.workspaceId, "/questions");
    expect(outsider.statusCode).toBe(404);
    const viaOwn = await wsApi(ctx, team.owner, "GET", team.workspaceId, `/questions/${foreign}`);
    expect(viaOwn.statusCode).toBe(404);
    expect((await discard(foreign)).statusCode).toBe(404);
    expect((await list()).items.some((item) => item.traceId === foreign)).toBe(false);
    const signedOut = await wsApi(
      ctx,
      { email: "", cookie: "", userId: "" },
      "GET",
      team.workspaceId,
      "/questions",
    );
    expect(signedOut.statusCode).toBe(401);
  });
});
