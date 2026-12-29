import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { GuestGuide, GuideView, SectionWriteResult } from "@guidesk/contracts";
import { systemQuery } from "./helpers.js";
import {
  guest,
  guideApi,
  houseSession,
  publish,
  publishedGuide,
  type PublishedGuide,
} from "./guest-helpers.js";
import { seedTeam, type TeamWorkspace } from "./property-helpers.js";
import { createTestApp } from "./test-app.js";

/**
 * Spec 026 US4 (T064, R14): steps with an optional photo and PDF documents in a block, their text
 * limits and code warning, both kinds in the published guide, and the document opened inline
 * through the guest media route. Every value is fictional.
 */
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let db: ReturnType<typeof systemQuery>;
let team: TeamWorkspace;
let house: PublishedGuide;

const PDF_BYTES = 1_234_567;
const doc = (...paragraphs: string[]) => ({
  type: "doc",
  content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
});

beforeAll(async () => {
  ctx = await createTestApp(inject("databaseUrl"));
  db = systemQuery(inject("databaseUrl"));
  team = await seedTeam(ctx, db, "guide-blocks");
  house = await publishedGuide(ctx, team, { name: "Casa Pasos" });
});

afterAll(async () => {
  await db.close();
  await ctx.app.close();
});

async function readyMedia(kind: "image" | "document"): Promise<string> {
  const variants =
    kind === "image"
      ? `jsonb_build_object('large', jsonb_build_object('key', p || 'large.webp'),
                            'small', jsonb_build_object('key', p || 'small.webp'))`
      : `jsonb_build_object('original', jsonb_build_object('key', p || 'original.pdf',
                            'bytes', ${PDF_BYTES}, 'contentType', 'application/pdf'))`;
  const { rows } = await db.query<{ id: string }>(
    `WITH prefix AS (SELECT 'media/' || $1::text || '/' || gen_random_uuid() || '/' AS p)
     INSERT INTO media_object (workspace_id, kind, status, object_prefix, bytes, variants)
     SELECT $1::uuid, $2, 'ready', p, ${PDF_BYTES}, ${variants} FROM prefix
     RETURNING id`,
    [team.workspaceId, kind],
  );
  return rows[0]!.id;
}

async function arrival() {
  const view = (
    await guideApi(ctx, team.owner, team, house.propertyId, "GET", "/guide")
  ).json() as GuideView;
  return view.sections.find((section) => section.kind === "arrival")!;
}

async function addToArrival(body: object) {
  const section = await arrival();
  return guideApi(
    ctx,
    team.owner,
    team,
    house.propertyId,
    "POST",
    `/guide/sections/${section.id}/items`,
    { revision: section.revision, language: "es", ...body },
  );
}

describe("block steps and documents (spec 026 US4)", () => {
  it("takes a PDF upload of at most 10 MB as document media", async () => {
    const media = (body: object) =>
      guideApi(ctx, team.owner, team, house.propertyId, "POST", "/guide/media", body);
    const ok = await media({
      kind: "document",
      contentType: "application/pdf",
      size: 2_000_000,
      fileName: "reglamento.pdf",
    });
    expect(ok.statusCode, ok.body).toBe(201);
    for (const body of [
      {
        kind: "document",
        contentType: "application/pdf",
        size: 11 * 1024 * 1024,
        fileName: "x.pdf",
      },
      { kind: "document", contentType: "image/jpeg", size: 100, fileName: "x.jpg" },
      { kind: "image", contentType: "application/pdf", size: 100, fileName: "x.pdf" },
    ]) {
      expect((await media(body)).statusCode, JSON.stringify(body)).toBe(422);
    }
  });

  it("adds steps with and without a photo and documents, within their text limits", async () => {
    const photo = await readyMedia("image");
    const pdf = await readyMedia("document");
    const step = await addToArrival({
      kind: "step",
      mediaId: photo,
      doc: doc("Abrí el portón", "El control está colgado junto a la puerta."),
    });
    expect(step.statusCode, step.body).toBe(201);
    const plainStep = await addToArrival({ kind: "step", doc: doc("Dejá los zapatos afuera") });
    expect(plainStep.statusCode, plainStep.body).toBe(201);
    const document = await addToArrival({
      kind: "document",
      mediaId: pdf,
      doc: doc("Reglamento del condominio"),
    });
    expect(document.statusCode, document.body).toBe(201);
    const items = (document.json() as SectionWriteResult).section.items;
    expect(items.filter((item) => item.kind === "step")).toHaveLength(2);
    expect(items.find((item) => item.kind === "document")?.media?.bytes).toBe(PDF_BYTES);

    for (const body of [
      { kind: "step", doc: doc("x".repeat(61)) },
      { kind: "step", doc: doc("Título", "x".repeat(161)) },
      { kind: "step", doc: doc("Título", "Línea", "Otra línea") },
      { kind: "step", mediaId: pdf, doc: doc("Con un PDF por foto") },
      { kind: "document", mediaId: pdf, doc: doc("x".repeat(81)) },
      { kind: "document", mediaId: photo, doc: doc("Una foto por PDF") },
      { kind: "document", doc: doc("Sin archivo") },
    ]) {
      const refused = await addToArrival(body);
      expect(refused.statusCode, JSON.stringify(body)).toBe(422);
    }
  });

  it("warns when a step's text holds a code (FR-019)", async () => {
    const added = await addToArrival({
      kind: "step",
      doc: doc("Abrí la caja", "El código de la caja es 846251."),
    });
    expect(added.statusCode, added.body).toBe(201);
    expect((added.json() as SectionWriteResult).warnings).toEqual([
      expect.objectContaining({ language: "es", blockIndex: 1 }),
    ]);
  });

  it("changes or removes a step's photo, and refuses a photo on other kinds", async () => {
    const section = await arrival();
    const step = section.items.find((item) => item.kind === "step" && item.media)!;
    const removed = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PATCH",
      `/guide/items/${step.id}`,
      { revision: section.revision, language: "es", mediaId: null },
    );
    expect(removed.statusCode, removed.body).toBe(200);
    const after = (removed.json() as SectionWriteResult).section;
    expect(after.items.find((item) => item.id === step.id)?.media).toBeNull();
    const photo = await readyMedia("image");
    const back = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PATCH",
      `/guide/items/${step.id}`,
      { revision: after.revision, language: "es", mediaId: photo },
    );
    expect(back.statusCode, back.body).toBe(200);
    const text = after.items.find((item) => item.kind === "text")!;
    const refused = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PATCH",
      `/guide/items/${text.id}`,
      {
        revision: (back.json() as SectionWriteResult).section.revision,
        language: "es",
        mediaId: photo,
      },
    );
    expect(refused.statusCode).toBe(422);
  });

  it("publishes both kinds, links the card to the steps, and opens the PDF inline", async () => {
    await publish(ctx, team, house.propertyId);
    const cookie = await houseSession(ctx, team, db, house.publicId);
    const response = await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}?lang=es`, {
      cookie,
    });
    expect(response.statusCode, response.body).toBe(200);
    const guide = response.json() as GuestGuide;
    const block = guide.sections.find((section) => section.kind === "arrival")!;
    expect(guide.checkIn.stepsSectionId).toBe(block.id);
    const steps = block.items.filter((item) => item.kind === "step");
    expect(steps).toHaveLength(3);
    expect(steps[0]?.media).toMatchObject({ kind: "image" });
    expect(steps[1]?.media).toBeNull();
    const document = block.items.find((item) => item.kind === "document")!;
    expect(document.media).toEqual({
      kind: "document",
      url: expect.stringMatching(
        new RegExp(`^/api/v1/guest/media/${house.publicId}/[0-9a-f-]{36}/original$`),
      ),
      smallUrl: null,
      width: null,
      height: null,
      bytes: PDF_BYTES,
    });
    const opened = await guest(ctx, "GET", document.media!.url, { cookie });
    expect(opened.statusCode).toBe(302);
    expect(String(opened.headers.location)).toContain("type=application%2Fpdf");
  });

  it("shows the steps row only while a step has a photo, and keeps the block's tile (spec 047 FR-C04)", async () => {
    const cookie = await houseSession(ctx, team, db, house.publicId);
    const read = async () =>
      (
        await guest(ctx, "GET", `/api/v1/guest/guides/${house.publicId}?lang=es`, { cookie })
      ).json() as GuestGuide;
    const patch = async (itemId: string, revision: number, mediaId: string | null) => {
      const response = await guideApi(
        ctx,
        team.owner,
        team,
        house.propertyId,
        "PATCH",
        `/guide/items/${itemId}`,
        { revision, language: "es", mediaId },
      );
      expect(response.statusCode, response.body).toBe(200);
      return (response.json() as SectionWriteResult).section.revision;
    };
    const section = await arrival();
    const photos = section.items
      .filter((item) => item.kind === "step" && item.media)
      .map((item) => ({ id: item.id, mediaId: item.media!.id }));
    expect(photos.length).toBeGreaterThan(0);
    let revision = section.revision;
    for (const step of photos) revision = await patch(step.id, revision, null);
    await publish(ctx, team, house.propertyId);
    const written = await read();
    const block = written.sections.find((candidate) => candidate.kind === "arrival")!;
    expect(block.items.some((item) => item.kind === "step")).toBe(true);
    expect(written.checkIn.stepsSectionId).toBeNull();
    // The written steps stay one tap away, on the block's tile in «Tu guía».
    expect(written.blocks.map((tile) => tile.id)).toContain(block.id);

    for (const step of photos) revision = await patch(step.id, revision, step.mediaId);
    await publish(ctx, team, house.propertyId);
    expect((await read()).checkIn.stepsSectionId).toBe(block.id);
  });

  it("serves a block's media to a stay session only, and the cover and Emergencias to anyone", async () => {
    const cover = await readyMedia("image");
    const emergencyPhoto = await readyMedia("image");
    await db.query(`UPDATE property SET cover_media_id = $1 WHERE id = $2`, [
      cover,
      house.propertyId,
    ]);
    const view = (
      await guideApi(ctx, team.owner, team, house.propertyId, "GET", "/guide")
    ).json() as GuideView;
    const emergency = view.sections.find((section) => section.kind === "emergency")!;
    const photoSet = await guideApi(
      ctx,
      team.owner,
      team,
      house.propertyId,
      "PATCH",
      `/guide/sections/${emergency.id}`,
      { revision: emergency.revision, coverMediaId: emergencyPhoto },
    );
    expect(photoSet.statusCode, photoSet.body).toBe(200);
    await publish(ctx, team, house.propertyId);
    const stepPhoto = (await arrival()).items.find((item) => item.kind === "step" && item.media)!
      .media!.id;
    const draftPhoto = await readyMedia("image");
    expect(
      (await addToArrival({ kind: "step", mediaId: draftPhoto, doc: doc("Sin publicar") }))
        .statusCode,
    ).toBe(201);

    const url = (id: string) => `/api/v1/guest/media/${house.publicId}/${id}/large`;
    const open = (id: string, cookie?: string) =>
      guest(ctx, "GET", url(id), cookie ? { cookie } : {});
    // The house link alone: what the house view shows.
    for (const id of [cover, emergencyPhoto]) {
      const response = await open(id);
      expect(response.statusCode, id).toBe(302);
      expect(response.headers["cache-control"]).toBe("public, max-age=60");
    }
    expect((await open(stepPhoto)).statusCode).toBe(404);
    // A stay session of the house sees the block's media, never from a shared cache.
    const cookie = await houseSession(ctx, team, db, house.publicId);
    const seen = await open(stepPhoto, cookie);
    expect(seen.statusCode).toBe(302);
    expect(seen.headers["cache-control"]).toBe("private, no-store");
    // Never unpublished media, and never with another house's session.
    expect((await open(draftPhoto, cookie)).statusCode).toBe(404);
    const other = await publishedGuide(ctx, team, { name: "Casa Vecina" });
    const otherCookie = await houseSession(ctx, team, db, other.publicId);
    expect((await open(stepPhoto, otherCookie)).statusCode).toBe(404);
    expect((await open(stepPhoto, otherCookie)).body).toBe((await open(draftPhoto)).body);
  });
});
