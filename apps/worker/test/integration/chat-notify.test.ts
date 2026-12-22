import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  chatUsageDaily,
  conversation,
  createDb,
  membership,
  pushSubscription,
  stay,
  type DbHandle,
} from "@guidesk/db";
import { FakePushAdapter, type EmailMessage } from "@guidesk/integrations";
import { runNotificationPush } from "../../src/jobs/notification-push.js";
import {
  deps,
  guestSays,
  run,
  seed,
  setSettings,
  stateOf,
  useChatDb,
  type Seeded,
} from "./chat-helpers.js";

/**
 * Escalation contacts (feature 007 US3, T024): who gets "needs the host" emails, with every
 * owner and admin added for emergencies. Spec 025 removed quiet hours, their summary, and a
 * property's own contacts, and re-pointed the alert links away from the inbox (research R3, T014).
 * Fictional data only.
 */
let handle: DbHandle;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
});

afterAll(async () => {
  await handle.pool.end();
});

const to = (emails: EmailMessage[]) => emails.map((email) => email.to).sort();
/** A question the fixture guide doesn't cover: handed off as not confident (spec 025). */
const UNCOVERED = "¿Dónde alquilo tablas de surf?";

describe("escalation contacts (feature 007 FR-010)", () => {
  it("emails only the chosen contacts", async () => {
    const s = await seed();
    await setSettings(s, { contacts: [s.agentMembershipId] });
    const { deps: d, emails } = deps();
    expect(await run(s, d, await guestSays(s, UNCOVERED))).toBe("held");
    expect(to(emails)).toEqual([s.agentEmail]);
  });

  it("adds every owner and admin for emergencies", async () => {
    const s = await seed();
    await setSettings(s, { contacts: [s.agentMembershipId] });
    const { deps: d, emails } = deps();
    expect(await run(s, d, await guestSays(s, "Hay humo en la cocina"))).toBe("held");
    expect(to(emails)).toEqual([s.agentEmail, s.ownerEmail].sort());
  });

  it("falls back to every member who handles conversations when no contact is left", async () => {
    const s = await seed();
    await setSettings(s, { contacts: [s.agentMembershipId] });
    await handle.db.delete(membership).where(eq(membership.id, s.agentMembershipId));
    const { deps: d, emails } = deps();
    expect(await run(s, d, await guestSays(s, UNCOVERED))).toBe("held");
    expect(to(emails)).toEqual([s.ownerEmail]);
  });
});

const bodies = (emails: EmailMessage[], template: string) =>
  emails
    .filter((email) => email.template === template)
    .map((email) => `${email.text}\n${email.html}`);

describe("alert links (spec 025 research R3)", () => {
  it("links a question the guide doesn't cover to the unanswered questions", async () => {
    const s = await seed();
    const { deps: d, emails } = deps();
    expect(await run(s, d, await guestSays(s, UNCOVERED))).toBe("held");
    const sent = bodies(emails, "chat.needs_host");
    expect(sent.length).toBeGreaterThan(0);
    for (const body of sent) {
      expect(body).toMatch(/http:\/\/localhost:3000\/(es|en)\/questions\?propertyId=[0-9a-f-]{36}/);
      expect(body).not.toMatch(/\/inbox|\/conversations/);
    }
  });

  it("links every other reason to the property page", async () => {
    const s = await seed();
    const { deps: d, emails } = deps();
    expect(await run(s, d, await guestSays(s, "Hay humo en la cocina"))).toBe("held");
    const sent = bodies(emails, "chat.needs_host");
    expect(sent.length).toBeGreaterThan(0);
    for (const body of sent) {
      expect(body).toContain(`/properties/${s.propertyId}`);
      expect(body).not.toMatch(/#unanswered|\/inbox|\/conversations/);
    }
  });

  it("links the daily limit notice to the plan page", async () => {
    const s = await seed({ propertyLimit: 1 });
    await handle.db.insert(chatUsageDaily).values({
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      day: sql`(now() AT TIME ZONE 'America/Costa_Rica')::date`,
      replies: 1,
    });
    const { deps: d, emails } = deps();
    expect(await run(s, d, await guestSays(s, "¿A qué hora es la salida?"))).toBe("held");
    const sent = bodies(emails, "chat.limit_reached");
    expect(sent.length).toBe(1);
    expect(sent[0]).toMatch(/http:\/\/localhost:3000\/(es|en)\/settings\/plan/);
    expect(sent[0]).not.toMatch(/\/inbox|\/conversations/);
  });

  it("points the needs_host push to the same pages as the email", async () => {
    const s = await seed();
    await handle.db.insert(pushSubscription).values({
      userId: s.ownerId,
      endpoint: `https://push.example.test/${s.conversationId}/links`,
      p256dh: "k",
      auth: "a",
      device: "chrome-android",
    });
    const push = new FakePushAdapter("BKey");
    const target = {
      userId: s.ownerId,
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      conversationId: s.conversationId,
    };
    for (const reason of ["not_confident", "emergency", "money"] as const) {
      await runNotificationPush(
        { db: handle.db, push, portalUrl: "http://localhost:3000" },
        { ...target, kind: "needs_host", reason },
      );
    }
    const urls = push.sent.map((sent) => sent.message.url);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toMatch(
      /^http:\/\/localhost:3000\/(es|en)\/questions\?propertyId=[0-9a-f-]{36}$/,
    );
    for (const url of urls.slice(1)) {
      expect(url).toMatch(new RegExp(`^http://localhost:3000/(es|en)/properties/${s.propertyId}$`));
    }
  });
});

/** Ties the fixture's conversation to a current stay added by hand, the example one or not. */
async function onStay(s: Seeded, publicExample: boolean): Promise<string> {
  const [row] = await handle.db
    .insert(stay)
    .values({
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      source: "manual",
      checkInDate: "2026-11-21",
      checkoutDate: "2027-12-21",
      channel: "Directo",
      publicExample,
    })
    .returning({ id: stay.id });
  await handle.db
    .update(conversation)
    .set({ stayId: row!.id })
    .where(eq(conversation.id, s.conversationId));
  return row!.id;
}

/**
 * Spec 039 (the auditor's condition 2): the public's questions on the example stay notify no one,
 * by email or push, and stay in «Preguntas»; a normal stay's still notify.
 */
describe("the public example stay (spec 039)", () => {
  it("queues no needs_host email or push, and keeps the question for «Preguntas»", async () => {
    const s = await seed();
    const exampleId = await onStay(s, true);
    try {
      const { deps: d, emails, pushes } = deps();
      expect(await run(s, d, await guestSays(s, UNCOVERED))).toBe("held");
      expect(bodies(emails, "chat.needs_host")).toEqual([]);
      expect(pushes.filter((push) => push.kind === "needs_host")).toEqual([]);
      const { conv, traces } = await stateOf(s);
      expect(conv.status).toBe("needs_host");
      expect(traces.some((trace) => trace.reason === "not_confident")).toBe(true);
    } finally {
      // One example stay per database: leave none for the other tests.
      await handle.db.delete(stay).where(eq(stay.id, exampleId));
    }
  });

  it("still notifies for a normal stay", async () => {
    const s = await seed();
    await onStay(s, false);
    const { deps: d, emails, pushes } = deps();
    expect(await run(s, d, await guestSays(s, UNCOVERED))).toBe("held");
    expect(bodies(emails, "chat.needs_host").length).toBeGreaterThan(0);
    expect(pushes.filter((push) => push.kind === "needs_host").length).toBeGreaterThan(0);
  });
});
