import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type {
  GuideView,
  HostQuestionDetail,
  HostQuestionGroupPage,
  HostQuestionPage,
  PropertyDetail,
  PublishCheck,
  QuestionGroupAnswerResult,
  QuestionSaveResult,
  SectionWriteResult,
} from "@guidesk/contracts";
import { questionKey } from "@guidesk/domain";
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

/**
 * The fixed list of packages/domain/test/questions/key.test.ts (spec 035 R11): the SQL key gives
 * the same keys as `questionKey`. Change both together.
 */
const KEY_CASES: readonly (readonly [string | null, string | null])[] = [
  ["¿Tienen un adaptador de enchufe para Europa?", "tienen un adaptador de enchufe para europa"],
  ["tienen un adaptador de enchufe para europa", "tienen un adaptador de enchufe para europa"],
  [
    "  ¡¿TIENEN un   adaptador... de enchufe, para EUROPA?!  ",
    "tienen un adaptador de enchufe para europa",
  ],
  ["¿Dónde está la farmacia más cercana?", "donde esta la farmacia mas cercana"],
  ["ÁÀÂÄ éèêë ÍÌÎÏ óòôö ÚÙÛÜ", "aaaa eeee iiii oooo uuuu"],
  ["¿Hay pingüinos? Ñandú, Çedilla", "hay pinguinos nandu cedilla"],
  ["Is there a hair-dryer?\nThanks!", "is there a hair dryer thanks"],
  ["What's the Wi-Fi password? 🙏", "what s the wi fi password"],
  ["«Check-out» a las 11:00 — ¿se puede tarde?", "check out a las 11 00 se puede tarde"],
  ["Hay\u00a0toallas\tde\u00a0playa", "hay toallas de playa"],
  [" \n\t ", null],
  ["¿?¡! ...", null],
  [null, null],
];

describe("question groups (spec 035 R11, contracts/v2a-api.md)", () => {
  let crew: TeamWorkspace;
  let almendro = "";
  let bambu = "";
  let ceiba = "";

  beforeAll(async () => {
    crew = await seedTeam(ctx, db, "preguntas-grupos");
    await db.query(`UPDATE workspace SET extra_property_plan = 'business' WHERE id = $1`, [
      crew.workspaceId,
    ]);
    almendro = await aHouse(crew, "Casa Almendro");
    bambu = await aHouse(crew, "Casa Bambú");
    ceiba = await aHouse(crew, "Casa Ceiba");
  });

  const ask = (propertyId: string, text: string | null, at?: string) =>
    text === null
      ? aSilentQuestion(propertyId, at)
      : aQuestion(propertyId, { workspaceId: crew.workspaceId, text, ...(at ? { at } : {}) });

  /** A question whose guest message is gone: no text. */
  async function aSilentQuestion(propertyId: string, at = new Date().toISOString()) {
    const conversationId = await conversationOf(crew.workspaceId, propertyId);
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO agent_trace (workspace_id, conversation_id, decision, reason, created_at)
       VALUES ($1, $2, 'held', 'not_confident', $3) RETURNING id`,
      [crew.workspaceId, conversationId, at],
    );
    return rows[0]!.id;
  }

  const groups = async (query = "", member = crew.owner) => {
    const response = await wsApi(
      ctx,
      member,
      "GET",
      crew.workspaceId,
      `/questions?status=pending&grouped=true${query}`,
    );
    expect(response.statusCode, response.body).toBe(200);
    return response.json() as HostQuestionGroupPage;
  };

  const answer = (body: object, member = crew.owner) =>
    wsApi(ctx, member, "POST", crew.workspaceId, "/questions/groups/answer", body);

  const discardAll = (traceIds: string[], member = crew.owner) =>
    wsApi(ctx, member, "POST", crew.workspaceId, "/questions/discard", { traceIds });

  const guide = async (propertyId: string) =>
    (
      await wsApi(ctx, crew.owner, "GET", crew.workspaceId, `/properties/${propertyId}/guide`)
    ).json() as GuideView;

  const blockOf = async (propertyId: string, kind: string) =>
    (await guide(propertyId)).sections.find((section) => section.kind === kind)!;

  /** Discards whatever is still pending, so each test starts from an empty list. */
  async function clear(): Promise<void> {
    let page = await groups();
    while (page.groups.length > 0) {
      const traceIds = page.groups.flatMap((group) => group.traceIds);
      const response = await discardAll(traceIds);
      expect(response.statusCode, response.body).toBe(200);
      page = await groups();
    }
  }

  it("groups the same question across houses, newest group first", async () => {
    const latest = daysAgo(0.5);
    const adapter = [
      await ask(almendro, "¿Tienen un adaptador de enchufe para Europa?", daysAgo(3)),
      await ask(bambu, "tienen un adaptador de enchufe para europa", daysAgo(2)),
      await ask(ceiba, "¡Tienen un adaptador de enchufe, para Europa!", daysAgo(1)),
      await ask(almendro, "¿TIENEN un adaptador de enchufe para Europa?", latest),
    ];
    const towels = [
      await ask(bambu, "¿Hay toallas de playa?", daysAgo(0.2)),
      // The latest question gives the group its text and its reason.
      await aQuestion(bambu, {
        workspaceId: crew.workspaceId,
        text: "Hay toallas de playa",
        at: daysAgo(0.1),
        reason: "monthly_limit",
      }),
    ];
    const silent = await ask(ceiba, null, daysAgo(0.3));
    const resolved = await ask(ceiba, "¿Tienen un adaptador de enchufe para Europa?");
    expect((await discardAll([resolved])).json()).toEqual({ discarded: 1 });
    await ask(bambu, "¿Tienen un adaptador de enchufe para Europa?", daysAgo(100));

    const page = await groups();
    expect(page.counts.pending).toBe(7);
    expect(page.next).toBeNull();
    expect(page.groups.map((group) => group.traceIds)).toEqual([
      [...towels].reverse(),
      [silent],
      [...adapter].reverse(),
    ]);
    expect(page.groups[0]).toMatchObject({
      key: "hay toallas de playa",
      text: "Hay toallas de playa",
      reason: "reply_cap",
      count: 2,
      houses: [{ id: bambu, name: "Casa Bambú" }],
    });
    expect(page.groups[1]).toMatchObject({ key: null, text: null, reason: "no_info", count: 1 });
    expect(page.groups[2]).toMatchObject({
      key: "tienen un adaptador de enchufe para europa",
      text: "¿TIENEN un adaptador de enchufe para Europa?",
      reason: "no_info",
      count: 4,
      houses: [
        { id: almendro, name: "Casa Almendro" },
        { id: bambu, name: "Casa Bambú" },
        { id: ceiba, name: "Casa Ceiba" },
      ],
      latestAt: latest,
    });
    const times = page.groups.map((group) => group.latestAt);
    expect([...times].sort().reverse()).toEqual(times);

    const inBambu = await groups(`&propertyId=${bambu}`);
    expect(inBambu.counts.pending).toBe(3);
    expect(inBambu.groups.map((group) => group.count)).toEqual([2, 1]);
    expect(inBambu.groups[1]!.houses).toEqual([{ id: bambu, name: "Casa Bambú" }]);

    // Without grouped=true the list is the one it was; resolved questions are never grouped.
    const flat = (
      await wsApi(ctx, crew.owner, "GET", crew.workspaceId, "/questions?status=pending")
    ).json() as HostQuestionPage;
    expect(flat.items).toHaveLength(7);
    const resolvedGrouped = await wsApi(
      ctx,
      crew.owner,
      "GET",
      crew.workspaceId,
      "/questions?status=resolved&grouped=true",
    );
    expect(resolvedGrouped.statusCode).toBe(422);

    const discarded = await discardAll(page.groups.flatMap((group) => group.traceIds));
    expect(discarded.statusCode, discarded.body).toBe(200);
    expect(discarded.json()).toEqual({ discarded: 7 });
    expect(await groups()).toEqual({ groups: [], counts: { pending: 0 }, next: null });
  });

  it("pages 50 groups at a time and refuses a broken cursor", async () => {
    for (let i = 0; i < 52; i += 1) {
      await ask(almendro, `¿Pregunta número ${i}?`, daysAgo(1 + i / 100));
    }
    const first = await groups();
    expect(first.groups).toHaveLength(50);
    expect(first.counts.pending).toBe(52);
    expect(first.next).toEqual(expect.any(String));
    const times = first.groups.map((group) => group.latestAt);
    expect([...times].sort().reverse()).toEqual(times);
    const second = await groups(`&cursor=${first.next}`);
    expect(second.groups).toHaveLength(2);
    expect(second.next).toBeNull();
    const keys = new Set([...first.groups, ...second.groups].map((group) => group.key));
    expect(keys.size).toBe(52);
    expect(keys.has("pregunta numero 51")).toBe(true);
    const bad = await wsApi(
      ctx,
      crew.owner,
      "GET",
      crew.workspaceId,
      "/questions?status=pending&grouped=true&cursor=nope",
    );
    expect(bad.statusCode).toBe(422);
    await clear();
  });

  it("reads a page of groups in at most 3 queries beyond the route's own", async () => {
    await ask(almendro, "¿Hay hielo?");
    await ask(bambu, "¿Hay hielo?");
    const count = queryCounter(ctx);
    const baseline = await count(async () => {
      const response = await wsApi(
        ctx,
        crew.owner,
        "GET",
        crew.workspaceId,
        "/questions?status=x&grouped=true",
      );
      expect(response.statusCode).toBe(422);
    });
    const reading = await count(async () => {
      expect((await groups()).groups).toHaveLength(1);
    });
    expect(reading - baseline).toBeLessThanOrEqual(3);
    await clear();
  });

  it("computes the same key in SQL as questionKey on the fixed list", async () => {
    const seeded: { traceId: string; input: string | null; key: string | null }[] = [];
    for (const [input, key] of KEY_CASES) {
      seeded.push({ traceId: await ask(ceiba, input), input, key });
    }
    const page = await groups(`&propertyId=${ceiba}`);
    for (const { traceId, input, key } of seeded) {
      const group = page.groups.find((candidate) => candidate.traceIds.includes(traceId));
      expect(group?.key, String(input)).toBe(key);
      expect(questionKey(input), String(input)).toBe(key);
    }
    // The three spellings of the adapter question are one group; each question without text is
    // its own.
    expect(page.groups.find((group) => group.key?.startsWith("tienen"))?.count).toBe(3);
    expect(page.groups.filter((group) => group.key === null)).toHaveLength(3);
    await clear();
  });

  it("answers a group in the block of that kind in each house, skipping a house without it", async () => {
    const inAlmendro = await ask(almendro, "¿Hay secadora de pelo?");
    const inBambu = [await ask(bambu, "¿Hay secadora de pelo?"), await ask(bambu, "hay secadora")];
    const inCeiba = await ask(ceiba, "¿Hay secadora de pelo?");
    await db.query(
      `DELETE FROM guide_section s USING guide g
        WHERE s.guide_id = g.id AND g.property_id = $1 AND s.kind = 'amenities'`,
      [ceiba],
    );
    const response = await answer({
      traceIds: [inAlmendro, ...inBambu, inCeiba],
      sectionKind: "amenities",
      text: "Sí, hay una secadora en el baño principal.",
      publish: true,
    });
    expect(response.statusCode, response.body).toBe(200);
    const result = response.json() as QuestionGroupAnswerResult;
    expect(result.skipped).toEqual([{ propertyId: ceiba, reason: "no_block" }]);
    expect(result.saved.map((entry) => entry.propertyId).sort()).toEqual([almendro, bambu].sort());
    for (const entry of result.saved) {
      expect(entry.published).toBe(true);
      const view = await guide(entry.propertyId);
      expect(view.status).toBe("published");
      expect(view.hasUnpublishedChanges).toBe(false);
      const block = view.sections.find((section) => section.kind === "amenities")!;
      expect(block.items.at(-1)!.id).toBe(entry.itemId);
    }
    const bambuItem = result.saved.find((entry) => entry.propertyId === bambu)!.itemId;
    for (const traceId of inBambu) {
      expect(await resolutionOf(traceId)).toMatchObject({
        outcome: "saved",
        published: true,
        item_id: bambuItem,
      });
    }
    expect(await resolutionOf(inAlmendro)).toMatchObject({ outcome: "saved" });
    expect(await resolutionOf(inCeiba)).toBeNull();
    expect((await groups()).groups.map((group) => group.traceIds)).toEqual([[inCeiba]]);
    await clear();
  });

  it("writes nothing in any house when one house's guide can't be published", async () => {
    // Newest first: Bambú is saved and published before Almendro fails.
    const older = await ask(almendro, "¿Hay plancha?", daysAgo(1));
    const newer = await ask(bambu, "¿Hay plancha?");
    const before = (await blockOf(bambu, "appliances")).items.length;
    await db.query(`UPDATE property SET setup_status = 'needs_details' WHERE id = $1`, [almendro]);
    try {
      const response = await answer({
        traceIds: [older, newer],
        sectionKind: "appliances",
        text: "Sí, hay una plancha en el armario.",
        publish: true,
      });
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: "not_ready_to_publish" });
    } finally {
      await db.query(`UPDATE property SET setup_status = 'ready' WHERE id = $1`, [almendro]);
    }
    expect((await blockOf(bambu, "appliances")).items).toHaveLength(before);
    expect(await resolutionOf(older)).toBeNull();
    expect(await resolutionOf(newer)).toBeNull();
    await clear();
  });

  it("keeps the answer as a draft, and saves into one house's own block", async () => {
    const created = await wsApi(
      ctx,
      crew.owner,
      "POST",
      crew.workspaceId,
      `/properties/${almendro}/guide/sections`,
      { title: { es: "Piscina" } },
    );
    expect(created.statusCode, created.body).toBeLessThan(300);
    const pool = (created.json() as SectionWriteResult).section;
    const traceIds = [
      await ask(almendro, "¿La piscina es climatizada?"),
      await ask(almendro, "piscina climatizada?"),
    ];

    const twoHouses = await answer({
      traceIds: [...traceIds, await ask(bambu, "¿La piscina es climatizada?")],
      sectionId: pool.id,
      text: "No, el agua está a la temperatura ambiente.",
      publish: false,
    });
    expect(twoHouses.statusCode).toBe(422);
    const elsewhere = await answer({
      traceIds,
      sectionId: (await blockOf(bambu, "amenities")).id,
      text: "x",
      publish: false,
    });
    expect(elsewhere.statusCode).toBe(404);
    const both = await answer({
      traceIds,
      sectionId: pool.id,
      sectionKind: "amenities",
      text: "x",
      publish: false,
    });
    expect(both.statusCode).toBe(422);
    const neither = await answer({ traceIds, text: "x", publish: false });
    expect(neither.statusCode).toBe(422);

    const response = await answer({
      traceIds,
      sectionId: pool.id,
      text: "No, el agua está a la temperatura ambiente.",
      publish: false,
    });
    expect(response.statusCode, response.body).toBe(200);
    const result = response.json() as QuestionGroupAnswerResult;
    expect(result.skipped).toEqual([]);
    expect(result.saved).toEqual([
      { propertyId: almendro, itemId: expect.any(String), published: false },
    ]);
    const view = await guide(almendro);
    expect(view.hasUnpublishedChanges).toBe(true);
    const block = view.sections.find((section) => section.id === pool.id)!;
    expect(block.items.map((item) => item.id)).toEqual([result.saved[0]!.itemId]);
    for (const traceId of traceIds) {
      expect(await resolutionOf(traceId)).toMatchObject({
        outcome: "saved",
        published: false,
        section_id: pool.id,
      });
    }
    await clear();
  });

  it("writes nothing when a question is another account's, not a question, or resolved meanwhile", async () => {
    const mine = await ask(almendro, "¿Hay cuna para bebé?");
    const alsoMine = await ask(bambu, "¿Hay cuna para bebé?");
    const foreign = await aQuestion(otherHouse, {
      workspaceId: other.workspaceId,
      text: "¿Hay cuna para bebé?",
    });
    const notAQuestion = await aQuestion(almendro, {
      workspaceId: crew.workspaceId,
      reason: "emergency",
      text: "¿Hay cuna para bebé?",
    });
    const before = (await blockOf(almendro, "amenities")).items.length;
    const body = { sectionKind: "amenities", text: "Sí, hay una cuna.", publish: false };

    for (const traceIds of [
      [mine, alsoMine, foreign],
      [mine, notAQuestion],
    ]) {
      const response = await answer({ ...body, traceIds });
      expect(response.statusCode).toBe(404);
      expect((await discardAll(traceIds)).statusCode).toBe(404);
    }
    expect(await resolutionOf(mine)).toBeNull();
    expect(await resolutionOf(alsoMine)).toBeNull();

    const single = await wsApi(
      ctx,
      crew.owner,
      "POST",
      crew.workspaceId,
      `/questions/${alsoMine}/discard`,
    );
    expect(single.statusCode).toBe(200);
    const late = await answer({ ...body, traceIds: [mine, alsoMine] });
    expect(late.statusCode).toBe(409);
    expect(late.json()).toMatchObject({ code: "already_resolved" });
    const lateDiscard = await discardAll([mine, alsoMine]);
    expect(lateDiscard.statusCode).toBe(409);
    expect(lateDiscard.json()).toMatchObject({ code: "already_resolved" });
    expect(await resolutionOf(mine)).toBeNull();
    expect((await blockOf(almendro, "amenities")).items).toHaveLength(before);
    await clear();
  });

  it("asks before an access code, and lets only those who manage houses answer", async () => {
    const traceIds = [
      await ask(almendro, "¿Cuál es el código?"),
      await ask(bambu, "cual es el codigo"),
    ];
    const body = {
      traceIds,
      sectionKind: "arrival",
      text: "El código de la puerta es 4821.",
      publish: false,
    };
    const asked = await answer(body);
    expect(asked.statusCode).toBe(409);
    expect(asked.json()).toMatchObject({ code: "contains_access_code" });
    expect(await resolutionOf(traceIds[0]!)).toBeNull();

    const invitado = await answer({ ...body, confirmCodes: true }, crew.agent);
    expect(invitado.statusCode).toBe(403);
    expect(await resolutionOf(traceIds[0]!)).toBeNull();

    const confirmed = await answer({ ...body, confirmCodes: true });
    expect(confirmed.statusCode, confirmed.body).toBe(200);
    const { saved } = confirmed.json() as QuestionGroupAnswerResult;
    expect(saved).toHaveLength(2);
    const { rows } = await db.query<{ ack: string | null }>(
      `SELECT code_warning_ack AS ack FROM guide_item WHERE id = ANY($1::uuid[])`,
      [saved.map((entry) => entry.itemId)],
    );
    expect(rows.map((row) => row.ack)).toEqual([
      expect.stringMatching(/^[a-f0-9]+$/),
      expect.stringMatching(/^[a-f0-9]+$/),
    ]);

    // Discarding many stays open to every member, as discarding one does.
    const toDiscard = [await ask(ceiba, "¿Hay gimnasio?"), await ask(ceiba, "¿Hay gimnasio?")];
    const discarded = await discardAll([...toDiscard, toDiscard[0]!], crew.agent);
    expect(discarded.statusCode, discarded.body).toBe(200);
    expect(discarded.json()).toEqual({ discarded: 2 });
    expect(await resolutionOf(toDiscard[1]!)).toMatchObject({ outcome: "discarded" });
    await clear();
  });
});
