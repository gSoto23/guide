import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import {
  adminAction,
  agentTrace,
  assistantInstructionVersion,
  assistantSettings,
  blockSnapshotItems,
  businessAccess,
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
  propertyPlanChange,
  questionResolution,
  restrictedValue,
  serviceRequest,
  serviceRequestDaily,
  sharedBlock,
  workspaceContact,
  stay,
  stayLink,
  user,
  workspace,
  zone,
  type Database,
} from "@guidesk/db";
import {
  buildSnapshot,
  checkRequest,
  COSTA_RICA_TIME_ZONE,
  encodePropertyLinkId,
  encodeStayToken,
  SNAPSHOT_SCHEMA,
  STAY_TOKEN_BYTES,
  textHash,
  type DraftSection,
  type Plan,
  type SegDocument,
  type SharedBlockSnapshot,
} from "@guidesk/domain";
import type { IntegrationSettings, ObjectStoragePort } from "@guidesk/integrations";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import {
  SEED_ASSISTANT_INSTRUCTIONS,
  SEED_GUEST_NAMES,
  SEED_PHONE,
  SEED_PINNED_QUESTIONS,
  SEED_PROPERTIES,
  SEED_QUESTIONS,
  SEED_BLOCK_PHOTOS,
  SEED_SHARED_BLOCK,
  type SeedBlock,
  type SeedItem,
  type SeedLanguage,
  type SeedProperty,
} from "./content.js";
import { publishBlockDraft } from "../guides/block-drafts.js";
import {
  queueInvoicePhotos,
  seedPendingValidations,
  seedPurchases,
  seedRedemption,
  seedStayCodes,
  type PhotoQueue,
} from "./benefits-history.js";
import { seedCard, seedSyntheticAccounts, syntheticAccountsExist } from "./accounts-history.js";
import { simulatorAddress } from "./addresses.js";
import { aiReplies, planHistory, type PlannedQuestion, type PropertyHistory } from "./history.js";
import { seedBookings } from "./bookings-history.js";
import { seedAudit } from "./audit-history.js";
import { seedPaidPayout, seedStatements } from "./money.js";
import { seedNetwork, settleNetwork } from "./network.js";
import {
  addNetworkPhotos,
  guideFiles,
  guidePhotos,
  queueSeedPhotos,
  type SeedPhotos,
} from "./photos.js";

/**
 * The seed command (spec 039 US2, from feature 014 US3 and spec 031b): one transaction that fills
 * a test stage from synthetic content for a host and a business email, encrypting the door codes
 * and stay links with the vault like the product does. A missing account is created verified, with
 * no password and no workspace; staff's part is done as the master administrator (R4). It never
 * calls the AI model or a notification channel, and it never returns or logs a code, a stay link or
 * an email. It also makes the stage's public example (design D5): a second workspace of the host's
 * with one house and the stay whose link the public home opens; and five synthetic host accounts
 * (review finding 23) for the states of «Pagos» and «Cuentas» that never touch those two.
 */
export type SeedErrorCode =
  | "production_refused"
  | "unverified_account"
  | "deleted_account"
  | "no_master"
  | "same_account"
  | "host_busy"
  | "business_busy"
  | "already_seeded"
  | "payments_not_simulated";

/** The two emails the seed takes; messages name the role, never the address. */
type SeedRole = "host" | "business";

export class SeedError extends Error {
  constructor(
    readonly code: SeedErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** AC-SEC-001: never on the production stage, or on a deployed stage that doesn't say which. */
export function assertSeedAllowed(env: { NODE_ENV?: string; STAGE?: string }): void {
  if (env.STAGE === "production") {
    throw new SeedError("production_refused", "The seed never runs on production.");
  }
  if (env.NODE_ENV === "production" && !env.STAGE) {
    throw new SeedError(
      "production_refused",
      "STAGE is not set on a deployed stage, so it can't be told apart from production.",
    );
  }
}

interface SeedHouse {
  name: string;
  guideUrl: string;
  plan: Plan;
  score: number;
}

export interface SeedResult {
  workspaceId: string;
  workspaceName: string;
  /** Which of the two accounts the seed made (R4); never their emails. */
  created: Record<SeedRole, boolean>;
  properties: SeedHouse[];
  /** Spec 039 (design D5): the public example's own workspace and house; never its stay link. */
  example: { workspaceId: string; workspaceName: string; property: SeedHouse };
  counts: {
    stays: number;
    businesses: number;
    purchases: number;
    purchasesWithoutPhoto: number;
    bookings: number;
    /** The synthetic host accounts (review finding 23). */
    syntheticAccounts: number;
  };
}

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface SeedDeps {
  db: Database;
  vault: Vault;
  /** The uploads bucket: the seed's files go there like a host's or a cashier's (spec 031b R5). */
  storage: Pick<ObjectStoragePort, "put">;
  /** Queues each file's processing once the seed is committed. */
  jobs: PhotoQueue;
  /** The product's own guide score (spec 039 FR-017), read inside the seed's transaction. */
  score: (tx: Tx, workspaceId: string, propertyId: string) => Promise<number>;
  /**
   * The stage's payment provider (`PAYMENTS_MODE`, as the API and the worker read it). The public
   * example gets a card from the simulated one, so the seed runs only where that is the provider.
   */
  paymentsMode: IntegrationSettings["payments"]["mode"];
}

export interface SeedInput {
  /** Created if missing (R4); the seed grants neither one a staff role. */
  hostEmail: string;
  businessEmail: string;
  guideUrl: string;
  now?: Date;
  /** Tests only: fails after the first inserts, to prove the run is all or nothing. */
  failAfterWorkspace?: boolean;
}

const DAY_MS = 86_400_000;
/** The one zone of the seed before review finding 24: a stage that has it was seeded already. */
const LEGACY_SEED_ZONE = { slug: "prueba", prefix: "PRU" } as const;
const CHANNELS = ["Airbnb", "Booking.com", "Vrbo", "Directo"] as const;
const LANGUAGES: readonly SeedLanguage[] = ["es", "en"];
const SEED_NAME = "Casas de prueba";
/** The workspace and its houses were made this many days before the run. */
const CREATED_DAYS_AGO = 75;
/**
 * Spec 039 FR-014: each house's plan from the day it was made, then staff's changes, oldest first.
 * The houses were added in order, so the first two were Free and the third the workspace's plan for
 * extra houses (Pro). The account ends with one house on each plan: Casa Prueba Completa, the house
 * the founder tests most, on Business, and Loft Escazú on Free.
 */
const PLAN_HISTORY: Record<SeedProperty["key"], readonly { daysAgo: number; plan: Plan }[]> = {
  brisa: [
    { daysAgo: CREATED_DAYS_AGO, plan: "free" },
    { daysAgo: 40, plan: "pro" },
  ],
  loft: [{ daysAgo: CREATED_DAYS_AGO, plan: "free" }],
  completa: [
    { daysAgo: CREATED_DAYS_AGO, plan: "pro" },
    { daysAgo: 20, plan: "business" },
  ],
};
const planOf = (key: SeedProperty["key"]): Plan => PLAN_HISTORY[key].at(-1)!.plan;
const nameOf = (key: SeedProperty["key"]): string =>
  SEED_PROPERTIES.find((content) => content.key === key)!.name;

/** A house's plans over time, oldest first, as staff's changes in the admin log name it. */
interface PlannedHouse {
  name: string;
  history: readonly { daysAgo: number; plan: Plan }[];
}
const SEED_PLANS: readonly PlannedHouse[] = SEED_PROPERTIES.map((content) => ({
  name: content.name,
  history: PLAN_HISTORY[content.key],
}));

/**
 * Spec 039 (design D5 §2, the auditor's condition (a)): the public example lives in a workspace of
 * its own, so its monthly AI replies are its own plan's. Its house is Casa Prueba Completa's guide
 * under another name, with locked values that are plainly not real (condition 4), moved by staff
 * to Business (200 replies a month) the day after it was made.
 */
const EXAMPLE_NAME = "Guía de ejemplo";
const EXAMPLE_HOUSE = "Casa de ejemplo";
const EXAMPLE_GUEST = "Huésped de ejemplo";
const EXAMPLE_PLANS: PlannedHouse = {
  name: EXAMPLE_HOUSE,
  history: [
    { daysAgo: CREATED_DAYS_AGO, plan: "free" },
    { daysAgo: CREATED_DAYS_AGO - 1, plan: "business" },
  ],
};
/** Its one stay: in progress for a month before the run, and for a year after. */
const EXAMPLE_STAY_DAYS = { before: 30, after: 365 } as const;

/** Casa Prueba Completa's content as the example house, with fake locked values. */
function exampleContent(): SeedProperty {
  const completa = SEED_PROPERTIES.find((content) => content.key === "completa")!;
  const renamed = JSON.parse(
    JSON.stringify(completa)
      .replaceAll(completa.name, EXAMPLE_HOUSE)
      .replaceAll(completa.wifiNetwork, "GuiaDeEjemplo"),
  ) as SeedProperty;
  return { ...renamed, doorCode: "0000", wifiShown: "guia-de-ejemplo" };
}
/** Each house's current and upcoming guests. */
const STAY_GUESTS: Record<SeedProperty["key"], readonly [string, string]> = {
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
/** Spec 037: Casa Prueba Completa's oldest stays end its requests in the ways no draw gives. */
const OTHER_REQUESTS: readonly StayRequest[] = [
  { extra: 1, status: "cancelled" },
  { extra: 0, status: "host_cancelled" },
  { extra: 1, status: "expired" },
];
/**
 * Drawing 17 («Por aprobar»): what each house's current guest asked for and waits on, a different
 * extra, day and message in each house. `inDays` is the day asked for, from today; an extra on the
 * stay's own dates (late checkout) takes the stay's.
 */
const WAITING_REQUESTS: Record<
  SeedProperty["key"],
  { extra: string; inDays: number | null; quantity: number; note: string; hoursAgo: number }
> = {
  brisa: {
    extra: "Surfboard rental",
    inDays: 3,
    quantity: 2,
    note: "Salimos ese día a las 11. ¿Podemos surfear temprano y dejar las tablas antes de irnos?",
    hoursAgo: 3,
  },
  loft: {
    extra: "Extra cleaning",
    inDays: 2,
    quantity: 1,
    note: "Por la mañana, si es posible.",
    hoursAgo: 2,
  },
  completa: {
    extra: "Late checkout",
    inDays: null,
    quantity: 1,
    note: "Nuestro vuelo sale en la noche. ¿Podemos dejar la casa a la 1?",
    hoursAgo: 1,
  },
};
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

/**
 * A block of content as a segment document; `{door}` becomes the locked code. The Wi-Fi network
 * and password are the block's copy rows, from the house data, so no text repeats them.
 */
function toDocument(blocks: readonly SeedBlock[], fields: Record<string, string>): SegDocument {
  const inline = (text: string) =>
    text
      .split(/(\{door\})/)
      .filter((part) => part !== "")
      .map((part) => {
        const field = part === "{door}" ? fields.door : null;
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

function plainLength(blocks: readonly SeedBlock[]): number {
  return blocks
    .flatMap((block) => (typeof block === "string" ? [block] : block.list))
    .reduce((sum, text) => sum + text.length, 0);
}

/** The names a created account gets; the person can change theirs after signing in. */
const CREATED_NAMES: Record<SeedRole, string> = {
  host: "Anfitrión de prueba",
  business: "Comercio de prueba",
};

/**
 * The account an email belongs to, created when missing (R4): verified, with no password, no
 * workspace and no staff role, as if its owner had signed in once with an emailed code but without
 * the host workspace a sign-up makes. An existing account must be verified and not being deleted.
 */
async function ensureAccount(
  tx: Tx,
  role: SeedRole,
  email: string,
  now: Date,
): Promise<{ id: string; created: boolean }> {
  const [row] = await tx
    .select({ id: user.id, emailVerified: user.emailVerified, deletedAt: user.deletedAt })
    .from(user)
    .where(sql`lower(${user.email}) = ${email}`);
  if (row) {
    if (!row.emailVerified) {
      throw new SeedError("unverified_account", `The ${role} account's email is not verified.`);
    }
    if (row.deletedAt) {
      throw new SeedError("deleted_account", `The ${role} account is being deleted.`);
    }
    return { id: row.id, created: false };
  }
  const id = randomBytes(24).toString("base64url");
  await tx.insert(user).values({
    id,
    name: CREATED_NAMES[role],
    email,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  return { id, created: true };
}

/** Staff's part of the seed is done as the master administrator (R4), who must exist. */
async function masterOf(tx: Tx): Promise<{ id: string }> {
  const [row] = await tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.isMaster, true), eq(user.isStaff, true)))
    .limit(1);
  if (!row) {
    throw new SeedError(
      "no_master",
      "This stage has no master administrator: set one with `staff master` first.",
    );
  }
  return row;
}

export async function seedStage(deps: SeedDeps, input: SeedInput): Promise<SeedResult> {
  // Before any write: the example's card can only come from the simulated gateway.
  if (deps.paymentsMode !== "simulated") {
    throw new SeedError(
      "payments_not_simulated",
      "This stage doesn't run the simulated payment provider (PAYMENTS_MODE=simulated): the " +
        "public example's card can only be a simulated one.",
    );
  }
  const hostEmail = input.hostEmail.trim().toLowerCase();
  const businessEmail = input.businessEmail.trim().toLowerCase();
  if (hostEmail === businessEmail) {
    throw new SeedError("same_account", "The host and business emails must be two accounts.");
  }

  const now = input.now ?? new Date();
  const createdAt = new Date(now.getTime() - CREATED_DAYS_AGO * DAY_MS);
  const guideUrl = input.guideUrl.replace(/\/$/, "");
  const invoicePhotoIds: string[] = [];
  const photos: SeedPhotos = { media: [], network: [] };

  const result = await deps.db.transaction(async (tx) => {
    const staff = await masterOf(tx);
    const host = await ensureAccount(tx, "host", hostEmail, now);
    const seller = await ensureAccount(tx, "business", businessEmail, now);
    if (host.id === staff.id || seller.id === staff.id) {
      throw new SeedError(
        "same_account",
        "The host and business accounts can't be the master administrator's.",
      );
    }
    // FR-012: test data never mixes with other data, and one seed per stage.
    const [member] = await tx
      .select({ id: membership.workspaceId })
      .from(membership)
      .where(eq(membership.userId, host.id))
      .limit(1);
    if (member) {
      throw new SeedError(
        "host_busy",
        "The host account already belongs to a workspace: run the reset first, or use another account.",
      );
    }
    const [access] = await tx
      .select({ id: businessAccess.id })
      .from(businessAccess)
      .where(and(eq(businessAccess.email, businessEmail), ne(businessAccess.status, "removed")))
      .limit(1);
    if (access) {
      throw new SeedError(
        "business_busy",
        "The business email already has access to a business: run the reset first, or use another.",
      );
    }
    // A synthetic account, or the zone of a seed made before them (spec 039's «Zona de prueba»).
    const [earlier] = await tx
      .select({ id: zone.id })
      .from(zone)
      .where(or(eq(zone.slug, LEGACY_SEED_ZONE.slug), eq(zone.codePrefix, LEGACY_SEED_ZONE.prefix)))
      .limit(1);
    if (earlier || (await syntheticAccountsExist(tx))) {
      throw new SeedError(
        "already_seeded",
        "This stage already has the seed's data: run the reset first.",
      );
    }

    const store = createDataKeyStore(tx);
    const workspaceId = randomUUID();
    const lastPlanChange = planChanges(SEED_PLANS, now).at(-1)!;
    await tx.insert(workspace).values({
      id: workspaceId,
      name: SEED_NAME,
      createdBy: host.id,
      // Spec 034a: houses added after the two Free ones are Pro.
      extraPropertyPlan: "pro",
      planChangedAt: lastPlanChange.at,
      planNote: lastPlanChange.note,
      createdAt,
    });
    await tx.insert(membership).values({ workspaceId, userId: host.id, role: "owner" });
    if (input.failAfterWorkspace) throw new Error("forced failure (test)");

    // The workspace's assistant settings: the defaults (casual tone, every member notified) and the
    // host's own instructions.
    const [instructions] = await tx
      .insert(assistantInstructionVersion)
      .values({ workspaceId, text: SEED_ASSISTANT_INSTRUCTIONS, createdBy: host.id, createdAt })
      .returning({ id: assistantInstructionVersion.id });
    await tx.insert(assistantSettings).values({
      workspaceId,
      instructionVersionId: instructions!.id,
      updatedBy: host.id,
    });
    // Spec 026 FR-024: requests reach the host by WhatsApp; a number nobody has, and a mailbox
    // simulator address.
    await tx.insert(workspaceContact).values({
      workspaceId,
      whatsappNumber: SEED_PHONE,
      whatsappEnabled: true,
      email: simulatorAddress("pedidos"),
      emailEnabled: false,
      updatedBy: host.id,
    });

    // Spec 031b: the network first, so the houses fall in its zones and their codes get their
    // prefixes (Santa Teresa's; the loft, outside both, the country's).
    const network = await seedNetwork(tx, { businessEmail, staffUserId: staff.id, now });
    await addNetworkPhotos(tx, deps.storage, photos, { network, staffUserId: staff.id });
    const owner = { workspaceId, ownerId: host.id };
    const photo = guidePhotos(tx, deps.storage, photos, owner);
    const file = guideFiles(tx, deps.storage, photos, owner);

    const built: { propertyId: string; key: SeedProperty["key"]; publicId: string }[] = [];
    // The houses near the network's businesses. Casa Prueba Completa keeps no purchase history, only
    // today's purchase and redemption on its current stay (spec 037 FR-004).
    const houses: { id: string; key: "brisa" | "loft" }[] = [];
    let currentStayId = "";
    const currentStays = new Map<SeedProperty["key"], string>();
    let stayCount = 0;

    // Spec 031b FR-010: «Parqueo y transporte», published before the houses that inherit it.
    const shared = await seedSharedBlock(tx, { workspaceId, ownerId: host.id, createdAt });
    for (const content of SEED_PROPERTIES) {
      const house = await buildProperty(tx, store, deps.vault, {
        content,
        workspaceId,
        ownerId: host.id,
        now,
        createdAt,
        shared: { block: shared, inherits: SEED_SHARED_BLOCK.houses.includes(content.key) },
        photo,
        file,
        plan: planOf(content.key),
      });
      stayCount += house.stays;
      currentStays.set(content.key, house.currentStayId);
      if (content.key === "completa") currentStayId = house.currentStayId;
      else houses.push({ id: house.propertyId, key: content.key });
      built.push({ propertyId: house.propertyId, key: content.key, publicId: house.publicId });
    }
    await seedPlans(tx, {
      workspaceId,
      houses: built.map((house) => ({
        propertyId: house.propertyId,
        ...SEED_PLANS.find((entry) => entry.name === nameOf(house.key))!,
      })),
      now,
      staffUserId: staff.id,
      extraPropertyPlan: "pro",
    });
    await seedStayCodes(tx, workspaceId);

    // Spec 031b US2: purchases over four months, their statements and the paid payout.
    const history = await seedPurchases(tx, {
      workspaceId,
      ownerId: host.id,
      businessUserId: seller.id,
      now,
      network,
      properties: houses,
      currentStayId,
      ownedStayId: currentStays.get("brisa")!,
      storage: deps.storage,
    });
    await seedRedemption(tx, { workspaceId, network, stayId: currentStayId });
    stayCount += history.addedStays;
    const bookings = await seedBookings(tx, {
      workspaceId,
      businessUserId: seller.id,
      now,
      network,
      properties: houses,
    });
    // Review finding 23: the synthetic accounts' shares, cards, charges and replies; their
    // purchases share the businesses' statements with the host's.
    const synthetic = await seedSyntheticAccounts(tx, deps.vault, {
      network,
      now,
      staffUserId: staff.id,
      storage: deps.storage,
    });
    await seedStatements(tx, {
      purchases: [...history.purchases, ...synthetic.purchases],
      network,
      now,
      staffUserId: staff.id,
    });
    await seedPaidPayout(tx, deps.vault, {
      workspaceId,
      history,
      ownerId: host.id,
      staffUserId: staff.id,
    });
    await seedAudit(tx, {
      workspaceId,
      network,
      history,
      properties: houses,
      now,
      staffUserId: staff.id,
    });
    await seedPendingValidations(tx, {
      workspaceId,
      network,
      stayIds: [currentStays.get("loft")!, currentStayId],
      now,
    });
    await settleNetwork(tx, { network, staffUserId: staff.id, now });
    invoicePhotoIds.push(
      ...[...history.purchases, ...synthetic.purchases].flatMap(
        (item) => item.invoicePhotoId ?? [],
      ),
    );

    // Spec 039 (design D5): the public example, in a workspace of its own.
    const example = await seedExample(tx, deps, {
      store,
      photos,
      ownerId: host.id,
      staffUserId: staff.id,
      now,
      createdAt,
    });

    // FR-017: the score the product computes, as the guide screen stores it. The locked fields are
    // read through the view that shows them to a member only, so the host's context is set for each
    // workspace's scores and cleared after.
    const scored = async (inWorkspace: string, propertyId: string) => {
      await tx.execute(
        sql`SELECT set_config('app.user_id', ${host.id}, true),
          set_config('app.workspace_id', ${inWorkspace}, true),
          set_config('app.workspace_role', COALESCE(app_membership_role(${inWorkspace}::uuid, ${host.id}), ''), true)`,
      );
      const score = await deps.score(tx, inWorkspace, propertyId);
      await tx.update(guide).set({ completeness: score }).where(eq(guide.propertyId, propertyId));
      return score;
    };
    const properties: SeedResult["properties"] = [];
    for (const house of built) {
      properties.push({
        name: nameOf(house.key),
        guideUrl: `${guideUrl}/g/${house.publicId}`,
        plan: planOf(house.key),
        score: await scored(workspaceId, house.propertyId),
      });
    }
    const exampleHouse: SeedHouse = {
      name: EXAMPLE_HOUSE,
      guideUrl: `${guideUrl}/g/${example.publicId}`,
      plan: EXAMPLE_PLANS.history.at(-1)!.plan,
      score: await scored(example.workspaceId, example.propertyId),
    };
    await tx.execute(
      sql`SELECT set_config('app.user_id', '', true), set_config('app.workspace_id', '', true),
        set_config('app.workspace_role', '', true)`,
    );

    return {
      workspaceId,
      workspaceName: SEED_NAME,
      created: { host: host.created, business: seller.created },
      properties,
      example: {
        workspaceId: example.workspaceId,
        workspaceName: EXAMPLE_NAME,
        property: exampleHouse,
      },
      counts: {
        stays: stayCount,
        businesses: network.businesses.length,
        purchases: history.purchases.length,
        purchasesWithoutPhoto: history.purchases.filter((item) => !item.invoicePhotoId).length,
        bookings: Object.values(bookings).reduce((sum, n) => sum + n, 0) + history.bookings,
        syntheticAccounts: synthetic.workspaceIds.length,
      },
    };
  });
  // After the commit, as for a host's or a cashier's file: the worker scans and processes each one.
  await queueInvoicePhotos(deps.db, deps.jobs, invoicePhotoIds);
  await queueSeedPhotos(deps.db, deps.jobs, photos);
  return result;
}

/** Staff's changes in the houses' plan histories, oldest first, at 10:00 Costa Rica time. */
function planChanges<T extends PlannedHouse>(houses: readonly T[], now: Date) {
  const offset = zoneOffset(now, COSTA_RICA_TIME_ZONE);
  return houses
    .flatMap((house) =>
      house.history.slice(1).map((entry, index) => ({
        house,
        before: house.history[index]!.plan,
        plan: entry.plan,
        at: localInstant(localDate(now, COSTA_RICA_TIME_ZONE, -entry.daysAgo), 10, 0, offset),
        note: `${house.name} pasa a ${PLAN_LABELS[entry.plan]}.`,
      })),
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

const PLAN_LABELS: Record<Plan, string> = { free: "Free", pro: "Pro", business: "Business" };

/**
 * Spec 039 FR-014: the days each house spent on each plan, which the monthly bill reads (spec 034b
 * research R5), in place of the one row the house's insert recorded for today, and staff's changes
 * in the admin log as A7 records them.
 */
async function seedPlans(
  tx: Tx,
  input: {
    workspaceId: string;
    houses: (PlannedHouse & { propertyId: string })[];
    now: Date;
    staffUserId: string;
    /** The workspace's plan for houses after its two Free ones, as the admin log shows it. */
    extraPropertyPlan: "pro" | null;
  },
): Promise<void> {
  const { workspaceId, now } = input;
  await tx.delete(propertyPlanChange).where(eq(propertyPlanChange.workspaceId, workspaceId));
  await tx.insert(propertyPlanChange).values(
    input.houses.flatMap((house) =>
      house.history.map((entry) => ({
        propertyId: house.propertyId,
        workspaceId,
        day: localDate(now, COSTA_RICA_TIME_ZONE, -entry.daysAgo),
        plan: entry.plan,
        activeAfter: true,
      })),
    ),
  );
  const settings = {
    aiReplies: null,
    proPriceCents: null,
    businessPriceCents: null,
    extraPropertyPlan: input.extraPropertyPlan,
  };
  for (const change of planChanges(input.houses, now)) {
    await tx.insert(adminAction).values({
      staffUserId: input.staffUserId,
      action: "account.plan_changed",
      targetKind: "workspace",
      targetId: workspaceId,
      before: { plans: { [change.house.propertyId]: change.before }, ...settings },
      after: { plans: { [change.house.propertyId]: change.plan }, ...settings, note: change.note },
      createdAt: change.at,
    });
  }
}

type Store = ReturnType<typeof createDataKeyStore>;

/** An item's Spanish source and reviewed English texts; returns the documents written. */
async function writeItemTexts(
  tx: Tx,
  workspaceId: string,
  itemId: string,
  entry: SeedItem,
  fields: Record<string, string>,
): Promise<Record<SeedLanguage, SegDocument>> {
  const docs = Object.fromEntries(
    LANGUAGES.map((language) => [language, toDocument(entry.texts[language], fields)]),
  ) as Record<SeedLanguage, SegDocument>;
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
      sectionKind: SEED_SHARED_BLOCK.sectionKind,
      name: SEED_SHARED_BLOCK.name,
      allProperties: false,
      createdBy: ownerId,
      createdAt,
    })
    .returning({ id: sharedBlock.id, revision: sharedBlock.revision });
  for (const [position, entry] of SEED_SHARED_BLOCK.items.entries()) {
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
    sectionKind: SEED_SHARED_BLOCK.sectionKind,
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
    content: SeedProperty;
    workspaceId: string;
    ownerId: string;
    now: Date;
    createdAt: Date;
    /** The workspace's shared block, and whether this house inherits it. */
    shared: { block: SharedBlockSnapshot; inherits: boolean };
    /** Stores a guide photo once for the workspace and returns its media (spec 031b US5). */
    photo: (file: string) => Promise<string>;
    /** Stores the drawn video or PDF once for the workspace (spec 039 FR-013). */
    file: (kind: "video" | "document") => Promise<string>;
    /** The house's plan now, the last of its history. */
    plan: Plan;
    /** Spec 039 (design D5): the public example house has no history, only the example stay. */
    example?: boolean;
  },
): Promise<{ publicId: string; propertyId: string; currentStayId: string; stays: number }> {
  const { content, workspaceId, ownerId, now, createdAt, shared, photo, file } = input;
  const offset = zoneOffset(now, content.timeZone);
  const day = (offsetDays: number) => localDate(now, content.timeZone, offsetDays);

  const [created] = await tx
    .insert(property)
    .values({
      workspaceId,
      plan: input.plan,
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
      healthCenterPhone: SEED_PHONE,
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
  /** The items in the draft only (spec 039 FR-013), which no version has. */
  const draftOnly = new Set<string>();
  const editedAt = new Date(now.getTime() - 2 * DAY_MS);
  const draft: DraftSection[] = [];
  for (const section of sections) {
    const kind = section.kind as keyof SeedProperty["sections"];
    const blockPhoto = SEED_BLOCK_PHOTOS[kind];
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
      const itemKind =
        entry.file ?? (entry.recommendation ? "recommendation" : entry.step ? "step" : "text");
      const common = {
        id: itemId,
        kind: itemKind,
        position: 10 + index,
        source: "host",
        sourceLanguage: "es",
        topics: entry.topics ?? [],
        mediaId: entry.file
          ? await file(entry.file)
          : entry.step?.photo
            ? await photo(entry.step.photo)
            : null,
        recommendation: entry.recommendation ?? null,
      } as const;
      await tx.insert(guideItem).values({
        ...common,
        workspaceId,
        sectionId: section.id,
        reviewedAt: entry.unpublished ? editedAt : entry.addedLater ? secondVersionAt : reviewedAt,
        reviewedBy: ownerId,
      });
      // A local tip is its name, address and category, with no text of its own.
      const docs = entry.recommendation
        ? null
        : await writeItemTexts(tx, workspaceId, itemId, entry, { door: doorId });
      if (entry.addedLater) later.set(itemId, section.id);
      if (entry.unpublished) draftOnly.add(itemId);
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
        items: section.items.filter(
          (item) => !entry.without.has(item.id) && !draftOnly.has(item.id),
        ),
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
      hasUnpublishedChanges: draftOnly.size > 0,
      draftState: "ready",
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
    .returning();

  if (input.example) {
    const exampleId = await addExampleStay(tx, store, vault, {
      workspaceId,
      propertyId,
      ownerId,
      day,
    });
    return { publicId, propertyId, currentStayId: exampleId, stays: 1 };
  }

  const plan = planHistory({
    seed: `${workspaceId}:${content.key}`,
    today: now,
    questionsPerDay: content.questionsPerDay,
    guestNames: SEED_GUEST_NAMES,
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
          channelOf(index) === "Airbnb" ? `HMSEED${String(index + 1).padStart(4, "0")}` : null,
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
  // Casa Prueba Completa also gets one for its last ended stay, so staging can open an ended stay's page.
  const ended = stays
    .map((entry, index) => ({ checkout: entry.checkout, index }))
    .filter((entry, index) => stays[index]!.role === "past" && entry.checkout <= day(0))
    .sort((a, b) => b.checkout.localeCompare(a.checkout))[0];
  const linked = [currentStayId, idOf("upcoming")];
  if (content.key === "completa" && ended) linked.push(stayRows[ended.index]!.id);
  for (const stayId of linked) {
    await sealStayLink(tx, store, vault, { workspaceId, propertyId, stayId, ownerId });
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
  // The current guest's request, checked by the product's own rules when it was made, so its date,
  // expiry and status are the ones the guest's form would store (`checkRequest`).
  const waiting = WAITING_REQUESTS[content.key];
  const waitingSince = new Date(now.getTime() - waiting.hoursAgo * 3_600_000);
  const asked = extras.find((row) => row.name.en === waiting.extra)!;
  const current = stays.find((entry) => entry.role === "current")!;
  const checked = checkRequest(
    asked,
    {
      date: waiting.inDays === null ? null : day(waiting.inDays),
      time: null,
      quantity: waiting.quantity,
    },
    {
      stay: { checkInDate: current.checkIn, checkoutDate: current.checkout },
      timeZone: content.timeZone,
      now: waitingSince,
      usedQuantity: 0,
      otherStays: stays
        .filter((entry) => entry !== current && entry.checkout >= current.checkIn)
        .map((entry) => ({ checkInDate: entry.checkIn, checkoutDate: entry.checkout })),
    },
  );
  if (!checked.ok || checked.status !== "waiting") {
    throw new Error(`The seeded request at ${content.name} breaks its extra's rules.`);
  }
  requestRows.push({
    workspaceId,
    propertyId,
    stayId: currentStayId,
    extraId: asked.id,
    extraName: asked.name,
    sourceLanguage: asked.sourceLanguage,
    price: asked.price,
    currency: asked.currency,
    requestedDate: checked.date,
    requestedTime: checked.time,
    quantity: waiting.quantity,
    status: "waiting",
    note: waiting.note,
    // The workspace's contact takes WhatsApp only (its email is off).
    channel: "whatsapp",
    expiresAt: checked.expiresAt,
    createdAt: waitingSince,
    notifiedAt: waitingSince,
  });
  count(localDate(waitingSince, content.timeZone, 0), "waiting");
  // Review finding 23 (drawing 17, «Ya aprobados, por cumplir»): the next guest's airport pickup,
  // asked and approved yesterday, for the day they arrive.
  const pickup = 0;
  const askedAt = new Date(now.getTime() - DAY_MS);
  requestRows.push({
    workspaceId,
    propertyId,
    stayId: idOf("upcoming"),
    extraId: extras[pickup]!.id,
    extraName: content.extras[pickup]!.name,
    sourceLanguage: "es",
    price: content.extras[pickup]!.price,
    currency: "USD",
    requestedDate: day(10),
    requestedTime: content.extras[pickup]!.needsTime ? "14:00" : null,
    status: "confirmed",
    channel: "email",
    answeredBy: ownerId,
    answeredAt: new Date(askedAt.getTime() + 2 * 3_600_000),
    expiresAt: new Date(askedAt.getTime() + DAY_MS),
    createdAt: askedAt,
    notifiedAt: askedAt,
  });
  count(day(-1), "waiting");
  count(day(-1), "confirmed");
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
 * A stay's link: the token is generated, hashed, and encrypted here, then dropped; staff copy the
 * link from the portal (FR-028, AC-SEC-003).
 */
async function sealStayLink(
  tx: Tx,
  store: Store,
  vault: Vault,
  input: { workspaceId: string; propertyId: string; stayId: string; ownerId: string },
): Promise<void> {
  const { workspaceId, propertyId, stayId, ownerId } = input;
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

/**
 * Spec 039 (design D5 §2): the stage's public example stay, added by hand, with its link made like
 * any stay's and never printed: the coordinator copies it from the portal into the stage setting
 * the home reads. Only the owner connection the seed runs on may mark it (migration 0073).
 */
async function addExampleStay(
  tx: Tx,
  store: Store,
  vault: Vault,
  input: {
    workspaceId: string;
    propertyId: string;
    ownerId: string;
    day: (offsetDays: number) => string;
  },
): Promise<string> {
  const { workspaceId, propertyId, ownerId, day } = input;
  const [row] = await tx
    .insert(stay)
    .values({
      workspaceId,
      propertyId,
      source: "manual",
      checkInDate: day(-EXAMPLE_STAY_DAYS.before),
      checkoutDate: day(EXAMPLE_STAY_DAYS.after),
      channel: "Directo",
      guestCount: 2,
      guestName: EXAMPLE_GUEST,
      guestDetailsSource: "host",
      createdBy: ownerId,
      publicExample: true,
    })
    .returning({ id: stay.id });
  await sealStayLink(tx, store, vault, { workspaceId, propertyId, stayId: row!.id, ownerId });
  return row!.id;
}

/**
 * Spec 039 (design D5, the auditor's conditions (a) and 4): the public example's workspace, the
 * host's alone, with one house on Business, its stay and the stay's Benefits code. The house is in
 * the seed zone, so its guide shows the network's businesses.
 */
async function seedExample(
  tx: Tx,
  deps: Pick<SeedDeps, "storage" | "vault">,
  input: {
    store: Store;
    photos: SeedPhotos;
    ownerId: string;
    staffUserId: string;
    now: Date;
    createdAt: Date;
  },
): Promise<{ workspaceId: string; propertyId: string; publicId: string }> {
  const { ownerId, now, createdAt } = input;
  const workspaceId = randomUUID();
  const lastChange = planChanges([EXAMPLE_PLANS], now).at(-1)!;
  await tx.insert(workspace).values({
    id: workspaceId,
    name: EXAMPLE_NAME,
    createdBy: ownerId,
    planChangedAt: lastChange.at,
    planNote: lastChange.note,
    createdAt,
  });
  await tx.insert(membership).values({ workspaceId, userId: ownerId, role: "owner" });
  // The simulated gateway's approved card: a billing start month on the stage can't fail the
  // example's charge and lower its replies from the 200 ceiling, which a card doesn't raise.
  await seedCard(tx, deps.vault, {
    workspaceId,
    ownerId,
    card: "approved",
    email: simulatorAddress("tarjeta"),
  });
  await tx.insert(assistantSettings).values({ workspaceId, updatedBy: ownerId });
  await tx.insert(workspaceContact).values({
    workspaceId,
    whatsappNumber: SEED_PHONE,
    whatsappEnabled: true,
    email: simulatorAddress("ejemplo"),
    emailEnabled: false,
    updatedBy: ownerId,
  });
  const owner = { workspaceId, ownerId };
  const shared = await seedSharedBlock(tx, { workspaceId, ownerId, createdAt });
  const house = await buildProperty(tx, input.store, deps.vault, {
    content: exampleContent(),
    workspaceId,
    ownerId,
    now,
    createdAt,
    shared: { block: shared, inherits: true },
    photo: guidePhotos(tx, deps.storage, input.photos, owner),
    file: guideFiles(tx, deps.storage, input.photos, owner),
    plan: EXAMPLE_PLANS.history.at(-1)!.plan,
    example: true,
  });
  await seedPlans(tx, {
    workspaceId,
    houses: [{ propertyId: house.propertyId, ...EXAMPLE_PLANS }],
    now,
    staffUserId: input.staffUserId,
    extraPropertyPlan: null,
  });
  await seedStayCodes(tx, workspaceId);
  return { workspaceId, propertyId: house.propertyId, publicId: house.publicId };
}

/**
 * Puts `SEED_PINNED_QUESTIONS` in the house's history. The host answered the plug adapter one in the
 * guide's second version: earlier ones are saved with it, and nobody asks it unanswered again.
 */
function pinQuestions(days: PropertyHistory["days"]): void {
  const scenarioOf = (reason: string) =>
    SEED_QUESTIONS.findIndex((question) => question.reason === reason);
  const adapter = scenarioOf("not_confident");
  for (const day of days) {
    day.questions = day.questions
      .filter((question) => question.scenario !== adapter || day.daysAgo > SECOND_VERSION_DAYS_AGO)
      .map((question) =>
        question.scenario === adapter ? { ...question, resolution: "saved" as const } : question,
      );
    for (const pinned of SEED_PINNED_QUESTIONS) {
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
    const scenario = SEED_QUESTIONS[planned.scenario]!;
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
        model: "seed",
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
