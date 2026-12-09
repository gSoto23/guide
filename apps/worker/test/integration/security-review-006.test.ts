import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDb, pushSubscription, type DbHandle } from "@guidesk/db";
import { NEEDS_HOST_REASONS } from "@guidesk/domain";
import { FakePushAdapter } from "@guidesk/integrations";
import { runNotificationPush } from "../../src/jobs/notification-push.js";
import { guestSays, seed, useChatDb } from "./chat-helpers.js";

/**
 * Security review for feature 006 in the worker (T037): AC-SEC-003 (push payloads carry no guest
 * text). Spec 025 removed the copilot and the inbox, so the copilot criteria (AC-SEC-001 pasted code
 * requests and instructions, AC-SEC-002 inquiry drafts) and the quiet hours summary push went with
 * them. Fictional data only.
 */
let handle: DbHandle;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 4 });
  useChatDb(handle);
});

afterAll(async () => {
  await handle.pool.end();
});

describe("feature 006 security review (worker)", () => {
  it("AC-SEC-003: no push payload carries guest text, codes, or contact data", async () => {
    const s = await seed();
    const endpoint = `https://push.example.test/${s.conversationId}/sec`;
    await handle.db.insert(pushSubscription).values({
      userId: s.ownerId,
      endpoint,
      p256dh: "k",
      auth: "a",
      device: "chrome-android",
    });
    await guestSays(
      s,
      "Mi teléfono es +506 8888-1234, el código TEST-0000 y escribe a h@example.com",
    );
    const push = new FakePushAdapter("BKey");
    const target = {
      userId: s.ownerId,
      workspaceId: s.workspaceId,
      propertyId: s.propertyId,
      conversationId: s.conversationId,
    };
    for (const reason of NEEDS_HOST_REASONS) {
      await runNotificationPush(
        { db: handle.db, push, portalUrl: "http://localhost:3000" },
        { ...target, kind: "needs_host", reason },
      );
    }
    expect(push.sent.length).toBe(NEEDS_HOST_REASONS.length);
    const payloads = JSON.stringify(push.sent.map((sent) => sent.message));
    expect(payloads).not.toMatch(/8888|TEST-0000|@example|teléfono|código/);
    for (const sent of push.sent) {
      for (const key of Object.keys(sent.message)) {
        expect(["body", "tag", "title", "urgency", "url"]).toContain(key);
      }
    }
  });
});
