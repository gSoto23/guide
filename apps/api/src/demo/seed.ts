import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  agentTrace,
  assistantInstructionVersion,
  assistantSettings,
  blockSnapshotItems,
  chatMessage,
  chatUsageDaily,
  conversation,
  createGuideForProperty,
  extra,
  guide,
  guideItem,
  guideItemText,
  guideLink,
  guideOpenDaily,
  guideSection,
  guideSharedLink,
  guideVersion,
  membership,
  property,
  questionResolution,
  restrictedValue,
  adminAction,
  securityEvent,
  serviceRequest,
  serviceRequestDaily,
  sharedBlock,
  workspaceContact,
  stay,
  stayLink,
  user,
  workspace,
  type Database,
} from "@guidesk/db";
import {
  buildSnapshot,
  encodePropertyLinkId,
  encodeStayToken,
  SNAPSHOT_SCHEMA,
  STAY_TOKEN_BYTES,
  textHash,
  type DraftSection,
  type SegDocument,
  type SharedBlockSnapshot,
} from "@guidesk/domain";
import type { ObjectStoragePort } from "@guidesk/integrations";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import {
  DEMO_ASSISTANT_INSTRUCTIONS,
  DEMO_GUEST_NAMES,
  DEMO_PHONE,
  DEMO_PINNED_QUESTIONS,
  DEMO_PROPERTIES,
  DEMO_QUESTIONS,
  DEMO_BLOCK_PHOTOS,
  DEMO_SHARED_BLOCK,
  type DemoBlock,
  type DemoItem,
  type DemoLanguage,
  type DemoProperty,
} from "./content.js";
import { publishBlockDraft } from "../guides/block-drafts.js";
import {
  queueInvoicePhotos,
  seedPurchases,
  seedRedemption,
  seedStayCodes,
  type PhotoQueue,
} from "./benefits-history.js";
import { aiReplies, planHistory, type PlannedQuestion, type PropertyHistory } from "./history.js";
import { seedBookings } from "./bookings-history.js";
import { seedPaidPayout, seedStatements } from "./money.js";
import { ensureDemoNetwork } from "./network.js";
import { addNetworkPhotos, guidePhotos, queueDemoPhotos, type DemoPhotos } from "./photos.js";

/**
 * The demo workspace (feature 014 US3, research R9 to R17): one transaction that builds a lived-in
 * workspace from synthetic content, encrypting the door codes and stay links with the vault like the
 * product does. It never calls the AI model or a notification channel, and it never returns or
 * logs a code or a stay link.
 */
export type DemoSeedErrorCode =
  "production_refused" | "unknown_account" | "unverified_account" | "demo_exists";

export class DemoSeedError extends Error {
  constructor(
    readonly code: DemoSeedErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** AC-SEC-001: never on the production stage, or on a deployed stage that doesn't say which. */
export function assertDemoAllowed(env: { NODE_ENV?: string; STAGE?: string }): void {
  if (env.STAGE === "production") {
    throw new DemoSeedError("production_refused", "Demo accounts are never made on production.");
  }
  if (env.NODE_ENV === "production" && !env.STAGE) {
    throw new DemoSeedError(
      "production_refused",
      "STAGE is not set on a deployed stage, so it can't be told apart from production.",
    );
  }
}

export interface DemoSeedResult {
  workspaceId: string;
  workspaceName: string;
  properties: { name: string; guideUrl: string }[];
  stays: number;
}

export interface DemoSeedDeps {
  db: Database;
  vault: Vault;
  /** The uploads bucket: the demo's photos go there like a host's or a cashier's (spec 031b R5). */
  storage: Pick<ObjectStoragePort, "put">;
  /** Queues each photo's processing once the demo is committed. */
  jobs: PhotoQueue;
}

export interface DemoSeedInput {
  email: string;
  guideUrl: string;
  /** The staff member who asked for it in the admin portal (spec 027 FR-035). */
  staffUserId: string;
  now?: Date;
  /** Tests only: fails after the first inserts, to prove the run is all or nothing. */
  failAfterWorkspace?: boolean;
}

const DAY_MS = 86_400_000;
const CHANNELS = ["Airbnb", "Booking.com", "Vrbo", "Directo"] as const;
const LANGUAGES: readonly DemoLanguage[] = ["es", "en"];
const DEMO_NAME = "Demo · Guidesk";
/** Each house's current and upcoming guests. */
const STAY_GUESTS: Record<DemoProperty["key"], readonly [string, string]> = {
  brisa: ["Emily", "Sofía"],
  loft: ["Lucas", "Daniel"],
  completa: ["Valeria", "Mateo"],
};

/** The one code each way of getting in uses; a reception house keeps a door code in its guide. */
const CODE_OF = {
  keybox: { kind: "lockbox_code", label: "Código de caja de llaves" },
  gate: { kind: "gate_code", label: "Código del portón" },
  reception: { kind: "door_code", label: "Código de la puerta" },
} as const;
interface StayRequest {
  extra: number;
  status: "confirmed" | "declined" | "cancelled" | "host_cancelled" | "expired";
}
const ANSWERED_BY_HOST = new Set<string>(["confirmed", "declined", "host_cancelled"]);
/** Spec 037: Casa Demo Completa's oldest stays end its requests in the ways no draw gives. */
const OTHER_REQUESTS: readonly StayRequest[] = [
  { extra: 1, status: "cancelled" },
  { extra: 0, status: "host_cancelled" },
  { extra: 1, status: "expired" },
];
/** Days before today when the host added the items marked `addedLater`, in a second version. */
const SECOND_VERSION_DAYS_AGO = 12;

/** A day in the property's time zone, as YYYY-MM-DD, `offset` days from `now`. */
function localDate(now: Date, timeZone: string, offset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now.getTime() + offset * DAY_MS));
}

/** The zone's UTC offset, for example "-06:00". */
function zoneOffset(now: Date, timeZone: string): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(now)
    .find((entry) => entry.type === "timeZoneName")?.value;
  const offset = part?.replace("GMT", "") ?? "";
  return offset === "" ? "+00:00" : offset;
}

/** A local date and time in the property's zone, as an instant. */
function localInstant(date: string, hour: number, minute: number, offset: string): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${date}T${hh}:${mm}:00${offset}`);
}

function cookieHash(): string {
  return createHash("sha256").update(randomBytes(32)).digest("hex");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** A block of content as a segment document; `{door}` and `{wifi}` become locked fields. */
function toDocument(blocks: readonly DemoBlock[], fields: Record<string, string>): SegDocument {
  const inline = (text: string) =>
    text
      .split(/(\{door\}|\{wifi\})/)
      .filter((part) => part !== "")
      .map((part) => {
        const field = part === "{door}" ? fields.door : part === "{wifi}" ? fields.wifi : null;
        return field
          ? { type: "lockedField" as const, attrs: { fieldId: field } }
          : { type: "text" as const, text: part };
      });
  return {
    type: "doc",
    content: blocks.map((block) =>
      typeof block === "string"
        ? { type: "paragraph" as const, content: inline(block) }
        : {
            type: "bulletList" as const,
            content: block.list.map((entry) => ({
              type: "listItem" as const,
              content: [{ type: "paragraph" as const, content: inline(entry) }],
            })),
          },
    ),
  };
}

function plainLength(blocks: readonly DemoBlock[]): number {
  return blocks
    .flatMap((block) => (typeof block === "string" ? [block] : block.list))
    .reduce((sum, text) => sum + text.length, 0);
}

export async function seedDemo(deps: DemoSeedDeps, input: DemoSeedInput): Promise<DemoSeedResult> {
  const email = input.email.trim().toLowerCase();
  const [owner] = await deps.db
    .select({ id: user.id, emailVerified: user.emailVerified })
    .from(user)
    .where(sql`lower(${user.email}) = ${email}`);
  if (!owner) throw new DemoSeedError("unknown_account", "No account uses that email.");
  if (!owner.emailVerified) {
    throw new DemoSeedError("unverified_account", "That account's email is not verified.");
  }

  const now = input.now ?? new Date();
  const createdAt = new Date(now.getTime() - 75 * DAY_MS);
  const guideUrl = input.guideUrl.replace(/\/$/, "");
  const photoIds: string[] = [];
  const photos: DemoPhotos = { media: [], network: [] };

  const result = await deps.db.transaction(async (tx) => {
    const store = createDataKeyStore(tx);
    const workspaceId = randomUUID();

    // Spec 037 FR-002: one demo at a time per account. The lock makes two clicks at once wait, so
    // the second one sees the first one's workspace. One waiting for its deletion doesn't count.
    // «No key» because rows that point at this user (a new session) must not wait for the photos.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, owner.id)).for("no key update");
    const owned = await tx
      .select({ status: workspace.status })
      .from(workspace)
      .innerJoin(membership, eq(membership.workspaceId, workspace.id))
      .where(
        and(
          eq(workspace.demo, true),
          eq(membership.userId, owner.id),
          eq(membership.role, "owner"),
        ),
      );
    if (owned.some((row) => row.status === "active")) {
      throw new DemoSeedError("demo_exists", "That account already has a demo workspace.");
    }
    const workspaceName = owned.length === 0 ? DEMO_NAME : `${DEMO_NAME} ${owned.length + 1}`;

    await tx.insert(workspace).values({
      id: workspaceId,
      name: workspaceName,
      createdBy: owner.id,
      // Spec 034a: the demo houses are Pro, and more can be added on Pro.
      extraPropertyPlan: "pro",
      planChangedAt: createdAt,
      planNote: "demo",
      demo: true,
      createdAt,
    });
    await tx.insert(membership).values({ workspaceId, userId: owner.id, role: "owner" });
    if (input.failAfterWorkspace) throw new Error("forced failure (test)");

    // The workspace's assistant settings: the defaults (casual tone, every member notified) and the
    // host's own instructions.
    const [instructions] = await tx
      .insert(assistantInstructionVersion)
      .values({ workspaceId, text: DEMO_ASSISTANT_INSTRUCTIONS, createdBy: owner.id, createdAt })
      .returning({ id: assistantInstructionVersion.id });
    await tx.insert(assistantSettings).values({
      workspaceId,
      instructionVersionId: instructions!.id,
      updatedBy: owner.id,
    });
    // Spec 026 FR-024: requests reach the host by WhatsApp; a number nobody has, and a fictional
    // address.
    await tx.insert(workspaceContact).values({
      workspaceId,
      whatsappNumber: DEMO_PHONE,
      whatsappEnabled: true,
      email: "pedidos@example.com",
      emailEnabled: false,
      updatedBy: owner.id,
    });

    // Spec 031b: the shared network first, so the houses fall in the demo zone and their codes
    // get its prefix.
    const network = await ensureDemoNetwork(tx, {
      email,
      staffUserId: input.staffUserId,
      now,
    });
    await addNetworkPhotos(tx, deps.storage, photos, { network, staffUserId: input.staffUserId });
    const photo = guidePhotos(tx, deps.storage, photos, { workspaceId, ownerId: owner.id });

    const results: DemoSeedResult["properties"] = [];
    // The houses near the network's businesses. Casa Demo Completa keeps no purchase history, only
    // today's purchase and redemption on its current stay (spec 037 FR-004).
    const houses: { id: string; key: "brisa" | "loft" }[] = [];
    let currentStayId = "";
    let stayCount = 0;

    // Spec 031b FR-010: «Parqueo y transporte», published before the houses that inherit it.
    const shared = await seedSharedBlock(tx, { workspaceId, ownerId: owner.id, createdAt });
    for (const content of DEMO_PROPERTIES) {
      const built = await buildProperty(tx, store, deps.vault, {
        content,
        workspaceId,
        ownerId: owner.id,
        now,
        createdAt,
        shared: { block: shared, inherits: DEMO_SHARED_BLOCK.houses.includes(content.key) },
        photo,
      });
      stayCount += built.stays;
      if (content.key === "completa") currentStayId = built.currentStayId;
      else houses.push({ id: built.propertyId, key: content.key });
      results.push({ name: content.name, guideUrl: `${guideUrl}/g/${built.publicId}` });
    }
    await seedStayCodes(tx, workspaceId);

    // Spec 031b US2: purchases over four months, their statements and the paid payout.
    const history = await seedPurchases(tx, {
      workspaceId,
      ownerId: owner.id,
      now,
      network,
      properties: houses,
      currentStayId,
      storage: deps.storage,
    });
    await seedRedemption(tx, { workspaceId, network, stayId: currentStayId });
    stayCount += history.addedStays;
    await seedBookings(tx, { workspaceId, ownerId: owner.id, now, network, properties: houses });
    await seedStatements(tx, { history, now, staffUserId: input.staffUserId });
    await seedPaidPayout(tx, deps.vault, {
      workspaceId,
      history,
      ownerId: owner.id,
      staffUserId: input.staffUserId,
    });
    photoIds.push(...history.purchases.map((item) => item.invoicePhotoId));

    await tx.insert(adminAction).values({
      staffUserId: input.staffUserId,
      action: "account.demo_created",
      targetKind: "workspace",
      targetId: workspaceId,
      after: {
        workspaceName,
        properties: results.length,
        stays: stayCount,
        businesses: network.businesses.length,
        purchases: history.purchases.length,
      },
    });
    await tx.insert(securityEvent).values({
      type: "workspace.demo_seeded",
      outcome: "success",
      actorUserId: input.staffUserId,
      workspaceId,
      targetType: "workspace",
      targetId: workspaceId,
      metadata: { properties: results.length, stays: stayCount },
    });

    return { workspaceId, workspaceName, properties: results, stays: stayCount };
  });
  // After the commit, as for a host's or a cashier's photo: the worker scans and processes each one.
  await queueInvoicePhotos(deps.db, deps.jobs, photoIds);
  await queueDemoPhotos(deps.db, deps.jobs, photos);
  return result;
}

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Store = ReturnType<typeof createDataKeyStore>;

/** An item's Spanish source and reviewed English texts; returns the documents written. */
async function writeItemTexts(
  tx: Tx,
  workspaceId: string,
  itemId: string,
  entry: DemoItem,
  fields: Record<string, string>,
): Promise<Record<DemoLanguage, SegDocument>> {
  const docs = Object.fromEntries(
    LANGUAGES.map((language) => [language, toDocument(entry.texts[language], fields)]),
  ) as Record<DemoLanguage, SegDocument>;
  await tx.insert(guideItemText).values(
    LANGUAGES.map((language) => ({
      itemId,
      language,
      workspaceId,
      doc: docs[language],
      textLength: plainLength(entry.texts[language]),
      origin: language === "es" ? ("source" as const) : ("reviewed" as const),
      state: "current" as const,
      sourceHash: language === "es" ? null : textHash(JSON.stringify(docs.es)),
    })),
  );
  return docs;
}

/**
 * Spec 031b FR-010: «Parqueo y transporte», published in both languages as the builder publishes a
 * block. Not for every house: each house that uses it inherits it (`buildProperty`).
 */
async function seedSharedBlock(
  tx: Tx,
  input: { workspaceId: string; ownerId: string; createdAt: Date },
): Promise<SharedBlockSnapshot> {
  const { workspaceId, ownerId, createdAt } = input;
  const reviewedAt = new Date(createdAt.getTime() + DAY_MS);
  const [block] = await tx
    .insert(sharedBlock)
    .values({
      workspaceId,
      sectionKind: DEMO_SHARED_BLOCK.sectionKind,
      name: DEMO_SHARED_BLOCK.name,
      allProperties: false,
      createdBy: ownerId,
      createdAt,
    })
    .returning({ id: sharedBlock.id, revision: sharedBlock.revision });
  for (const [position, entry] of DEMO_SHARED_BLOCK.items.entries()) {
    const itemId = randomUUID();
    await tx.insert(guideItem).values({
      id: itemId,
      workspaceId,
      sharedBlockId: block!.id,
      kind: "text",
      position,
      source: "host",
      reviewedAt,
      reviewedBy: ownerId,
      sourceLanguage: "es",
      topics: [...(entry.topics ?? [])],
      updatedBy: ownerId,
    });
    await writeItemTexts(tx, workspaceId, itemId, entry, {});
  }
  const items = await tx
    .select()
    .from(guideItem)
    .where(eq(guideItem.sharedBlockId, block!.id))
    .orderBy(asc(guideItem.position));
  const texts = await tx
    .select()
    .from(guideItemText)
    .where(
      inArray(
        guideItemText.itemId,
        items.map((item) => item.id),
      ),
    );
  const published = blockSnapshotItems(items, texts);
  await publishBlockDraft(tx, block!, published, ownerId, reviewedAt);
  return {
    blockId: block!.id,
    sectionKind: DEMO_SHARED_BLOCK.sectionKind,
    position: 0,
    revision: block!.revision,
    items: published,
  };
}

async function buildProperty(
  tx: Tx,
  store: Store,
  vault: Vault,
  input: {
    content: DemoProperty;
    workspaceId: string;
    ownerId: string;
    now: Date;
    createdAt: Date;
    /** The workspace's shared block, and whether this house inherits it. */
    shared: { block: SharedBlockSnapshot; inherits: boolean };
    /** Stores a guide photo once for the workspace and returns its media (spec 031b US5). */
    photo: (file: string) => Promise<string>;
  },
): Promise<{ publicId: string; propertyId: string; currentStayId: string; stays: number }> {
  const { content, workspaceId, ownerId, now, createdAt, shared, photo } = input;
  const offset = zoneOffset(now, content.timeZone);
  const day = (offsetDays: number) => localDate(now, content.timeZone, offsetDays);

  const [created] = await tx
    .insert(property)
    .values({
      workspaceId,
      plan: "pro",
      name: content.name,
      addressLine1: content.addressLine1,
      city: content.city,
      region: content.region,
      postalCode: content.postalCode,
      latitude: content.pin.latitude,
      longitude: content.pin.longitude,
      country: "CR",
      districtCode: content.districtCode,
      healthCenterName: content.healthCenter.name,
      healthCenterPhone: DEMO_PHONE,
      healthCenterHours: content.healthCenter.hours,
      healthCenterLatitude: content.healthCenter.pin.latitude,
      healthCenterLongitude: content.healthCenter.pin.longitude,
      timeZone: content.timeZone,
      checkInTime: content.checkInTime,
      checkoutTime: content.checkoutTime,
      maxGuests: content.maxGuests,
      guideLanguages: ["es", "en"],
      setupStatus: "ready",
      source: "manual",
      coverMediaId: await photo(content.cover),
      coverAlt: content.coverAlt,
      createdBy: ownerId,
      createdAt,
    })
    .returning({ id: property.id });
  const propertyId = created!.id;

  // The guide, its nine sections, and the fact items, exactly as property creation makes them.
  const { guideId } = await createGuideForProperty(tx, {
    workspaceId,
    propertyId,
    guideLanguages: ["es", "en"],
  });
  // The block is not for every house, so the house starts with an `exclude` link (spec 032b R4);
  // a house that uses it drops the link and inherits it.
  if (shared.inherits) {
    await tx
      .delete(guideSharedLink)
      .where(
        and(
          eq(guideSharedLink.guideId, guideId),
          eq(guideSharedLink.sharedBlockId, shared.block.blockId),
        ),
      );
  }

  // Locked fields: the house's code (its keybox's, its gate's or its door's) is vault ciphertext
  // bound to its row (SEC-06); the Wi-Fi password is public by design.
  const code = CODE_OF[content.checkIn.method];
  const doorId = randomUUID();
  const door = await vault.encrypt(
    store,
    { workspaceId, table: "restricted_value", column: "value_ciphertext", rowId: doorId },
    content.doorCode,
  );
  const wifiId = randomUUID();
  await tx.insert(restrictedValue).values([
    {
      id: doorId,
      workspaceId,
      propertyId,
      kind: code.kind,
      label: code.label,
      valueCiphertext: door.ciphertext,
      dataKeyId: door.dataKeyId,
      source: "host",
      sectionKind: "arrival",
      valueSetAt: createdAt,
      updatedBy: ownerId,
    },
    {
      id: wifiId,
      workspaceId,
      propertyId,
      kind: "wifi_password",
      label: "Contraseña del Wi-Fi",
      publicValue: content.wifiShown,
      source: "host",
      sectionKind: "wifi",
      valueSetAt: createdAt,
      updatedBy: ownerId,
    },
  ]);
  // The house data behind the guest's check-in and Wi-Fi cards (spec 031b FR-010, spec 037).
  await tx
    .update(property)
    .set({
      accessMethod: content.checkIn.method,
      checkInNote: content.checkIn.note,
      lockboxCodeFieldId: code.kind === "lockbox_code" ? doorId : null,
      gateCodeFieldId: code.kind === "gate_code" ? doorId : null,
      wifiNetwork: content.wifiNetwork,
      wifiPasswordFieldId: wifiId,
    })
    .where(eq(property.id, propertyId));

  // Section items in Spanish (the source) and English (reviewed).
  const sections = await tx
    .select({ id: guideSection.id, kind: guideSection.kind, position: guideSection.position })
    .from(guideSection)
    .where(eq(guideSection.guideId, guideId));
  const facts = await tx
    .select({
      id: guideItem.id,
      sectionId: guideItem.sectionId,
      position: guideItem.position,
      factKey: guideItem.factKey,
    })
    .from(guideItem)
    .where(
      and(
        eq(guideItem.workspaceId, workspaceId),
        sql`${guideItem.sectionId} IN (SELECT id FROM guide_section WHERE guide_id = ${guideId})`,
      ),
    );
  const reviewedAt = new Date(createdAt.getTime() + DAY_MS);
  const secondVersionAt = new Date(now.getTime() - SECOND_VERSION_DAYS_AGO * DAY_MS);
  /** The items the second version added, by ID, with their block. */
  const later = new Map<string, string>();
  const draft: DraftSection[] = [];
  for (const section of sections) {
    const kind = section.kind as keyof DemoProperty["sections"];
    const blockPhoto = DEMO_BLOCK_PHOTOS[kind];
    const coverMediaId = blockPhoto ? await photo(blockPhoto) : null;
    if (coverMediaId) {
      await tx.update(guideSection).set({ coverMediaId }).where(eq(guideSection.id, section.id));
    }
    const items: DraftSection["items"][number][] = facts
      .filter((fact) => fact.sectionId === section.id)
      .map((fact) => ({
        id: fact.id,
        kind: "fact",
        position: fact.position,
        source: "host",
        reviewed: true,
        sourceLanguage: "es",
        topics: [],
        factKey: fact.factKey as never,
        texts: {},
      }));
    const entries = content.sections[kind] ?? [];
    for (const [index, entry] of entries.entries()) {
      const itemId = randomUUID();
      const itemKind = entry.recommendation ? "recommendation" : entry.step ? "step" : "text";
      const common = {
        id: itemId,
        kind: itemKind,
        position: 10 + index,
        source: "host",
        sourceLanguage: "es",
        topics: entry.topics ?? [],
        mediaId: entry.step?.photo ? await photo(entry.step.photo) : null,
        recommendation: entry.recommendation ?? null,
      } as const;
      await tx.insert(guideItem).values({
        ...common,
        workspaceId,
        sectionId: section.id,
        reviewedAt: entry.addedLater ? secondVersionAt : reviewedAt,
        reviewedBy: ownerId,
      });
      // A local tip is its name, address and category, with no text of its own.
      const docs = entry.recommendation
        ? null
        : await writeItemTexts(tx, workspaceId, itemId, entry, { door: doorId, wifi: wifiId });
      if (entry.addedLater) later.set(itemId, section.id);
      items.push({
        ...common,
        reviewed: true,
        texts: docs
          ? {
              es: { doc: docs.es, origin: "source", state: "current" },
              en: { doc: docs.en, origin: "reviewed", state: "current" },
            }
          : {},
      });
    }
    // Image items after the block's texts, as a host adds a photo to a block.
    for (const [index, file] of (content.images?.[kind] ?? []).entries()) {
      const itemId = randomUUID();
      const position = 60 + index;
      const mediaId = await photo(file);
      await tx.insert(guideItem).values({
        id: itemId,
        workspaceId,
        sectionId: section.id,
        kind: "image",
        position,
        source: "host",
        reviewedAt,
        reviewedBy: ownerId,
        sourceLanguage: "es",
        mediaId,
      });
      items.push({
        id: itemId,
        kind: "image",
        position,
        source: "host",
        reviewed: true,
        sourceLanguage: "es",
        topics: [],
        mediaId,
        texts: {},
      });
    }
    draft.push({
      id: section.id,
      kind: section.kind as DraftSection["kind"],
      position: section.position,
      hidden: false,
      coverMediaId,
      items,
    });
  }

  // The guide as first published, and as it is now when the host added items later.
  const versions = [{ publishedAt: reviewedAt, without: later }];
  if (later.size > 0) versions.push({ publishedAt: secondVersionAt, without: new Map() });
  let publishedVersionId = "";
  for (const [index, entry] of versions.entries()) {
    const snapshot = buildSnapshot({
      languages: ["es", "en"],
      sections: draft.map((section) => ({
        ...section,
        items: section.items.filter((item) => !entry.without.has(item.id)),
      })),
      sharedBlocks: [shared.block],
      links: shared.inherits ? {} : { [shared.block.blockId]: "exclude" },
    });
    const [version] = await tx
      .insert(guideVersion)
      .values({
        workspaceId,
        guideId,
        number: index + 1,
        cause: "publish",
        snapshot,
        snapshotSchema: SNAPSHOT_SCHEMA,
        languages: ["es", "en"],
        publishedBy: ownerId,
        publishedAt: entry.publishedAt,
      })
      .returning({ id: guideVersion.id });
    publishedVersionId = version!.id;
  }
  await tx
    .update(guide)
    .set({
      status: "published",
      publishedVersionId,
      publishedAt: versions.at(-1)!.publishedAt,
      publishedBy: ownerId,
      hasUnpublishedChanges: false,
      draftState: "ready",
      completeness: 100,
    })
    .where(eq(guide.id, guideId));

  const publicId = encodePropertyLinkId(randomBytes(17));
  await tx.insert(guideLink).values({ workspaceId, propertyId, publicId, createdBy: ownerId });

  const extraPhotos: (string | null)[] = [];
  for (const entry of content.extras) {
    extraPhotos.push(entry.photo ? await photo(entry.photo) : null);
  }
  const extras = await tx
    .insert(extra)
    .values(
      content.extras.map((entry, position) => ({
        workspaceId,
        propertyId,
        sourceLanguage: "es" as const,
        name: entry.name,
        description: entry.description,
        price: entry.price,
        currency: "USD" as const,
        needsDate: entry.needsDate,
        needsTime: entry.needsTime ?? false,
        leadTimeHours: entry.leadTimeHours ?? 0,
        preApproved: entry.preApproved ?? false,
        turnover: entry.turnover ?? null,
        visible: entry.visible ?? true,
        maxPerStay: entry.maxPerStay,
        position,
        mediaId: extraPhotos[position],
        updatedBy: ownerId,
      })),
    )
    .returning({ id: extra.id });

  const plan = planHistory({
    seed: `${workspaceId}:${content.key}`,
    today: now,
    questionsPerDay: content.questionsPerDay,
    guestNames: DEMO_GUEST_NAMES,
    // The extras a past stay asked for: the first ones, which every guest sees and which take a day.
    extras: content.extras.filter((entry) => entry.needsDate && entry.visible !== false).length,
    maxGuests: content.maxGuests,
  });
  if (content.key === "completa") pinQuestions(plan.days);

  // Stays: the history's past stays, then the current one (yesterday to three days from now, in the
  // property's time zone, so its link works now) and an upcoming one.
  const stays = [
    ...plan.pastStays.map((entry, index) => ({
      checkIn: day(-entry.checkInDaysAgo),
      checkout: day(-entry.checkInDaysAgo + entry.nights),
      guestName: entry.guestName,
      guestCount: entry.guestCount,
      openedAt: entry.openedGuide
        ? localInstant(day(-entry.checkInDaysAgo), 16, 10 + (index % 40), offset)
        : null,
      requests: [
        ...entry.requests,
        ...(content.key === "completa" ? OTHER_REQUESTS.slice(index, index + 1) : []),
      ] as StayRequest[],
      channel: null,
      role: "past" as const,
    })),
    {
      checkIn: day(-1),
      checkout: day(content.currentStayDays ?? 3),
      guestName: STAY_GUESTS[content.key][0],
      guestCount: Math.min(2, content.maxGuests),
      openedAt: new Date(now.getTime() - 20 * 3_600_000),
      requests: [] as StayRequest[],
      channel: null,
      role: "current" as const,
    },
    {
      checkIn: day(10),
      checkout: day(14),
      guestName: STAY_GUESTS[content.key][1],
      guestCount: Math.min(4, content.maxGuests),
      openedAt: null,
      requests: [] as StayRequest[],
      channel: null,
      role: "upcoming" as const,
    },
    ...(content.upcomingStays ?? []).map((entry) => ({
      checkIn: day(entry.inDays),
      checkout: day(entry.inDays + entry.nights),
      guestName: entry.guest?.name ?? null,
      guestCount: entry.guest?.count ?? null,
      openedAt: null,
      requests: [] as StayRequest[],
      channel: entry.channel,
      role: "later" as const,
    })),
  ];
  const channelOf = (index: number) => stays[index]!.channel ?? CHANNELS[index % CHANNELS.length]!;
  const stayRows = await tx
    .insert(stay)
    .values(
      stays.map((entry, index) => ({
        workspaceId,
        propertyId,
        source: "manual" as const,
        checkInDate: entry.checkIn,
        checkoutDate: entry.checkout,
        channel: channelOf(index),
        guestCount: entry.guestCount,
        guestName: entry.guestName,
        // Feature 018: typed by the host, and a fictional Airbnb code on Airbnb stays.
        guestDetailsSource: entry.guestName ? ("host" as const) : null,
        bookingReference:
          channelOf(index) === "Airbnb" ? `HMDEMO${String(index + 1).padStart(4, "0")}` : null,
        createdBy: ownerId,
        guideOpenedAt: entry.openedAt,
      })),
    )
    .returning({ id: stay.id });
  const idOf = (role: "current" | "upcoming") =>
    stayRows[stays.findIndex((entry) => entry.role === role)]!.id;
  const currentStayId = idOf("current");

  // Stay links for the current and next stays: the token is generated, hashed, and encrypted
  // here, then dropped; staff copy the link from the portal (FR-028, AC-SEC-003).
  // Casa Demo Completa also gets one for its last ended stay, so staging can open an ended stay's page.
  const ended = stays
    .map((entry, index) => ({ checkout: entry.checkout, index }))
    .filter((entry, index) => stays[index]!.role === "past" && entry.checkout <= day(0))
    .sort((a, b) => b.checkout.localeCompare(a.checkout))[0];
  const linked = [currentStayId, idOf("upcoming")];
  if (content.key === "completa" && ended) linked.push(stayRows[ended.index]!.id);
  for (const stayId of linked) {
    const id = randomUUID();
    const token = encodeStayToken(randomBytes(STAY_TOKEN_BYTES));
    const sealed = await vault.encrypt(
      store,
      { workspaceId, table: "stay_link", column: "token_ciphertext", rowId: id },
      token,
    );
    await tx.insert(stayLink).values({
      id,
      workspaceId,
      propertyId,
      stayId,
      tokenHash: sha256(token),
      tokenCiphertext: sealed.ciphertext,
      dataKeyId: sealed.dataKeyId,
      createdBy: ownerId,
    });
  }

  // Requests: the past stays' answered ones, and one waiting on the current stay. They count as
  // notified, so the worker doesn't email the host about them (spec 037 FR-009).
  const requestCounts = new Map<string, number>();
  const count = (date: string, status: string) =>
    requestCounts.set(`${date}|${status}`, (requestCounts.get(`${date}|${status}`) ?? 0) + 1);
  const requestRows: (typeof serviceRequest.$inferInsert)[] = [];
  stays.forEach((entry, index) => {
    for (const request of entry.requests) {
      const chosen = content.extras[request.extra]!;
      const answered = ANSWERED_BY_HOST.has(request.status);
      const madeAt = localInstant(entry.checkIn, 18, 5, offset);
      requestRows.push({
        workspaceId,
        propertyId,
        stayId: stayRows[index]!.id,
        extraId: extras[request.extra]!.id,
        extraName: chosen.name,
        sourceLanguage: "es",
        price: chosen.price,
        currency: "USD",
        requestedDate: entry.checkIn,
        requestedTime: chosen.needsTime ? "14:00" : null,
        status: request.status,
        reasonCode:
          request.status === "declined"
            ? "fully_booked"
            : request.status === "host_cancelled"
              ? "unavailable"
              : null,
        channel: index % 2 === 0 ? "whatsapp" : "email",
        answeredBy: answered ? ownerId : null,
        answeredAt: answered ? new Date(madeAt.getTime() + 2 * 3_600_000) : null,
        expiresAt: new Date(madeAt.getTime() + DAY_MS),
        createdAt: madeAt,
        notifiedAt: madeAt,
      });
      count(entry.checkIn, "waiting");
      count(entry.checkIn, request.status);
    }
  });
  const waitingSince = new Date(now.getTime() - 2 * 3_600_000);
  const cleaning = content.extras.findIndex((entry) => entry.name.en === "Extra cleaning");
  requestRows.push({
    workspaceId,
    propertyId,
    stayId: currentStayId,
    extraId: extras[cleaning]!.id,
    extraName: content.extras[cleaning]!.name,
    sourceLanguage: "es",
    price: content.extras[cleaning]!.price,
    currency: "USD",
    requestedDate: day(1),
    status: "waiting",
    note: "Por la mañana, si es posible.",
    channel: "whatsapp",
    expiresAt: new Date(now.getTime() + 2 * DAY_MS),
    createdAt: waitingSince,
    notifiedAt: waitingSince,
  });
  count(day(0), "waiting");
  if (requestRows.length > 0) await tx.insert(serviceRequest).values(requestRows);
  if (requestCounts.size > 0) {
    await tx.insert(serviceRequestDaily).values(
      [...requestCounts].map(([key, value]) => {
        const [date, status] = key.split("|") as [
          string,
          (typeof serviceRequestDaily.$inferInsert)["status"],
        ];
        return { workspaceId, propertyId, day: date, status, count: value };
      }),
    );
  }

  // Daily counters: guide opens.
  await tx.insert(guideOpenDaily).values(
    plan.days.flatMap((entry) => [
      {
        workspaceId,
        propertyId,
        day: day(-entry.daysAgo),
        linkKind: "property" as const,
        opens: entry.propertyOpens,
      },
      {
        workspaceId,
        propertyId,
        day: day(-entry.daysAgo),
        linkKind: "stay" as const,
        opens: entry.stayOpens,
      },
    ]),
  );

  // Guest questions: one conversation each, with the question, the assistant's reply or holding
  // message, and the trace (topic, decision, reason).
  const usage = new Map<string, { replies: number; cost: number }>();
  for (const entry of plan.days) {
    const date = day(-entry.daysAgo);
    await addQuestions(tx, {
      workspaceId,
      propertyId,
      date,
      offset,
      now,
      ownerId,
      questions: entry.questions,
      answeredIn: [...later].map(([itemId, sectionId]) => ({ itemId, sectionId }))[0] ?? null,
      resolvedAt: secondVersionAt,
    });
    const replies = aiReplies(entry.questions);
    if (replies > 0) usage.set(date, { replies, cost: replies * 41_000 });
  }

  if (usage.size > 0) {
    await tx.insert(chatUsageDaily).values(
      [...usage].map(([date, value]) => ({
        workspaceId,
        propertyId,
        day: date,
        replies: value.replies,
        costUsdMicros: value.cost,
      })),
    );
  }

  return { publicId, propertyId, currentStayId, stays: stays.length };
}

/**
 * Puts `DEMO_PINNED_QUESTIONS` in the house's history. The host answered the plug adapter one in the
 * guide's second version: earlier ones are saved with it, and nobody asks it unanswered again.
 */
function pinQuestions(days: PropertyHistory["days"]): void {
  const scenarioOf = (reason: string) =>
    DEMO_QUESTIONS.findIndex((question) => question.reason === reason);
  const adapter = scenarioOf("not_confident");
  for (const day of days) {
    day.questions = day.questions
      .filter((question) => question.scenario !== adapter || day.daysAgo > SECOND_VERSION_DAYS_AGO)
      .map((question) =>
        question.scenario === adapter ? { ...question, resolution: "saved" as const } : question,
      );
    for (const pinned of DEMO_PINNED_QUESTIONS) {
      if (pinned.daysAgo !== day.daysAgo) continue;
      const { reason, language, hour, resolution } = pinned;
      day.questions.push({ scenario: scenarioOf(reason), language, hour, resolution });
    }
  }
}

async function addQuestions(
  tx: Tx,
  input: {
    workspaceId: string;
    propertyId: string;
    date: string;
    offset: string;
    now: Date;
    ownerId: string;
    questions: readonly PlannedQuestion[];
    /** The guide item a saved answer went into. */
    answeredIn: { itemId: string; sectionId: string } | null;
    resolvedAt: Date;
  },
): Promise<void> {
  const { workspaceId, propertyId } = input;
  for (const [index, planned] of input.questions.entries()) {
    const scenario = DEMO_QUESTIONS[planned.scenario]!;
    let askedAt = localInstant(input.date, planned.hour, (index * 13) % 60, input.offset);
    if (askedAt.getTime() > input.now.getTime() - 60_000) {
      askedAt = new Date(input.now.getTime() - (index + 2) * 9 * 60_000);
    }
    const repliedAt = new Date(askedAt.getTime() + 40_000);
    const held = scenario.decision === "held";
    const [row] = await tx
      .insert(conversation)
      .values({
        workspaceId,
        propertyId,
        cookieHash: cookieHash(),
        language: planned.language,
        status: held ? "needs_host" : "open",
        needsHostReason: held
          ? (scenario.reason as (typeof conversation.$inferInsert)["needsHostReason"])
          : null,
        lastMessageAt: repliedAt,
      })
      .returning({ id: conversation.id });
    const conversationId = row!.id;
    const [guestMessage, reply] = await tx
      .insert(chatMessage)
      .values([
        {
          workspaceId,
          conversationId,
          seq: 1,
          author: "guest" as const,
          body: scenario.question[planned.language],
          createdAt: askedAt,
        },
        {
          workspaceId,
          conversationId,
          seq: 2,
          author: "assistant" as const,
          kind:
            scenario.reason === "emergency"
              ? ("emergency" as const)
              : held
                ? ("holding" as const)
                : ("text" as const),
          body: scenario.reply[planned.language],
          createdAt: repliedAt,
        },
      ])
      .returning({ id: chatMessage.id });
    const answered = !held;
    const [trace] = await tx
      .insert(agentTrace)
      .values({
        workspaceId,
        conversationId,
        guestMessageId: guestMessage!.id,
        replyMessageId: answered ? reply!.id : null,
        classification: { topic: scenario.topic },
        decision: scenario.decision,
        reason: scenario.reason as (typeof agentTrace.$inferInsert)["reason"],
        answerKind: answered ? "grounded" : null,
        model: "demo",
        costUsdMicros: held ? 0 : 41_000,
        createdAt: repliedAt,
      })
      .returning({ id: agentTrace.id });
    if (!planned.resolution) continue;
    const saved = planned.resolution === "saved";
    await tx.insert(questionResolution).values({
      traceId: trace!.id,
      workspaceId,
      outcome: planned.resolution,
      ...(saved ? { ...input.answeredIn, published: true } : {}),
      resolvedBy: input.ownerId,
      resolvedAt: input.resolvedAt,
    });
  }
}
