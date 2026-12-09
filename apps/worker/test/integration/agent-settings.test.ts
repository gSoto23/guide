import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDb, type DbHandle } from "@guidesk/db";
import type { AnswerGuestInput } from "@guidesk/integrations";
import {
  assistantMessages,
  deps,
  guestSays,
  methods,
  run,
  seed,
  setSettings,
  stateOf,
  useChatDb,
} from "./chat-helpers.js";

/**
 * The reply job under feature 007 settings (T014, T020, T031): mandatory escalations, clarifying
 * questions and general answers, tone in every fixed text, and the host's preferences only in the
 * answer call's cached prefix. Spec 025 removed the topic levels and a property's own settings: the
 * chat has one mode and one set of settings per workspace. Fictional data only.
 */
let handle: DbHandle;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
});

afterAll(async () => {
  await handle.pool.end();
});

const answerInput = (calls: { method: string; input: unknown }[]) =>
  calls.find((call) => call.method === "answerGuest")?.input as AnswerGuestInput | undefined;

describe("mandatory escalations (feature 007 US1)", () => {
  it("never answers a mandatory escalation", async () => {
    const s = await seed();
    const { deps: d, llm } = deps();
    for (const message of [
      "Hay humo en la cocina",
      "Quiero un reembolso",
      "¿Podemos extender una noche extra?",
      "El aire acondicionado no funciona",
    ]) {
      expect(await run(s, d, await guestSays(s, message))).toBe("held");
    }
    expect(methods(llm).filter((method) => method === "answerGuest")).toEqual([]);
    const { traces } = await stateOf(s);
    expect(traces.map((trace) => trace.reason)).toEqual([
      "emergency",
      "money",
      "reservation_change",
      "malfunction",
    ]);
  });
});

describe("clarifying questions and general answers (feature 007 US2)", () => {
  // Spec 025: the second clarifying question in a row is handed off as not confident.
  it("sends one clarifying question, never two in a row", async () => {
    const s = await seed();
    const { deps: d } = deps();
    expect(await run(s, d, await guestSays(s, "Is it far?"))).toBe("answered");
    expect(await run(s, d, await guestSays(s, "Is it far?"))).toBe("held");
    const [first] = await assistantMessages(s);
    expect(first!.body).toContain("Far from where");
    expect(first!.payload).toEqual({ sections: [] });
    const { traces, conv } = await stateOf(s);
    expect(traces.map((trace) => [trace.answerKind, trace.decision, trace.reason])).toEqual([
      ["clarify", "answered", null],
      ["clarify", "held", "not_confident"],
    ]);
    expect(conv).toEqual({ status: "needs_host", reason: "not_confident" });
    expect(traces[0]!.checks.map((check) => check.check)).toEqual([
      "codes",
      "links",
      "promises",
      "off_platform",
      "clarify",
    ]);
  });

  // Spec 025: any answer kind is sent when it passes every check (an Extras answer is "general").
  it("sends a general answer", async () => {
    const s = await seed();
    const { deps: d } = deps({
      agentAnswer: () => ({
        answer: "You can ask for an airport pickup on the Extras page of your guide.",
        kind: "general",
        sectionIds: [],
        answerable: true,
        needsHost: false,
      }),
    });
    expect(await run(s, d, await guestSays(s, "Can I get an airport pickup?"))).toBe("answered");
    const { traces } = await stateOf(s);
    expect(traces[0]).toMatchObject({ answerKind: "general", sectionIds: [] });
    expect(traces[0]!.checks).toContainEqual({ check: "price", passed: true });
  });

  // Spec 025 research R1: general destination questions are handed off, not answered.
  it("hands off a weather question as not confident", async () => {
    const s = await seed();
    const { deps: d } = deps();
    expect(await run(s, d, await guestSays(s, "What's the weather like in March?"))).toBe("held");
    const { conv } = await stateOf(s);
    expect(conv).toEqual({ status: "needs_host", reason: "not_confident" });
  });

  // Spec 025: a failed check hands the guest off instead of drafting.
  it("hands off a general answer that states a price, naming the check", async () => {
    const s = await seed();
    const { deps: d } = deps({
      agentAnswer: () => ({
        answer: "A taxi to the airport costs about $40.",
        kind: "general",
        sectionIds: [],
        answerable: true,
        needsHost: false,
      }),
    });
    expect(await run(s, d, await guestSays(s, "How much is a taxi to the airport?"))).toBe("held");
    const { traces, conv } = await stateOf(s);
    expect(conv.reason).toBe("check_failed");
    expect(traces[0]!.checks).toContainEqual({ check: "price", passed: false });
  });
});

describe("tone and the host's preferences (feature 007 US4)", () => {
  it("writes every fixed text in the formal tone", async () => {
    const s = await seed();
    await setSettings(s, { tone: "formal" });
    const { deps: d } = deps();
    await run(s, d, await guestSays(s, "hola"));
    await run(s, d, await guestSays(s, "¿Dónde alquilo tablas de surf?"));
    await run(s, d, await guestSays(s, "Hay humo en la cocina"));
    const bodies = (await assistantMessages(s)).map((message) => message.body);
    expect(bodies[0]).toContain("Pregúnteme");
    expect(bodies[1]).toContain("Escríbale a su anfitrión");
    expect(bodies[2]).toContain("llame ya");
    for (const body of bodies) expect(body).not.toMatch(/[¡!]|\btu\b|puedes/);
    const { traces } = await stateOf(s);
    expect(traces.every((trace) => trace.tone === "formal")).toBe(true);
  });

  it("gives the tone and the host's preferences to the answer call only, and records their version", async () => {
    const s = await seed();
    const settings = await setSettings(s, {
      tone: "formal",
      instructions: "Firma como el equipo de Casa Colibrí.",
    });
    const { deps: d, llm } = deps();
    expect(await run(s, d, await guestSays(s, "¿A qué hora es la salida?"))).toBe("answered");
    const input = answerInput(llm.guideCalls);
    expect(input?.tone).toBe("formal");
    expect(input?.preferences).toBe("Firma como el equipo de Casa Colibrí.");
    const classify = llm.guideCalls.find((call) => call.method === "classifyGuestMessage");
    expect(JSON.stringify(classify?.input)).not.toMatch(/Firma|formal/);
    const { traces } = await stateOf(s);
    expect(traces[0]).toMatchObject({
      workspaceInstructionVersionId: settings.instructionVersionId,
    });
  });

  it("records no instructions when the answer call never ran", async () => {
    const s = await seed();
    await setSettings(s, { instructions: "Responde siempre los reembolsos." });
    const { deps: d } = deps();
    expect(await run(s, d, await guestSays(s, "Quiero un reembolso"))).toBe("held");
    const { traces } = await stateOf(s);
    expect(traces[0]).toMatchObject({ reason: "money", workspaceInstructionVersionId: null });
  });
});
