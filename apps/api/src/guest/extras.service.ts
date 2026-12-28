import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gte, inArray, ne } from "drizzle-orm";
import {
  extra,
  guide,
  guideVersion,
  mediaObject,
  property,
  serviceRequest,
  stay,
  type Database,
} from "@guidesk/db";
import {
  checkRequest,
  EXTRA_LIMITS,
  localized,
  lockState,
  requestChannelUrl,
  snapshotLockedFieldIds,
  type ExtraRules,
  type GuideSnapshot,
} from "@guidesk/domain";
import type {
  GuestExtra,
  GuestExtras,
  GuestImage,
  GuestOwnServiceRequest,
  GuestServiceRequest,
  GuestServiceRequestBody,
  GuestServiceRequests,
} from "@guidesk/contracts";
import { ApiProblem } from "../common/problem.js";
import { countRequest } from "../extras/service-requests.service.js";
import { RevealService } from "../locked-fields/reveal.service.js";
import { extrasChannels } from "../workspace-contact/host-contact.js";
import { GuestContext, unavailable, type GuestTarget } from "./guest-context.js";
import { GuestSessions, type GuestDevice } from "./sessions.service.js";

type ExtraRow = typeof extra.$inferSelect;
type RequestRow = typeof serviceRequest.$inferSelect;
/** The host's enabled channels (spec 026, FR-024): a channel counts only when on and set. */
interface Channels {
  whatsapp: string | null;
  email: string | null;
}

function guestExtra(
  row: ExtraRow,
  language: "es" | "en",
  image: GuestImage | null = null,
): GuestExtra {
  const name = localized(row.name, language, row.sourceLanguage);
  const description = localized(row.description, name.language, row.sourceLanguage);
  return {
    id: row.id,
    name: name.text,
    description: description.text,
    language: name.language,
    price: row.price,
    currency: row.currency as GuestExtra["currency"],
    leadTimeHours: row.leadTimeHours,
    needsDate: row.needsDate,
    needsTime: row.needsTime,
    dateRange: row.dateRange,
    weekdays: row.weekdays,
    maxPerStay: row.maxPerStay,
    turnover: row.turnover,
    image,
  };
}

/** Feature 016: guest paths of the ready photos among extras, gated by the guide's public ID. */
async function guestImages(
  db: Database,
  publicId: string,
  ids: readonly (string | null)[],
): Promise<Map<string, GuestImage>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const images = new Map<string, GuestImage>();
  if (wanted.length === 0) return images;
  const rows = await db
    .select({
      id: mediaObject.id,
      width: mediaObject.width,
      height: mediaObject.height,
      variants: mediaObject.variants,
    })
    .from(mediaObject)
    .where(
      and(
        inArray(mediaObject.id, wanted),
        eq(mediaObject.kind, "image"),
        eq(mediaObject.status, "ready"),
      ),
    );
  for (const row of rows) {
    const path = (variant: string) => `/api/v1/guest/media/${publicId}/${row.id}/${variant}`;
    images.set(row.id, {
      url: path("large"),
      smallUrl: row.variants.small ? path("small") : null,
      width: row.width,
      height: row.height,
    });
  }
  return images;
}

function guestRequest(row: RequestRow, language: "es" | "en"): GuestServiceRequest {
  return {
    id: row.id,
    extraId: row.extraId,
    name: localized(row.extraName, language, row.sourceLanguage).text,
    price: row.price,
    currency: row.currency as GuestServiceRequest["currency"],
    requestedDate: row.requestedDate,
    requestedTime: row.requestedTime ? row.requestedTime.slice(0, 5) : null,
    quantity: row.quantity,
    status: row.status,
    reasonCode: row.reasonCode,
    reasonText: row.reasonText,
    channel: row.channel,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Extras for guests (feature 008 US2, FR-007 to FR-014, research R3): the public list, and the stay's
 * requests, which need the stay session for that property inside its window (verified when the stay
 * requires the code). The stay always comes from the session; the name and price always come from the
 * catalog (AC-SEC-001, AC-SEC-002).
 */
@Injectable()
export class GuestExtrasService {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
    private readonly reveals: RevealService,
  ) {}

  /** The house's request channels, read in the system context (spec 032a Q6). */
  private channels(target: GuestTarget): Promise<Channels> {
    return extrasChannels(this.context.db, target.workspaceId, target.propertyId);
  }

  /**
   * The link that opens (or reopens) the prefilled message (FR-013): the house, the extra, the date,
   * the time and the note, never a code or the stay link. `codes` loads only when a note needs it.
   */
  private async channelUrl(
    row: RequestRow,
    target: GuestTarget,
    channels: Channels,
    guestName: string | null,
    language: "es" | "en",
    codes: () => Promise<string[]>,
  ): Promise<string | null> {
    if (!row.channel || !channels[row.channel]) return null;
    return requestChannelUrl(
      row.channel,
      channels,
      {
        language,
        houseName: target.propertyName,
        extraName: localized(row.extraName, language, row.sourceLanguage).text,
        date: row.requestedDate,
        time: row.requestedTime ? row.requestedTime.slice(0, 5) : null,
        quantity: row.quantity,
        note: row.note,
        guestName,
      },
      row.note ? await codes() : [],
    );
  }

  /**
   * The values this session may reveal right now, loaded once per call and compared in memory
   * only. Audit B1: the reply says whether the note was replaced, so comparing it with any other
   * value (an alarm code, a code before the window opens) would let a guest test guesses. Outside
   * the stay window, or before a required verification, nothing is compared and the note goes as
   * typed.
   */
  private codesOnce(target: GuestTarget, device: GuestDevice): () => Promise<string[]> {
    let loaded: Promise<string[]> | null = null;
    return () => (loaded ??= this.revealable(target, device));
  }

  /** The fields `GuestReveals` would show this session now: designated or guide-referenced. */
  private async revealable(target: GuestTarget, device: GuestDevice): Promise<string[]> {
    if (lockState(device.context, new Date()).state !== "inside") return [];
    if (target.requireConfirmationCode && !device.verified) return [];
    const db = this.context.db;
    const [published] = await db
      .select({ snapshot: guideVersion.snapshot })
      .from(guide)
      .innerJoin(guideVersion, eq(guideVersion.id, guide.publishedVersionId))
      .where(eq(guide.id, target.guideId))
      .limit(1);
    const [house] = await db
      .select({
        gate: property.gateCodeFieldId,
        lockbox: property.lockboxCodeFieldId,
        wifi: property.wifiPasswordFieldId,
      })
      .from(property)
      .where(and(eq(property.id, target.propertyId), eq(property.workspaceId, target.workspaceId)))
      .limit(1);
    const ids = new Set<string>(
      published ? snapshotLockedFieldIds(published.snapshot as GuideSnapshot) : [],
    );
    for (const id of [house?.gate, house?.lockbox, house?.wifi]) if (id) ids.add(id);
    const values: string[] = [];
    for (const id of ids) {
      const value = await this.reveals.valueOf(target.workspaceId, target.propertyId, id);
      if (value) values.push(value);
    }
    return values;
  }

  /** Visible extras of a property, in order (also for the guide's `extras.visible`). */
  async visible(db: Database, target: { workspaceId: string; propertyId: string }) {
    return db
      .select()
      .from(extra)
      .where(
        and(
          eq(extra.workspaceId, target.workspaceId),
          eq(extra.propertyId, target.propertyId),
          eq(extra.visible, true),
        ),
      )
      .orderBy(asc(extra.position), asc(extra.createdAt));
  }

  /** A stay session's list only (spec 040 FR-H05): without one, the same 404 as an unknown house. */
  async list(
    publicId: string,
    lang: "es" | "en" | undefined,
    cookieHeader: string | undefined,
  ): Promise<GuestExtras> {
    const target = await this.context.byPublicId(publicId);
    if (!(await this.sessions.access(target, cookieHeader))) throw unavailable();
    const language = lang ?? target.languages[0] ?? "es";
    const rows = await this.visible(this.context.db, target);
    const images = await guestImages(
      this.context.db,
      target.publicId,
      rows.map((row) => row.mediaId),
    );
    return {
      extras: rows.map((row) =>
        guestExtra(row, language, row.mediaId ? (images.get(row.mediaId) ?? null) : null),
      ),
    };
  }

  /** Whether this device may request, and why not (FR-008). */
  private allowed(target: GuestTarget, device: GuestDevice | null): GuestServiceRequests["reason"] {
    if (!device) return "no_session";
    const state = lockState(device.context, new Date()).state;
    if (state !== "before" && state !== "inside") return "ended";
    if (target.requireConfirmationCode && !device.verified) return "verify";
    return null;
  }

  async requests(
    publicId: string,
    cookieHeader: string | undefined,
    lang: "es" | "en" | undefined,
  ): Promise<GuestServiceRequests> {
    const target = await this.context.byPublicId(publicId);
    const device = await this.sessions.ungatedDevice(target, cookieHeader);
    const reason = this.allowed(target, device);
    // Extras close with the stay window, even while the cookie still opens Benefits (ADR-0017).
    if (!device || reason === "ended") return { canRequest: false, reason, requests: [] };
    const rows = await this.context.db
      .select()
      .from(serviceRequest)
      .where(
        and(
          eq(serviceRequest.stayId, device.stayId),
          eq(serviceRequest.propertyId, target.propertyId),
        ),
      )
      .orderBy(desc(serviceRequest.createdAt))
      .limit(50);
    const language = lang ?? target.languages[0] ?? "es";
    const channels = await this.channels(target);
    const [current] = await this.context.db
      .select({ guestName: stay.guestName })
      .from(stay)
      .where(eq(stay.id, device.stayId))
      .limit(1);
    const codes = this.codesOnce(target, device);
    const requests: GuestOwnServiceRequest[] = [];
    for (const row of rows) {
      // Only a waiting request reopens its message; an answered one has nothing left to send.
      const channelUrl =
        row.status === "waiting"
          ? await this.channelUrl(
              row,
              target,
              channels,
              current?.guestName ?? null,
              language,
              codes,
            )
          : null;
      requests.push({ ...guestRequest(row, language), channelUrl });
    }
    return { canRequest: reason === null, reason, requests };
  }

  private async session(publicId: string, cookieHeader: string | undefined) {
    const target = await this.context.byPublicId(publicId);
    const device = await this.sessions.ungatedDevice(target, cookieHeader);
    const reason = this.allowed(target, device);
    if (reason === "no_session") throw new ApiProblem(401, "no_session");
    if (reason === "ended") throw new ApiProblem(409, "not_requestable");
    if (reason === "verify") throw new ApiProblem(409, "verification_required");
    return { target, device: device! };
  }

  async create(
    body: GuestServiceRequestBody,
    cookieHeader: string | undefined,
    lang: "es" | "en" | undefined,
  ): Promise<GuestOwnServiceRequest> {
    const { target, device } = await this.session(body.publicId, cookieHeader);
    const db = this.context.db;
    // Spec 026 FR-013: only a channel the host turned on and filled in.
    const channels = await this.channels(target);
    if (!channels[body.channel]) throw new ApiProblem(422, "channel_unavailable");
    const [row] = await db
      .select()
      .from(extra)
      .where(
        and(
          eq(extra.id, body.extraId),
          eq(extra.workspaceId, target.workspaceId),
          eq(extra.propertyId, target.propertyId),
          eq(extra.visible, true),
        ),
      )
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    const [current] = await db.select().from(stay).where(eq(stay.id, device.stayId)).limit(1);
    if (!current || current.status !== "active") throw new ApiProblem(409, "not_requestable");

    const now = new Date();
    const dayAgo = new Date(now.getTime() - 86_400_000);
    const mine = await db
      .select({
        extraId: serviceRequest.extraId,
        status: serviceRequest.status,
        quantity: serviceRequest.quantity,
        requestedDate: serviceRequest.requestedDate,
        requestedTime: serviceRequest.requestedTime,
        createdAt: serviceRequest.createdAt,
      })
      .from(serviceRequest)
      .where(eq(serviceRequest.stayId, device.stayId));
    const waiting = mine.filter((request) => request.status === "waiting").length;
    const today = mine.filter((request) => request.createdAt >= dayAgo).length;
    if (waiting >= EXTRA_LIMITS.waitingPerStay || today >= EXTRA_LIMITS.createdPerStayPerDay) {
      throw new ApiProblem(429, "too_many_requests");
    }
    const used = mine
      .filter(
        (request) =>
          request.extraId === row.id &&
          (request.status === "waiting" || request.status === "confirmed"),
      )
      .reduce((sum, request) => sum + request.quantity, 0);
    const others = await db
      .select({ checkInDate: stay.checkInDate, checkoutDate: stay.checkoutDate })
      .from(stay)
      .where(
        and(
          eq(stay.propertyId, target.propertyId),
          eq(stay.status, "active"),
          ne(stay.id, current.id),
          gte(stay.checkoutDate, current.checkInDate),
        ),
      );
    const rules: ExtraRules = {
      leadTimeHours: row.leadTimeHours,
      weekdays: row.weekdays,
      needsDate: row.needsDate,
      needsTime: row.needsTime,
      dateRange: row.dateRange,
      maxPerStay: row.maxPerStay,
      preApproved: row.preApproved,
      turnover: row.turnover,
    };
    const checked = checkRequest(
      rules,
      { date: body.date ?? null, time: body.time ?? null, quantity: body.quantity },
      {
        stay: { checkInDate: current.checkInDate, checkoutDate: current.checkoutDate },
        timeZone: target.timeZone,
        now,
        usedQuantity: used,
        otherStays: others,
      },
    );
    if (!checked.ok) {
      throw new ApiProblem(422, "rule_failed", undefined, { details: { rule: checked.rule } });
    }
    const duplicateSince = new Date(now.getTime() - EXTRA_LIMITS.duplicateSeconds * 1000);
    const duplicate = mine.some(
      (request) =>
        request.extraId === row.id &&
        request.createdAt >= duplicateSince &&
        request.requestedDate === checked.date &&
        (request.requestedTime?.slice(0, 5) ?? null) === checked.time,
    );
    if (duplicate) throw new ApiProblem(409, "duplicate");

    const [stored] = await db
      .insert(serviceRequest)
      .values({
        workspaceId: target.workspaceId,
        propertyId: target.propertyId,
        stayId: current.id,
        extraId: row.id,
        extraName: row.name,
        sourceLanguage: row.sourceLanguage,
        price: row.price,
        currency: row.currency,
        requestedDate: checked.date,
        requestedTime: checked.time,
        quantity: body.quantity,
        note: body.note ?? null,
        status: checked.status,
        expiresAt: checked.expiresAt,
        channel: body.channel,
      })
      .returning();
    const timeZone = target.timeZone;
    await countRequest(db, { ...target, timeZone }, "waiting");
    if (checked.status === "confirmed")
      await countRequest(db, { ...target, timeZone }, "confirmed");
    const language = lang ?? target.languages[0] ?? "es";
    const channelUrl = await this.channelUrl(
      stored!,
      target,
      channels,
      current.guestName,
      language,
      this.codesOnce(target, device),
    );
    return { ...guestRequest(stored!, language), channelUrl };
  }

  async cancel(
    requestId: string,
    publicId: string,
    cookieHeader: string | undefined,
    lang: "es" | "en" | undefined,
  ): Promise<GuestServiceRequest> {
    const { target, device } = await this.session(publicId, cookieHeader);
    const [updated] = await this.context.db
      .update(serviceRequest)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(serviceRequest.id, requestId),
          eq(serviceRequest.stayId, device.stayId),
          eq(serviceRequest.propertyId, target.propertyId),
          inArray(serviceRequest.status, ["waiting"]),
        ),
      )
      .returning();
    if (!updated) {
      const [exists] = await this.context.db
        .select({ id: serviceRequest.id })
        .from(serviceRequest)
        .where(and(eq(serviceRequest.id, requestId), eq(serviceRequest.stayId, device.stayId)))
        .limit(1);
      throw exists ? new ApiProblem(409, "not_waiting") : new ApiProblem(404, "not_found");
    }
    await countRequest(this.context.db, { ...target }, "cancelled");
    return guestRequest(updated, lang ?? target.languages[0] ?? "es");
  }
}
