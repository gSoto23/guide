import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import {
  agentTrace,
  assistantInstructionVersion,
  assistantSettings,
  assistantTest,
  cardSave,
  chatMessage,
  chatUsageDaily,
  conversation,
  createDb,
  createGuideForProperty,
  extra,
  extractionRequest,
  guide,
  guideAiRequest,
  guideDocument,
  guideItem,
  guideLink,
  guideOpenDaily,
  guideSession,
  guideSection,
  guideVersion,
  interviewSession,
  interviewTurn,
  invoicePhoto,
  mediaObject,
  importItem,
  importRun,
  membership,
  networkImage,
  planUsageNotice,
  property,
  serviceRequest,
  serviceRequestDaily,
  stay,
  stayLink,
  tvScreen,
  tvScreenDevice,
  upload,
  user,
  workspace,
  workspaceDataKey,
  type DbHandle,
} from "@guidesk/db";
import {
  invoiceMediaPrefix,
  invoiceUploadKey,
  networkMediaPrefix,
  networkUploadKey,
} from "@guidesk/domain";
import type { MediaStoragePort, ObjectStoragePort } from "@guidesk/integrations";
import { RetentionStepsFailed, runRetention } from "../../src/jobs/retention.js";

/**
 * The daily retention job (T121, data model §6). Each rule is checked on both sides of its
 * limit. All data is fictional.
 */
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
const dateDaysAgo = (days: number) => daysAgo(days).toISOString().slice(0, 10);

let handle: DbHandle;
let workspaceId: string;
let ownerId: string;
let propertyId: string;
let deletedObjects: string[];

const storage: ObjectStoragePort = {
  createPresignedPost: async () => {
    throw new Error("not used");
  },
  get: async () => null,
  delete: async (key) => void deletedObjects.push(key),
};

beforeAll(() => {
  handle = createDb(inject("databaseUrl"), { max: 3 });
});

afterAll(async () => {
  await handle.pool.end();
});

beforeEach(async () => {
  deletedObjects = [];
  ownerId = `owner-${randomUUID()}`;
  workspaceId = randomUUID();
  await handle.db.insert(user).values({
    id: ownerId,
    name: "Dueña",
    email: `${ownerId}@example.com`,
    preferredLanguage: "es",
  });
  await handle.db
    .insert(workspace)
    .values({ id: workspaceId, name: "Espacio", createdBy: ownerId });
  await handle.db.insert(membership).values({ workspaceId, userId: ownerId, role: "owner" });
  const [created] = await handle.db
    .insert(property)
    .values({
      workspaceId,
      name: "Casa Colibrí",
      guideLanguages: ["es"],
      setupStatus: "needs_details",
      missingFacts: ["addressLine1"],
      source: "manual",
    })
    .returning({ id: property.id });
  propertyId = created!.id;
});

const run = () => runRetention({ db: handle.db, storage });

describe("retention.daily (data model §6)", () => {
  it("clears extraction input 7 days after the request, and keeps newer input", async () => {
    const [old, recent] = await handle.db
      .insert(extractionRequest)
      .values([
        {
          workspaceId,
          status: "failed",
          inputText: "Casa frente al mar",
          recognizedText: "texto de una captura",
          requestedBy: ownerId,
          createdAt: daysAgo(8),
        },
        {
          workspaceId,
          status: "failed",
          inputText: "Cabina en el bosque",
          requestedBy: ownerId,
          createdAt: daysAgo(6),
        },
      ])
      .returning({ id: extractionRequest.id });
    await run();
    const rows = await handle.db
      .select()
      .from(extractionRequest)
      .where(inArray(extractionRequest.id, [old!.id, recent!.id]));
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(old!.id)).toMatchObject({ inputText: null, recognizedText: null });
    expect(byId.get(old!.id)!.inputDeletedAt).toBeInstanceOf(Date);
    expect(byId.get(recent!.id)).toMatchObject({
      inputText: "Cabina en el bosque",
      inputDeletedAt: null,
    });
  });

  it("removes guest names 12 months after checkout (OQ-35)", async () => {
    const stays = await handle.db
      .insert(stay)
      .values(
        [
          { checkIn: 373, checkout: 370, name: "Ana Prueba" },
          { checkIn: 303, checkout: 300, name: "Bea Prueba" },
        ].map((item) => ({
          workspaceId,
          propertyId,
          source: "manual" as const,
          checkInDate: dateDaysAgo(item.checkIn),
          checkoutDate: dateDaysAgo(item.checkout),
          channel: "Direct",
          guestName: item.name,
        })),
      )
      .returning({ id: stay.id });
    await run();
    const rows = await handle.db
      .select({ id: stay.id, guestName: stay.guestName, checkoutDate: stay.checkoutDate })
      .from(stay)
      .where(
        inArray(
          stay.id,
          stays.map((row) => row.id),
        ),
      )
      .orderBy(stay.checkoutDate);
    expect(rows.map((row) => row.guestName)).toEqual([null, "Bea Prueba"]);
  });

  it("deletes expired uploads with their objects, and leaves current ones", async () => {
    const expiredKey = `uploads/${workspaceId}/${randomUUID()}`;
    const currentKey = `uploads/${workspaceId}/${randomUUID()}`;
    await handle.db.insert(upload).values([
      {
        workspaceId,
        purpose: "screenshot",
        objectKey: expiredKey,
        declaredType: "image/png",
        declaredSize: 1000,
        createdBy: ownerId,
        expiresAt: daysAgo(1),
      },
      {
        workspaceId,
        purpose: "csv",
        objectKey: currentKey,
        declaredType: "text/csv",
        declaredSize: 1000,
        createdBy: ownerId,
      },
    ]);
    await run();
    expect(deletedObjects).toContain(expiredKey);
    expect(deletedObjects).not.toContain(currentKey);
    const rows = await handle.db
      .select({ key: upload.objectKey, status: upload.status })
      .from(upload)
      .where(inArray(upload.objectKey, [expiredKey, currentKey]));
    expect(new Map(rows.map((row) => [row.key, row.status]))).toEqual(
      new Map([
        [expiredKey, "deleted"],
        [currentKey, "pending"],
      ]),
    );
  });

  it("cancels CSV runs left waiting for 7 days, and clears their calendar links", async () => {
    const [key] = await handle.db
      .insert(workspaceDataKey)
      .values({ workspaceId, wrappedKey: randomBytes(60), kmsKeyId: "local" })
      .returning({ id: workspaceDataKey.id });
    const runs = await handle.db
      .insert(importRun)
      .values([
        { workspaceId, kind: "csv", status: "awaiting_confirmation", createdAt: daysAgo(8) },
        { workspaceId, kind: "csv", status: "validating", createdAt: daysAgo(9) },
        { workspaceId, kind: "csv", status: "awaiting_confirmation", createdAt: daysAgo(2) },
      ])
      .returning({ id: importRun.id });
    for (const runRow of runs) {
      await handle.db.insert(importItem).values({
        workspaceId,
        importRunId: runRow.id,
        rowNumber: 2,
        label: "Casa Prueba",
        rowValues: { name: "Casa Prueba" },
        calendarUrlCiphertext: randomBytes(32),
        dataKeyId: key!.id,
      });
    }
    await run();
    const states = await handle.db
      .select({ id: importRun.id, status: importRun.status })
      .from(importRun)
      .where(
        inArray(
          importRun.id,
          runs.map((row) => row.id),
        ),
      );
    const status = new Map(states.map((row) => [row.id, row.status]));
    expect(runs.map((row) => status.get(row.id))).toEqual([
      "cancelled",
      "cancelled",
      "awaiting_confirmation",
    ]);
    const items = await handle.db
      .select({ runId: importItem.importRunId, link: importItem.calendarUrlCiphertext })
      .from(importItem)
      .where(
        inArray(
          importItem.importRunId,
          runs.map((row) => row.id),
        ),
      );
    const links = new Map(items.map((item) => [item.runId, item.link !== null]));
    expect(runs.map((row) => links.get(row.id))).toEqual([false, false, true]);
  });

  it("fails CSV runs stuck running for a day and clears their codes, with or without a calendar link (audit S3)", async () => {
    const [key] = await handle.db
      .insert(workspaceDataKey)
      .values({ workspaceId, wrappedKey: randomBytes(60), kmsKeyId: "local" })
      .returning({ id: workspaceDataKey.id });
    const runs = await handle.db
      .insert(importRun)
      .values([
        { workspaceId, kind: "csv", status: "running", startedAt: daysAgo(2) },
        { workspaceId, kind: "csv", status: "running", startedAt: new Date() },
      ])
      .returning({ id: importRun.id });
    for (const runRow of runs) {
      await handle.db.insert(importItem).values({
        workspaceId,
        importRunId: runRow.id,
        rowNumber: 2,
        label: "Casa Prueba",
        rowValues: { name: "Casa Prueba" },
        selected: true,
        gateCodeCiphertext: randomBytes(32),
        lockboxCodeCiphertext: randomBytes(32),
        dataKeyId: key!.id,
      });
    }
    const counts = await run();
    expect(counts.stuckRuns).toBe(1);
    const states = await handle.db
      .select({ id: importRun.id, status: importRun.status, finishedAt: importRun.finishedAt })
      .from(importRun)
      .where(
        inArray(
          importRun.id,
          runs.map((row) => row.id),
        ),
      );
    const status = new Map(states.map((row) => [row.id, row]));
    expect(status.get(runs[0]!.id)).toMatchObject({ status: "failed" });
    expect(status.get(runs[0]!.id)!.finishedAt).toBeInstanceOf(Date);
    expect(status.get(runs[1]!.id)).toMatchObject({ status: "running", finishedAt: null });
    const items = await handle.db
      .select()
      .from(importItem)
      .where(
        inArray(
          importItem.importRunId,
          runs.map((row) => row.id),
        ),
      );
    const byRun = new Map(items.map((item) => [item.importRunId, item]));
    expect(byRun.get(runs[0]!.id)).toMatchObject({
      outcome: "failed",
      reasonCode: "internal",
      gateCodeCiphertext: null,
      lockboxCodeCiphertext: null,
      dataKeyId: null,
    });
    // A run still within its first day keeps its codes for the job's retries.
    expect(byRun.get(runs[1]!.id)!.gateCodeCiphertext).toBeInstanceOf(Buffer);
    expect(byRun.get(runs[1]!.id)!.outcome).toBe("pending");
  });

  it("clears row values 7 days after a run finishes", async () => {
    const runs = await handle.db
      .insert(importRun)
      .values([
        { workspaceId, kind: "csv", status: "completed", finishedAt: daysAgo(8) },
        { workspaceId, kind: "csv", status: "completed", finishedAt: daysAgo(3) },
      ])
      .returning({ id: importRun.id });
    for (const runRow of runs) {
      await handle.db.insert(importItem).values({
        workspaceId,
        importRunId: runRow.id,
        rowNumber: 2,
        label: "Casa Prueba",
        rowValues: { name: "Casa Prueba", city: "Sámara" },
      });
    }
    await run();
    const items = await handle.db
      .select({ runId: importItem.importRunId, values: importItem.rowValues })
      .from(importItem)
      .where(
        inArray(
          importItem.importRunId,
          runs.map((row) => row.id),
        ),
      );
    const values = new Map(items.map((item) => [item.runId, item.values]));
    expect(values.get(runs[0]!.id)).toBeNull();
    expect(values.get(runs[1]!.id)).toEqual({ name: "Casa Prueba", city: "Sámara" });
  });

  it("is safe to run again", async () => {
    await run();
    const second = await run();
    const [ws] = await handle.db.select().from(workspace).where(eq(workspace.id, workspaceId));
    expect(ws).toBeDefined();
    expect(second.cancelledRuns).toBe(0);
  });
});

describe("retention.daily for staff photos (spec 027 follow-up)", () => {
  it("rejects photos left processing for an hour and deletes their objects, and keeps newer ones", async () => {
    const deletedPrefixes: string[] = [];
    const media = {
      put: async () => undefined,
      get: async () => null,
      deletePrefix: async (prefix: string) => void deletedPrefixes.push(prefix),
      signedUrl: async () => "",
    };
    const stuck = randomUUID();
    const recent = randomUUID();
    const ready = randomUUID();
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    await handle.db.insert(networkImage).values(
      [
        { id: stuck, status: "processing" as const, createdAt: hoursAgo(2) },
        { id: recent, status: "processing" as const, createdAt: hoursAgo(0.25) },
        { id: ready, status: "ready" as const, createdAt: hoursAgo(5) },
      ].map((image) => ({
        ...image,
        uploadKey: networkUploadKey(image.id),
        objectPrefix: networkMediaPrefix(image.id),
        declaredType: "image/jpeg" as const,
        declaredSize: 1000,
      })),
    );

    const counts = await runRetention({ db: handle.db, storage, media });

    expect(counts.stuckImages).toBe(1);
    const rows = await handle.db
      .select({
        id: networkImage.id,
        status: networkImage.status,
        reason: networkImage.rejectReason,
      })
      .from(networkImage)
      .where(inArray(networkImage.id, [stuck, recent, ready]));
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(stuck)).toMatchObject({ status: "rejected", reason: "scan_timeout" });
    expect(byId.get(recent)).toMatchObject({ status: "processing", reason: null });
    expect(byId.get(ready)).toMatchObject({ status: "ready" });
    // Other rules may delete leftovers of earlier tests in the same run.
    expect(deletedObjects).toContain(networkUploadKey(stuck));
    expect(deletedObjects).not.toContain(networkUploadKey(recent));
    expect(deletedPrefixes).toContain(networkMediaPrefix(stuck));
    expect(deletedPrefixes).not.toContain(networkMediaPrefix(recent));
    expect(deletedPrefixes).not.toContain(networkMediaPrefix(ready));
  });
});

describe("retention.daily when one step fails (spec 040, audit)", () => {
  it("runs every other step, then fails naming the step that failed", async () => {
    // The media bucket refuses every delete, as S3 does without list permission.
    const media = {
      put: async () => undefined,
      get: async () => null,
      deletePrefix: async () => {
        throw new Error("AccessDenied");
      },
      signedUrl: async () => "",
    };
    const stuck = randomUUID();
    await handle.db.insert(networkImage).values({
      id: stuck,
      status: "processing" as const,
      createdAt: new Date(Date.now() - 2 * 3_600_000),
      uploadKey: networkUploadKey(stuck),
      objectPrefix: networkMediaPrefix(stuck),
      declaredType: "image/jpeg" as const,
      declaredSize: 1000,
    });
    // A later rule's rows: chat usage older than 13 months.
    await handle.db.insert(chatUsageDaily).values([
      { workspaceId, propertyId, day: dateDaysAgo(420), replies: 3 },
      { workspaceId, propertyId, day: dateDaysAgo(30), replies: 5 },
    ]);

    const failure = await runRetention({ db: handle.db, storage, media }).then(
      () => null,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(RetentionStepsFailed);
    const failed = failure as RetentionStepsFailed;
    expect(failed.steps).toContain("stuckImages");
    expect(failed.message).not.toContain("AccessDenied");
    expect(failed.counts.stuckImages).toBe(0);
    expect(failed.counts.chatUsage).toBeGreaterThanOrEqual(1);
    const left = await handle.db
      .select({ replies: chatUsageDaily.replies })
      .from(chatUsageDaily)
      .where(eq(chatUsageDaily.propertyId, propertyId));
    expect(left).toEqual([{ replies: 5 }]);
  });
});

describe("retention.daily for the guide builder (feature 003 T120)", () => {
  let guideId: string;
  let deletedPrefixes: string[];
  const media = {
    put: async () => undefined,
    get: async () => null,
    deletePrefix: async (prefix: string) => void deletedPrefixes.push(prefix),
    signedUrl: async () => "",
  };
  const runAll = () => runRetention({ db: handle.db, storage, media });

  beforeEach(async () => {
    deletedPrefixes = [];
    guideId = (
      await createGuideForProperty(handle.db, { workspaceId, propertyId, guideLanguages: ["es"] })
    ).guideId;
  });

  it("clears interview answers and transcripts after 7 days, and keeps newer ones", async () => {
    const [session] = await handle.db
      .insert(interviewSession)
      .values({ workspaceId, guideId, startedBy: ownerId })
      .returning({ id: interviewSession.id });
    const [old, fresh] = await handle.db
      .insert(interviewTurn)
      .values([
        {
          workspaceId,
          sessionId: session!.id,
          topicId: "checkout.steps",
          answerKind: "voice",
          answerText: null,
          transcript: "Dejen las llaves en la mesa.",
          createdAt: daysAgo(8),
        },
        {
          workspaceId,
          sessionId: session!.id,
          topicId: "checkout.time",
          answerKind: "text",
          answerText: "A las once.",
          createdAt: daysAgo(2),
        },
      ])
      .returning({ id: interviewTurn.id });
    expect((await runAll()).interviewContent).toBe(1);
    const rows = await handle.db
      .select()
      .from(interviewTurn)
      .where(inArray(interviewTurn.id, [old!.id, fresh!.id]));
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(old!.id)).toMatchObject({ transcript: null, answerText: null });
    expect(byId.get(old!.id)?.contentDeletedAt).not.toBeNull();
    expect(byId.get(fresh!.id)?.answerText).toBe("A las once.");
  });

  it("clears text read from documents after 7 days", async () => {
    const [old, fresh] = await handle.db
      .insert(guideDocument)
      .values([
        {
          workspaceId,
          guideId,
          fileName: "viejo.pdf",
          kind: "pdf",
          status: "done",
          text: "Texto viejo.",
          readAt: daysAgo(9),
        },
        {
          workspaceId,
          guideId,
          fileName: "nuevo.pdf",
          kind: "pdf",
          status: "done",
          text: "Texto nuevo.",
          readAt: daysAgo(1),
        },
      ])
      .returning({ id: guideDocument.id });
    expect((await runAll()).documentText).toBe(1);
    const rows = await handle.db
      .select({ id: guideDocument.id, text: guideDocument.text })
      .from(guideDocument)
      .where(inArray(guideDocument.id, [old!.id, fresh!.id]));
    expect(rows.find((row) => row.id === old!.id)?.text).toBeNull();
    expect(rows.find((row) => row.id === fresh!.id)?.text).toBe("Texto nuevo.");
  });

  it("keeps the latest 20 versions and the one guests read", async () => {
    const snapshot = { schema: 1, languages: ["es"], sections: [] };
    const versions = await handle.db
      .insert(guideVersion)
      .values(
        Array.from({ length: 23 }, (_, index) => ({
          workspaceId,
          guideId,
          number: index + 1,
          cause: "publish" as const,
          snapshot,
          snapshotSchema: 1,
          languages: ["es" as const],
        })),
      )
      .returning({ id: guideVersion.id, number: guideVersion.number });
    // Guests read version 2, which is older than the latest 20.
    await handle.db
      .update(guide)
      .set({ status: "published", publishedVersionId: versions.find((v) => v.number === 2)!.id })
      .where(eq(guide.id, guideId));
    expect((await runAll()).versions).toBe(2);
    const left = await handle.db
      .select({ number: guideVersion.number })
      .from(guideVersion)
      .where(eq(guideVersion.guideId, guideId));
    expect(left.map((row) => row.number).sort((a, b) => a - b)).toEqual([
      2,
      ...Array.from({ length: 20 }, (_, index) => index + 4),
    ]);
  });

  it("deletes media 24 hours after nothing uses it, and keeps media in use", async () => {
    const used = randomUUID();
    const unused = randomUUID();
    const inVersion = randomUUID();
    await handle.db.insert(mediaObject).values(
      [used, unused, inVersion].map((id) => ({
        id,
        workspaceId,
        kind: "image" as const,
        status: "ready" as const,
        objectPrefix: `media/${workspaceId}/${id}/`,
        createdAt: daysAgo(3),
      })),
    );
    const [section] = await handle.db
      .select({ id: guideSection.id })
      .from(guideSection)
      .where(eq(guideSection.guideId, guideId))
      .limit(1);
    await handle.db.insert(guideItem).values({
      workspaceId,
      sectionId: section!.id,
      kind: "image",
      position: 50,
      source: "host",
      reviewedAt: new Date(),
      sourceLanguage: "es",
      mediaId: used,
    });
    await handle.db.insert(guideVersion).values({
      workspaceId,
      guideId,
      number: 1,
      cause: "publish",
      snapshot: {
        schema: 1,
        languages: ["es"],
        sections: [
          {
            id: section!.id,
            kind: "arrival",
            items: [
              {
                id: randomUUID(),
                kind: "image",
                mediaId: inVersion,
                texts: {},
                sourceLanguage: "es",
              },
            ],
          },
        ],
      },
      snapshotSchema: 1,
      languages: ["es"],
    });
    const first = await runAll();
    expect(first.unusedMedia).toBe(1);
    expect(first.deletedMedia).toBe(0);
    // A day later, the unused media goes with its objects.
    await handle.db
      .update(mediaObject)
      .set({ unreferencedSince: daysAgo(2) })
      .where(eq(mediaObject.id, unused));
    const second = await runAll();
    expect(second.deletedMedia).toBe(1);
    expect(deletedPrefixes).toEqual([`media/${workspaceId}/${unused}/`]);
    const left = await handle.db
      .select({ id: mediaObject.id })
      .from(mediaObject)
      .where(eq(mediaObject.workspaceId, workspaceId));
    expect(left.map((row) => row.id).sort()).toEqual([used, inVersion].sort());
  });

  it("keeps property covers and extras photos while used, and releases them after (feature 016)", async () => {
    const cover = randomUUID();
    const photo = randomUUID();
    await handle.db.insert(mediaObject).values(
      [cover, photo].map((id) => ({
        id,
        workspaceId,
        kind: "image" as const,
        status: "ready" as const,
        objectPrefix: `media/${workspaceId}/${id}/`,
        createdAt: daysAgo(3),
      })),
    );
    await handle.db
      .update(property)
      .set({ coverMediaId: cover })
      .where(eq(property.id, propertyId));
    const [created] = await handle.db
      .insert(extra)
      .values({
        workspaceId,
        propertyId,
        sourceLanguage: "es",
        name: { es: "Tabla de surf" },
        description: {},
        price: 15,
        currency: "USD",
        leadTimeHours: 0,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        mediaId: photo,
      })
      .returning({ id: extra.id });
    const first = await runAll();
    const marked = await handle.db
      .select({ id: mediaObject.id, since: mediaObject.unreferencedSince })
      .from(mediaObject)
      .where(inArray(mediaObject.id, [cover, photo]));
    expect(marked.every((row) => row.since === null)).toBe(true);
    expect(first.deletedMedia).toBe(0);

    // Released references start their day, then go with their objects.
    await handle.db.update(property).set({ coverMediaId: null }).where(eq(property.id, propertyId));
    await handle.db.update(extra).set({ mediaId: null }).where(eq(extra.id, created!.id));
    await runAll();
    await handle.db
      .update(mediaObject)
      .set({ unreferencedSince: daysAgo(2) })
      .where(inArray(mediaObject.id, [cover, photo]));
    const last = await runAll();
    expect(last.deletedMedia).toBe(2);
    await handle.db.delete(extra).where(eq(extra.id, created!.id));
  });

  it("keeps a block's photo while a draft or a published version uses it (spec 032b)", async () => {
    const inDraft = randomUUID();
    const inVersion = randomUUID();
    await handle.db.insert(mediaObject).values(
      [inDraft, inVersion].map((id) => ({
        id,
        workspaceId,
        kind: "image" as const,
        status: "ready" as const,
        objectPrefix: `media/${workspaceId}/${id}/`,
        createdAt: daysAgo(3),
        unreferencedSince: daysAgo(2),
      })),
    );
    const [section] = await handle.db
      .select({ id: guideSection.id })
      .from(guideSection)
      .where(eq(guideSection.guideId, guideId))
      .limit(1);
    await handle.db
      .update(guideSection)
      .set({ coverMediaId: inDraft })
      .where(eq(guideSection.id, section!.id));
    await handle.db.insert(guideVersion).values({
      workspaceId,
      guideId,
      number: 900,
      cause: "publish",
      snapshot: {
        schema: 1,
        languages: ["es"],
        sections: [{ id: section!.id, kind: "arrival", coverMediaId: inVersion, items: [] }],
      },
      snapshotSchema: 1,
      languages: ["es"],
    });
    const result = await runAll();
    expect(result.deletedMedia).toBe(0);
    const rows = await handle.db
      .select({ since: mediaObject.unreferencedSince })
      .from(mediaObject)
      .where(inArray(mediaObject.id, [inDraft, inVersion]));
    expect(rows.every((row) => row.since === null)).toBe(true);
    await handle.db
      .update(guideSection)
      .set({ coverMediaId: null })
      .where(eq(guideSection.id, section!.id));
    await handle.db.delete(guideVersion).where(eq(guideVersion.number, 900));
  });

  it("deletes AI usage rows after 12 months", async () => {
    await handle.db.insert(guideAiRequest).values([
      {
        workspaceId,
        guideId,
        kind: "translation",
        model: "fake",
        outcome: "ok",
        createdAt: daysAgo(400),
      },
      {
        workspaceId,
        guideId,
        kind: "translation",
        model: "fake",
        outcome: "ok",
        createdAt: daysAgo(30),
      },
    ]);
    expect((await runAll()).aiRequests).toBe(1);
    const left = await handle.db
      .select({ id: guideAiRequest.id })
      .from(guideAiRequest)
      .where(eq(guideAiRequest.workspaceId, workspaceId));
    expect(left).toHaveLength(1);
  });
});

describe("retention.daily for the guest guide (feature 004 T066)", () => {
  let dataKeyId: string;

  beforeEach(async () => {
    const [dataKey] = await handle.db
      .insert(workspaceDataKey)
      .values({ workspaceId, wrappedKey: randomBytes(48), kmsKeyId: "local" })
      .returning({ id: workspaceDataKey.id });
    dataKeyId = dataKey!.id;
  });

  async function stayWithLink(
    checkoutDaysAgo: number,
    link: { status?: "active" | "revoked" | "replaced"; endedDaysAgo?: number } = {},
  ) {
    const [row] = await handle.db
      .insert(stay)
      .values({
        workspaceId,
        propertyId,
        source: "manual",
        checkInDate: dateDaysAgo(checkoutDaysAgo + 3),
        checkoutDate: dateDaysAgo(checkoutDaysAgo),
        channel: "Directo",
      })
      .returning({ id: stay.id });
    const id = randomUUID();
    const status = link.status ?? "active";
    await handle.db.insert(stayLink).values({
      id,
      workspaceId,
      propertyId,
      stayId: row!.id,
      tokenHash: randomBytes(32).toString("hex"),
      tokenCiphertext: randomBytes(40),
      dataKeyId,
      status,
      endedAt: status === "active" ? null : daysAgo(link.endedDaysAgo ?? 0),
    });
    await handle.db.insert(guideSession).values({
      workspaceId,
      propertyId,
      stayLinkId: id,
      cookieHash: randomBytes(32).toString("hex"),
    });
    return id;
  }

  it("deletes stay links and their sessions 30 days after the window or after ending", async () => {
    const old = await stayWithLink(40);
    const recent = await stayWithLink(10);
    const revokedLongAgo = await stayWithLink(-5, { status: "revoked", endedDaysAgo: 31 });
    const revokedRecently = await stayWithLink(-5, { status: "revoked", endedDaysAgo: 3 });
    const counts = await run();
    expect(counts.stayLinks).toBeGreaterThanOrEqual(2);
    const left = await handle.db
      .select({ id: stayLink.id })
      .from(stayLink)
      .where(eq(stayLink.workspaceId, workspaceId));
    expect(left.map((row) => row.id).sort()).toEqual([recent, revokedRecently].sort());
    const sessions = await handle.db
      .select({ id: guideSession.id })
      .from(guideSession)
      .where(inArray(guideSession.stayLinkId, [old, revokedLongAgo]));
    expect(sessions).toHaveLength(0);
  });

  it("keeps a stay link through the 30 days its Benefits work (ADR-0017, founder 2026-12-27)", async () => {
    // Benefits end at 00:00 on checkout + 31 in the house's zone; no zone is past that while the
    // UTC date is checkout + 31, so the link and its sessions stay that day and go the next.
    const lastDay = await stayWithLink(30);
    const dayAfter = await stayWithLink(31);
    const gone = await stayWithLink(32);
    await run();
    const left = await handle.db
      .select({ id: stayLink.id })
      .from(stayLink)
      .where(inArray(stayLink.id, [lastDay, dayAfter, gone]));
    expect(left.map((row) => row.id).sort()).toEqual([lastDay, dayAfter].sort());
  });

  it("deletes replaced property links after 30 days and keeps the active one", async () => {
    const id = () =>
      Array.from(randomBytes(26), (byte) => "abcdefghijklmnopqrstuvwxyz234567"[byte % 32]).join("");
    await handle.db.insert(guideLink).values([
      { workspaceId, propertyId, publicId: id() },
      { workspaceId, propertyId, publicId: id(), status: "replaced", replacedAt: daysAgo(40) },
      { workspaceId, propertyId, publicId: id(), status: "replaced", replacedAt: daysAgo(5) },
    ]);
    await run();
    const left = await handle.db
      .select({ status: guideLink.status })
      .from(guideLink)
      .where(eq(guideLink.propertyId, propertyId));
    expect(left.map((row) => row.status).sort()).toEqual(["active", "replaced"]);
  });

  it("deletes replaced TV links and their screens after 30 days, and keeps the rest (spec 040)", async () => {
    const link = async (replacedDaysAgo: number | null) => {
      const screenId = randomUUID();
      await handle.db.insert(tvScreen).values({
        id: screenId,
        workspaceId,
        propertyId,
        tokenHash: randomBytes(32).toString("hex"),
        tokenCiphertext: randomBytes(40),
        dataKeyId,
        ...(replacedDaysAgo === null
          ? {}
          : { status: "replaced" as const, replacedAt: daysAgo(replacedDaysAgo) }),
      });
      await handle.db.insert(tvScreenDevice).values({
        workspaceId,
        propertyId,
        tvScreenId: screenId,
        kind: "page",
        cookieHash: randomBytes(32).toString("hex"),
        ...(replacedDaysAgo === null ? {} : { removedAt: daysAgo(replacedDaysAgo) }),
      });
      return screenId;
    };
    const old = await link(40);
    const recent = await link(5);
    const active = await link(null);
    const counts = await run();
    expect(counts.tvLinks).toBeGreaterThanOrEqual(1);
    const left = await handle.db
      .select({ id: tvScreen.id })
      .from(tvScreen)
      .where(eq(tvScreen.workspaceId, workspaceId));
    expect(left.map((row) => row.id).sort()).toEqual([recent, active].sort());
    const screens = await handle.db
      .select({ id: tvScreenDevice.id })
      .from(tvScreenDevice)
      .where(eq(tvScreenDevice.tvScreenId, old));
    expect(screens).toHaveLength(0);
  });
});

/**
 * Spec 039 (design D5, the auditor's conditions 1 and 5): the public example stay keeps what the
 * public leaves for 24 hours; a normal stay's sessions, chat and opens of the same age stay.
 */
describe("retention.daily for the public example stay (spec 039)", () => {
  const HOUR = 3_600_000;
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR);

  /** A house with a current stay, its link, and two devices and chats: 25 and 2 hours old. */
  async function house(dataKeyId: string, publicExample: boolean) {
    const [home] = await handle.db
      .insert(property)
      .values({
        workspaceId,
        name: publicExample ? "Casa Muestra" : "Casa Vecina",
        guideLanguages: ["es"],
        setupStatus: "needs_details",
        missingFacts: ["addressLine1"],
        source: "manual",
      })
      .returning({ id: property.id });
    const homeId = home!.id;
    const [current] = await handle.db
      .insert(stay)
      .values({
        workspaceId,
        propertyId: homeId,
        source: "manual",
        checkInDate: dateDaysAgo(30),
        checkoutDate: dateDaysAgo(-365),
        channel: "Directo",
        publicExample,
      })
      .returning({ id: stay.id });
    const linkId = randomUUID();
    await handle.db.insert(stayLink).values({
      id: linkId,
      workspaceId,
      propertyId: homeId,
      stayId: current!.id,
      tokenHash: randomBytes(32).toString("hex"),
      tokenCiphertext: randomBytes(40),
      dataKeyId,
    });
    const sessions = await handle.db
      .insert(guideSession)
      .values(
        [25, 2].map((hours) => ({
          workspaceId,
          propertyId: homeId,
          stayLinkId: linkId,
          cookieHash: randomBytes(32).toString("hex"),
          createdAt: hoursAgo(hours),
          lastSeenAt: hoursAgo(1),
        })),
      )
      .returning({ id: guideSession.id });
    const chats = await handle.db
      .insert(conversation)
      .values(
        [25, 2].map((hours) => ({
          workspaceId,
          propertyId: homeId,
          stayId: current!.id,
          cookieHash: randomBytes(32).toString("hex"),
          language: "es" as const,
          createdAt: hoursAgo(hours),
          lastMessageAt: hoursAgo(1),
        })),
      )
      .returning({ id: conversation.id });
    for (const chat of chats) {
      await handle.db.insert(chatMessage).values({
        workspaceId,
        conversationId: chat.id,
        seq: 1,
        author: "guest",
        body: "¿Hay toallas de playa?",
      });
      await handle.db
        .insert(agentTrace)
        .values({ workspaceId, conversationId: chat.id, decision: "greeting" });
    }
    await handle.db.insert(guideOpenDaily).values([
      { workspaceId, propertyId: homeId, day: dateDaysAgo(2), linkKind: "stay", opens: 4 },
      { workspaceId, propertyId: homeId, day: dateDaysAgo(0), linkKind: "stay", opens: 2 },
    ]);
    return {
      stayId: current!.id,
      propertyId: homeId,
      sessions: sessions.map((row) => row.id),
      chats: chats.map((row) => row.id),
    };
  }

  it("deletes its device sessions, chats and opens after 24 hours, and leaves a normal stay's", async () => {
    const [dataKey] = await handle.db
      .insert(workspaceDataKey)
      .values({ workspaceId, wrappedKey: randomBytes(48), kmsKeyId: "local" })
      .returning({ id: workspaceDataKey.id });
    const example = await house(dataKey!.id, true);
    try {
      const normal = await house(dataKey!.id, false);
      const counts = await run();
      expect(counts.exampleSessions).toBe(1);
      expect(counts.exampleConversations).toBe(1);
      expect(counts.exampleOpens).toBe(1);

      const sessionsLeft = await handle.db
        .select({ id: guideSession.id })
        .from(guideSession)
        .where(inArray(guideSession.id, [...example.sessions, ...normal.sessions]));
      expect(sessionsLeft.map((row) => row.id).sort()).toEqual(
        [example.sessions[1]!, ...normal.sessions].sort(),
      );
      const chatsLeft = await handle.db
        .select({ id: conversation.id })
        .from(conversation)
        .where(inArray(conversation.id, [...example.chats, ...normal.chats]));
      expect(chatsLeft.map((row) => row.id).sort()).toEqual(
        [example.chats[1]!, ...normal.chats].sort(),
      );
      const messages = await handle.db
        .select({ conversationId: chatMessage.conversationId })
        .from(chatMessage)
        .where(eq(chatMessage.conversationId, example.chats[0]!));
      expect(messages).toEqual([]);
      const traces = await handle.db
        .select({ id: agentTrace.id })
        .from(agentTrace)
        .where(eq(agentTrace.conversationId, example.chats[0]!));
      expect(traces).toEqual([]);
      const opens = async (id: string) =>
        (
          await handle.db
            .select({ day: guideOpenDaily.day })
            .from(guideOpenDaily)
            .where(eq(guideOpenDaily.propertyId, id))
        )
          .map((row) => row.day)
          .sort();
      expect(await opens(example.propertyId)).toEqual([dateDaysAgo(0)]);
      expect(await opens(normal.propertyId)).toEqual([dateDaysAgo(2), dateDaysAgo(0)].sort());
    } finally {
      // One example stay per database: leave none for the other tests.
      await handle.db.delete(stay).where(eq(stay.id, example.stayId));
    }
  });
});

describe("retention.daily for the in-guide chat (feature 005 T045)", () => {
  async function chat(options: { checkoutDaysAgo?: number; lastMessageDaysAgo: number }) {
    let stayId: string | null = null;
    if (options.checkoutDaysAgo !== undefined) {
      const [row] = await handle.db
        .insert(stay)
        .values({
          workspaceId,
          propertyId,
          source: "manual",
          checkInDate: dateDaysAgo(options.checkoutDaysAgo + 3),
          checkoutDate: dateDaysAgo(options.checkoutDaysAgo),
          channel: "Directo",
        })
        .returning({ id: stay.id });
      stayId = row!.id;
    }
    const [conv] = await handle.db
      .insert(conversation)
      .values({
        workspaceId,
        propertyId,
        stayId,
        cookieHash: randomBytes(32).toString("hex"),
        language: "es",
        lastMessageAt: daysAgo(options.lastMessageDaysAgo),
      })
      .returning({ id: conversation.id });
    await handle.db.insert(chatMessage).values({
      workspaceId,
      conversationId: conv!.id,
      seq: 1,
      author: "guest",
      body: "Hola",
    });
    await handle.db.insert(agentTrace).values({
      workspaceId,
      conversationId: conv!.id,
      decision: "greeting",
    });
    return conv!.id;
  }

  it("deletes conversations 12 months after checkout, or after the last message without a stay", async () => {
    const pastStay = await chat({ checkoutDaysAgo: 400, lastMessageDaysAgo: 10 });
    const recentStay = await chat({ checkoutDaysAgo: 300, lastMessageDaysAgo: 300 });
    const oldNoStay = await chat({ lastMessageDaysAgo: 380 });
    const recentNoStay = await chat({ lastMessageDaysAgo: 20 });
    await run();
    const left = await handle.db
      .select({ id: conversation.id })
      .from(conversation)
      .where(eq(conversation.workspaceId, workspaceId));
    expect(left.map((row) => row.id).sort()).toEqual([recentStay, recentNoStay].sort());
    const orphans = await handle.db
      .select({ id: chatMessage.id })
      .from(chatMessage)
      .where(inArray(chatMessage.conversationId, [pastStay, oldNoStay]));
    expect(orphans).toEqual([]);
    const traces = await handle.db
      .select({ id: agentTrace.id })
      .from(agentTrace)
      .where(inArray(agentTrace.conversationId, [pastStay, oldNoStay]));
    expect(traces).toEqual([]);
  });

  it("deletes daily chat usage after 13 months", async () => {
    await handle.db.insert(chatUsageDaily).values([
      { workspaceId, propertyId, day: dateDaysAgo(420), replies: 3 },
      { workspaceId, propertyId, day: dateDaysAgo(30), replies: 5 },
    ]);
    await run();
    const left = await handle.db
      .select({ replies: chatUsageDaily.replies })
      .from(chatUsageDaily)
      .where(eq(chatUsageDaily.propertyId, propertyId));
    expect(left).toEqual([{ replies: 5 }]);
  });

  it("deletes AI usage notices after 13 months, like the counts (feature 011)", async () => {
    await handle.db.insert(planUsageNotice).values([
      { workspaceId, month: "2024-01-01", threshold: 80 },
      { workspaceId, month: dateDaysAgo(20).slice(0, 8) + "01", threshold: 100 },
    ]);
    const counts = await run();
    expect(counts.planUsageNotices).toBeGreaterThanOrEqual(1);
    const left = await handle.db
      .select({ threshold: planUsageNotice.threshold })
      .from(planUsageNotice)
      .where(eq(planUsageNotice.workspaceId, workspaceId));
    expect(left).toEqual([{ threshold: 100 }]);
  });
});

describe("retention.daily for agent settings (feature 007 T046)", () => {
  it("deletes tests and their traces after 30 days", async () => {
    const [old, recent] = await handle.db
      .insert(assistantTest)
      .values([
        {
          workspaceId,
          propertyId,
          createdBy: ownerId,
          question: "¿Salida?",
          createdAt: daysAgo(31),
        },
        { workspaceId, propertyId, createdBy: ownerId, question: "¿Wifi?", createdAt: daysAgo(2) },
      ])
      .returning({ id: assistantTest.id });
    await handle.db.insert(agentTrace).values({
      workspaceId,
      assistantTestId: old!.id,
      decision: "answered",
    });
    await run();
    const left = await handle.db
      .select({ id: assistantTest.id })
      .from(assistantTest)
      .where(inArray(assistantTest.id, [old!.id, recent!.id]));
    expect(left.map((row) => row.id)).toEqual([recent!.id]);
    const traces = await handle.db
      .select({ id: agentTrace.id })
      .from(agentTrace)
      .where(eq(agentTrace.assistantTestId, old!.id));
    expect(traces).toEqual([]);
  });

  it("keeps current and traced instruction versions, and deletes the rest", async () => {
    const versions = await handle.db
      .insert(assistantInstructionVersion)
      .values([
        { workspaceId, text: "Actual" },
        { workspaceId, text: "Citada por una traza" },
        { workspaceId, text: "Vieja y sin uso" },
      ])
      .returning({ id: assistantInstructionVersion.id });
    const [current, traced, unused] = versions.map((row) => row.id);
    await handle.db
      .insert(assistantSettings)
      .values({ workspaceId, instructionVersionId: current! })
      .onConflictDoUpdate({
        target: assistantSettings.workspaceId,
        set: { instructionVersionId: current! },
      });
    const [test] = await handle.db
      .insert(assistantTest)
      .values({ workspaceId, propertyId, createdBy: ownerId, question: "Hola" })
      .returning({ id: assistantTest.id });
    await handle.db.insert(agentTrace).values({
      workspaceId,
      assistantTestId: test!.id,
      decision: "greeting",
      workspaceInstructionVersionId: traced!,
    });
    await run();
    const left = await handle.db
      .select({ id: assistantInstructionVersion.id })
      .from(assistantInstructionVersion)
      .where(inArray(assistantInstructionVersion.id, [current!, traced!, unused!]));
    expect(left.map((row) => row.id).sort()).toEqual([current!, traced!].sort());
  });
});

describe("retention.daily for add-on requests (feature 008 T026)", () => {
  it("deletes requests 12 months after their stay's checkout, and keeps newer ones and the counts", async () => {
    const [ex] = await handle.db
      .insert(extra)
      .values({
        workspaceId,
        propertyId,
        sourceLanguage: "es",
        name: { es: "Recogida en el aeropuerto" },
        price: 85,
        currency: "USD",
      })
      .returning({ id: extra.id });
    const stays = await handle.db
      .insert(stay)
      .values(
        [370, 300].map((checkout) => ({
          workspaceId,
          propertyId,
          source: "manual" as const,
          checkInDate: dateDaysAgo(checkout + 3),
          checkoutDate: dateDaysAgo(checkout),
          channel: "Direct",
        })),
      )
      .returning({ id: stay.id });
    const requests = await handle.db
      .insert(serviceRequest)
      .values(
        stays.map((row) => ({
          workspaceId,
          propertyId,
          stayId: row.id,
          extraId: ex!.id,
          extraName: { es: "Recogida en el aeropuerto" },
          sourceLanguage: "es",
          price: 85,
          currency: "USD",
          note: "Llegamos tarde",
          status: "confirmed" as const,
          expiresAt: daysAgo(380),
        })),
      )
      .returning({ id: serviceRequest.id });
    const day = dateDaysAgo(370);
    await handle.db
      .insert(serviceRequestDaily)
      .values({ workspaceId, propertyId, day, status: "confirmed", count: 1 })
      .onConflictDoNothing();
    await run();
    const left = await handle.db
      .select({ id: serviceRequest.id })
      .from(serviceRequest)
      .where(
        inArray(
          serviceRequest.id,
          requests.map((row) => row.id),
        ),
      );
    expect(left).toEqual([{ id: requests[1]!.id }]);
    const counts = await handle.db
      .select({ count: serviceRequestDaily.count })
      .from(serviceRequestDaily)
      .where(eq(serviceRequestDaily.day, day));
    expect(counts.length).toBeGreaterThan(0);
  });
});

describe("retention.daily for the provider panel (spec 029 T058)", () => {
  let businessId = "";
  let accessId = "";
  let offerId = "";
  let deletedPrefixes: string[];
  const media = {
    deletePrefix: async (prefix: string) => void deletedPrefixes.push(prefix),
  } as unknown as MediaStoragePort;
  const runWithMedia = () => runRetention({ db: handle.db, storage, media });

  beforeEach(async () => {
    deletedPrefixes = [];
    // A pin and a country give the property's stays a code (spec 028).
    await handle.db.execute(sql`
      UPDATE property SET country = 'BO', time_zone = 'America/La_Paz', latitude = -19.03,
        longitude = -65.26
      WHERE id = ${propertyId}`);
    const business = await handle.db.execute<{ id: string }>(
      sql`INSERT INTO business (name, category) VALUES ('Salteñería Retención', 'food') RETURNING id`,
    );
    businessId = business.rows[0]!.id;
    const offer = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO business_offer (business_id, guest_discount_bp, guidesk_commission_bp,
        host_commission_bp, condition_es, condition_en, valid_from)
      VALUES (${businessId}, 1000, 500, 300, 'En el local', 'Dine-in only', now() - interval '1 day')
      RETURNING id`);
    offerId = offer.rows[0]!.id;
    const access = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO business_access (business_id, email, role)
      VALUES (${businessId}, ${`caja-${randomUUID()}@example.com`}, 'cashier') RETURNING id`);
    accessId = access.rows[0]!.id;
  });

  async function photoRow(validationId: string, createdAt = new Date()) {
    const id = randomUUID();
    await handle.db.insert(invoicePhoto).values({
      id,
      businessId,
      validationId,
      businessAccessId: accessId,
      status: "ready",
      declaredType: "image/jpeg",
      declaredSize: 100,
      uploadKey: invoiceUploadKey(businessId, id),
      objectKey: `${invoiceMediaPrefix(businessId, id)}large.webp`,
      createdAt,
    });
    return id;
  }

  /** A purchase with its photo that arrived `daysAgo` days ago. */
  async function purchaseWithPhoto(arrivedDaysAgo: number) {
    const [created] = await handle.db
      .insert(stay)
      .values({
        workspaceId,
        propertyId,
        source: "manual",
        checkInDate: dateDaysAgo(1),
        checkoutDate: dateDaysAgo(-3),
        channel: "Direct",
      })
      .returning({ id: stay.id });
    const codes = await handle.db.execute<{ id: string; code: string }>(
      sql`SELECT id, code FROM benefit_code WHERE stay_id = ${created!.id}`,
    );
    const code = codes.rows[0]!;
    const validation = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
        code, result, offer_id)
      VALUES (${businessId}, ${accessId}, ${code.id}, ${workspaceId}, ${code.code}, 'valid',
        ${offerId})
      RETURNING id`);
    const validationId = validation.rows[0]!.id;
    const photoId = await photoRow(validationId);
    const purchase = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO purchase (business_id, validation_id, send_id, benefit_code_id, workspace_id,
        code, offer_id, guest_discount_bp, guidesk_commission_bp, host_commission_bp, total_crc,
        invoice_photo_id, latitude, longitude, accuracy_m, device_time, registered_by)
      VALUES (${businessId}, ${validationId}, gen_random_uuid(), ${code.id}, ${workspaceId},
        ${code.code}, ${offerId}, 1000, 500, 300, 10000, ${photoId}, -19.03, -65.26, 10, now(),
        ${accessId})
      RETURNING id`);
    const purchaseId = purchase.rows[0]!.id;
    await handle.db.execute(sql`
      UPDATE purchase
         SET received_at = now() - make_interval(days => ${arrivedDaysAgo}),
             device_time = now() - make_interval(days => ${arrivedDaysAgo})
       WHERE id = ${purchaseId}`);
    return { purchaseId, photoId, validationId };
  }

  async function photoState(id: string) {
    const [row] = await handle.db
      .select({ status: invoicePhoto.status, objectKey: invoicePhoto.objectKey })
      .from(invoicePhoto)
      .where(eq(invoicePhoto.id, id));
    return row;
  }

  it("deletes photos no purchase points to after 24 hours, with their upload and media", async () => {
    const attached = await purchaseWithPhoto(0);
    await handle.db
      .update(invoicePhoto)
      .set({ createdAt: daysAgo(2) })
      .where(eq(invoicePhoto.id, attached.photoId));
    const old = await photoRow(attached.validationId, daysAgo(2));
    const recent = await photoRow(attached.validationId, new Date(Date.now() - 60 * 60_000));

    // Without the media bucket the rule waits, so no row loses track of its files.
    await run();
    expect(await photoState(old)).toBeDefined();

    const counts = await runWithMedia();
    expect(counts.orphanInvoicePhotos).toBeGreaterThanOrEqual(1);
    expect(await photoState(old)).toBeUndefined();
    expect(deletedObjects).toContain(invoiceUploadKey(businessId, old));
    expect(deletedPrefixes).toContain(invoiceMediaPrefix(businessId, old));
    expect(await photoState(recent)).toMatchObject({ status: "ready" });
    expect(await photoState(attached.photoId)).toMatchObject({ status: "ready" });
    expect(deletedPrefixes).not.toContain(invoiceMediaPrefix(businessId, attached.photoId));
  });

  it("purges a purchase's photo files 24 months after it arrived, unless an open warning or a clarification names it", async () => {
    const old = await purchaseWithPhoto(760);
    const warned = await purchaseWithPhoto(760);
    const asked = await purchaseWithPhoto(760);
    const answered = await purchaseWithPhoto(760);
    const recent = await purchaseWithPhoto(700);
    await handle.db.execute(sql`
      INSERT INTO audit_warning (rule, business_id, purchase_id, status)
      VALUES ('device_time_odd', ${businessId}, ${warned.purchaseId}, 'open')`);
    // Spec 033 FR-024: staff wait for the business's answer about `asked`; `answered` was settled.
    await handle.db.execute(sql`
      INSERT INTO purchase_review (purchase_id, status, question)
      VALUES (${asked.purchaseId}, 'clarification', '¿El monto?'),
             (${answered.purchaseId}, 'correct', '¿El monto?')`);

    const counts = await runWithMedia();
    expect(counts.purgedInvoicePhotos).toBeGreaterThanOrEqual(1);
    expect(await photoState(old.photoId)).toEqual({ status: "purged", objectKey: null });
    expect(deletedObjects).toContain(invoiceUploadKey(businessId, old.photoId));
    expect(deletedPrefixes).toContain(invoiceMediaPrefix(businessId, old.photoId));
    expect(await photoState(warned.photoId)).toMatchObject({ status: "ready" });
    expect(await photoState(asked.photoId)).toMatchObject({ status: "ready" });
    expect(await photoState(answered.photoId)).toEqual({ status: "purged", objectKey: null });
    expect(await photoState(recent.photoId)).toMatchObject({ status: "ready" });
    // The purchase keeps its row and its photo row: the money record stays.
    const kept = await handle.db.execute<{ total: number }>(
      sql`SELECT total_crc AS total FROM purchase WHERE id = ${old.purchaseId}`,
    );
    expect(kept.rows).toEqual([{ total: 10_000 }]);
    // A second run leaves a purged photo alone.
    deletedPrefixes = [];
    await runWithMedia();
    expect(deletedPrefixes).not.toContain(invoiceMediaPrefix(businessId, old.photoId));
  });

  it("clears a purchase's location 12 months after it arrived, and keeps newer ones", async () => {
    const old = await purchaseWithPhoto(380);
    const recent = await purchaseWithPhoto(350);
    const counts = await run();
    expect(counts.purchaseLocations).toBeGreaterThanOrEqual(1);
    const rows = await handle.db.execute<{
      id: string;
      latitude: number | null;
      longitude: number | null;
      accuracy_m: number | null;
      purged: boolean;
    }>(sql`
      SELECT id, latitude, longitude, accuracy_m, location_purged_at IS NOT NULL AS purged
        FROM purchase WHERE id IN (${old.purchaseId}, ${recent.purchaseId})`);
    const byId = new Map(rows.rows.map((row) => [row.id, row]));
    expect(byId.get(old.purchaseId)).toMatchObject({
      latitude: null,
      longitude: null,
      accuracy_m: null,
      purged: true,
    });
    expect(byId.get(recent.purchaseId)).toMatchObject({
      latitude: -19.03,
      longitude: -65.26,
      accuracy_m: 10,
      purged: false,
    });
  });
});

describe("retention.daily for bookings (spec 030 T057)", () => {
  let businessId = "";
  let code = { id: "", code: "" };

  beforeEach(async () => {
    // A pin and a country give the property's stays a code (spec 028).
    await handle.db.execute(sql`
      UPDATE property SET country = 'BO', time_zone = 'America/La_Paz', latitude = -19.03,
        longitude = -65.26
      WHERE id = ${propertyId}`);
    const business = await handle.db.execute<{ id: string }>(
      sql`INSERT INTO business (name, category) VALUES ('Anticuchos Retención', 'food') RETURNING id`,
    );
    businessId = business.rows[0]!.id;
    const [created] = await handle.db
      .insert(stay)
      .values({
        workspaceId,
        propertyId,
        source: "manual",
        checkInDate: dateDaysAgo(1),
        checkoutDate: dateDaysAgo(-3),
        channel: "Direct",
      })
      .returning({ id: stay.id });
    const codes = await handle.db.execute<{ id: string; code: string }>(
      sql`SELECT id, code FROM benefit_code WHERE stay_id = ${created!.id}`,
    );
    code = codes.rows[0]!;
  });

  /** A pending booking on the date `daysAgo` days ago, as the guest API saves it. */
  async function bookingOn(daysAgo: number) {
    const result = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO booking (business_id, code_id, local_date, local_time, party_size, language,
        answer_by, over_at)
      VALUES (${businessId}, ${code.id}, ${dateDaysAgo(daysAgo)}::date, '19:00', 2, 'es',
        now() - make_interval(days => ${daysAgo}), now() - make_interval(days => ${daysAgo}))
      RETURNING id`);
    return result.rows[0]!.id;
  }

  it("deletes bookings 12 months after their date with their events, and keeps the validation", async () => {
    const old = await bookingOn(380);
    const recent = await bookingOn(350);
    const access = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO business_access (business_id, email, role)
      VALUES (${businessId}, ${`caja-${randomUUID()}@example.com`}, 'cashier') RETURNING id`);
    const validation = await handle.db.execute<{ id: string }>(sql`
      INSERT INTO code_validation (business_id, business_access_id, benefit_code_id, workspace_id,
        code, result, booking_id)
      VALUES (${businessId}, ${access.rows[0]!.id}, ${code.id}, ${workspaceId}, ${code.code},
        'valid', ${old})
      RETURNING id`);

    const counts = await run();
    expect(counts.bookings).toBeGreaterThanOrEqual(1);
    const left = await handle.db.execute<{ id: string }>(
      sql`SELECT id FROM booking WHERE id IN (${old}, ${recent})`,
    );
    expect(left.rows.map((row) => row.id)).toEqual([recent]);
    const events = await handle.db.execute<{ booking_id: string }>(
      sql`SELECT booking_id FROM booking_event WHERE booking_id IN (${old}, ${recent})`,
    );
    expect(events.rows.map((row) => row.booking_id)).toEqual([recent]);
    const kept = await handle.db.execute<{ booking_id: string | null }>(
      sql`SELECT booking_id FROM code_validation WHERE id = ${validation.rows[0]!.id}`,
    );
    expect(kept.rows).toEqual([{ booking_id: null }]);
  });
});

/** Spec 034b (data model §2): a try to save a card holds no card and is kept 90 days. */
describe("tries to save a card", () => {
  it("are deleted 90 days after they started", async () => {
    const [old, recent] = await handle.db
      .insert(cardSave)
      .values(
        [91, 89].map((days) => ({
          workspaceId,
          userId: ownerId,
          provider: "simulated" as const,
          createdAt: daysAgo(days),
          expiresAt: daysAgo(days),
        })),
      )
      .returning({ id: cardSave.id });
    expect((await runRetention({ db: handle.db, storage })).cardSaves).toBe(1);
    const left = await handle.db
      .select({ id: cardSave.id })
      .from(cardSave)
      .where(inArray(cardSave.id, [old!.id, recent!.id]));
    expect(left).toEqual([recent]);
  });
});
