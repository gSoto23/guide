import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import {
  CHAT_MESSAGE_MAX,
  type GuestChat,
  type GuestChatMessage,
  type PostChatMessageBody,
  type PostChatMessageResponse,
} from "@guidesk/contracts";
import {
  chatMessage,
  conversation,
  guide,
  guideVersion,
  monthlyAiReplies,
  replyLimit,
  workspace,
  workspaceLimitInputs,
} from "@guidesk/db";
import {
  emergencyNumberFor,
  EXAMPLE_STAY,
  EXAMPLE_STAY_CHAT_LIMIT_TEXT,
  hostDisplayName,
  JOB_QUEUES,
  suggestionKeys,
  type ChatReplyJob,
  type ExampleStayChatCap,
  type GuideSnapshot,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { GuestContext, readCookie, sha256Hex, type GuestTarget } from "../guest/guest-context.js";
import { GuestSessions } from "../guest/sessions.service.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { hostContact } from "../workspace-contact/host-contact.js";
import { toGuestMessage, type StoredChatMessage } from "./chat-messages.js";

/** Messages per device per 10 minutes (feature 005 FR-028, research R8; 25 since feature 019 FR-004). */
export const CHAT_DEVICE_LIMIT = 25;
const CHAT_DEVICE_WINDOW_SECONDS = 600;
/**
 * Messages per network address per 10 minutes: a backstop for devices that drop the chat cookie to
 * escape the device limit, loose enough for a shared hotel or café network.
 */
const CHAT_IP_LIMIT = 60;
/** The chat cookie lasts 90 days; conversations themselves follow research R14. */
const CHAT_COOKIE_MAX_AGE = 90 * 24 * 3600;
/** A reply that has not arrived after this long is no longer shown as pending. */
const PENDING_FOR_MS = 60_000;
/** Spec 039: the public example stay's chat caps count over a day. */
const EXAMPLE_WINDOW_SECONDS = 86_400;
const PAGE = 100;

/**
 * The guest side of the chat (feature 005 research R7): one conversation per device and property,
 * kept with an HttpOnly cookie whose hash is all that is stored. Every query is scoped by the
 * workspace and property resolved from the property link (spec 004 research R12).
 */
@Injectable()
export class GuestChatService {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
    private readonly rateLimit: RateLimitService,
    private readonly jobs: JobQueueService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get secure(): boolean {
    return this.config.GUIDE_URL.startsWith("https://");
  }

  get cookieName(): string {
    return this.secure ? "__Host-guidesk_chat" : "guidesk_chat";
  }

  private cookie(value: string): string {
    return [
      `${this.cookieName}=${value}`,
      "Path=/",
      `Max-Age=${CHAT_COOKIE_MAX_AGE}`,
      "HttpOnly",
      "SameSite=Lax",
      ...(this.secure ? ["Secure"] : []),
    ].join("; ");
  }

  private cookieValue(header: string | undefined): string | undefined {
    const value = readCookie(header, this.cookieName);
    return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
  }

  async chat(
    publicId: string,
    after: number | undefined,
    cookieHeader: string | undefined,
  ): Promise<GuestChat> {
    const target = await this.context.byPublicId(publicId);
    const intro = await this.intro(target);
    // The chat closes with the stay window, like posting (ADR-0017): a guest cookie that still
    // opens Benefits after the stay reads no conversation.
    const device = await this.sessions.access(target, cookieHeader);
    const value = device ? this.cookieValue(cookieHeader) : undefined;
    const conv = value ? await this.conversationOf(target, sha256Hex(value)) : null;
    if (!conv) return { intro, conversation: null, messages: [] };
    const rows = await this.messages(conv.id, after);
    return {
      intro,
      conversation: { status: conv.status, pending: await this.pending(conv.id) },
      messages: rows.map((row) => toGuestMessage(row)),
    };
  }

  async post(
    body: PostChatMessageBody,
    cookieHeader: string | undefined,
    ipKey: string,
  ): Promise<{ body: PostChatMessageResponse; setCookie?: string }> {
    const target = await this.context.byPublicId(body.publicId);
    // Spec 040 FR-H05: only a stay session that may see the guide asks its assistant.
    const device = await this.sessions.access(target, cookieHeader);
    if (!device) throw new ApiProblem(401, "no_session");
    if ([...body.text].length > CHAT_MESSAGE_MAX) throw new ApiProblem(422, "message_too_long");
    const existing = this.cookieValue(cookieHeader);
    const value = existing ?? randomBytes(32).toString("base64url");
    const cookieHash = sha256Hex(value);
    const setCookie = existing ? undefined : this.cookie(value);

    // A retry of a message already stored returns it, before any limit is spent.
    const known = existing ? await this.byClientId(target, cookieHash, body.clientId) : null;
    if (known) {
      return {
        body: {
          message: toGuestMessage(known.message),
          pending: await this.pending(known.conversationId),
        },
        ...(setCookie ? { setCookie } : {}),
      };
    }

    for (const [key, limit] of [
      [`chat:device:${cookieHash}`, CHAT_DEVICE_LIMIT],
      [`chat:ip:${ipKey}`, CHAT_IP_LIMIT],
    ] as const) {
      const result = await this.rateLimit.consume(key, limit, CHAT_DEVICE_WINDOW_SECONDS);
      if (!result.allowed) {
        throw new ApiProblem(429, "chat_paused", undefined, {
          retryAfterSeconds: result.retryAfterSeconds,
          details: { retryAfterSeconds: result.retryAfterSeconds },
        });
      }
    }

    const stayId = device.stayId;
    // Spec 039 (design D5 §4): the public example stay's month ceiling and its own daily caps, on
    // top of the limits above. Past any of them, its fixed answer and no model call, so no reply
    // is counted.
    const capped = device.publicExample
      ? await this.exampleCap(target.workspaceId, cookieHash, stayId)
      : null;

    const stored = await this.context.db.transaction(async (tx) => {
      // The upsert locks the conversation row, so concurrent messages get consecutive numbers.
      const [conv] = await tx
        .insert(conversation)
        .values({
          workspaceId: target.workspaceId,
          propertyId: target.propertyId,
          cookieHash,
          language: body.language,
          stayId,
        })
        .onConflictDoUpdate({
          target: [conversation.propertyId, conversation.cookieHash],
          set: {
            language: body.language,
            lastMessageAt: sql`now()`,
            stayId: sql`coalesce(excluded.stay_id, ${conversation.stayId})`,
          },
        })
        .returning({ id: conversation.id });
      const [next] = await tx
        .select({ seq: sql<number>`coalesce(max(${chatMessage.seq}), 0)::int + 1` })
        .from(chatMessage)
        .where(eq(chatMessage.conversationId, conv!.id));
      const [message] = await tx
        .insert(chatMessage)
        .values({
          workspaceId: target.workspaceId,
          conversationId: conv!.id,
          seq: next!.seq,
          author: "guest",
          kind: "text",
          body: body.text,
          clientId: body.clientId,
        })
        .onConflictDoNothing()
        .returning();
      if (message && capped) {
        await tx.insert(chatMessage).values({
          workspaceId: target.workspaceId,
          conversationId: conv!.id,
          seq: next!.seq + 1,
          author: "assistant",
          kind: "pause",
          body: EXAMPLE_STAY_CHAT_LIMIT_TEXT[capped][body.language],
        });
      }
      return { conversationId: conv!.id, message };
    });
    if (!stored.message) {
      // Two retries raced; the other one stored the message.
      const raced = await this.byClientId(target, cookieHash, body.clientId);
      if (!raced) throw new ApiProblem(409, "conflict");
      return {
        body: { message: toGuestMessage(raced.message), pending: true },
        ...(setCookie ? { setCookie } : {}),
      };
    }

    if (capped) {
      return {
        body: { message: toGuestMessage(stored.message), pending: false },
        ...(setCookie ? { setCookie } : {}),
      };
    }

    const job: ChatReplyJob = {
      workspaceId: target.workspaceId,
      conversationId: stored.conversationId,
      messageId: stored.message.id,
    };
    await this.jobs.send(JOB_QUEUES.chatReply, job, {
      singletonKey: stored.conversationId,
      retryLimit: 2,
      retryDelay: 1,
      expireInSeconds: 60,
    });
    const message: GuestChatMessage = toGuestMessage(stored.message);
    const pending = await this.pending(stored.conversationId);
    return { body: { message, pending }, ...(setCookie ? { setCookie } : {}) };
  }

  /**
   * The public example stay's cap a message meets, if any (spec 039, `EXAMPLE_STAY`). First the
   * month's ceiling for its workspace, which no top-up lifts; then one message of the day for this
   * device (its chat cookie) and for the stay. The worker checks the ceiling again before its model
   * call.
   */
  private async exampleCap(
    workspaceId: string,
    cookieHash: string,
    stayId: string,
  ): Promise<ExampleStayChatCap | null> {
    const inputs = await workspaceLimitInputs(this.context.db, workspaceId);
    const used = await monthlyAiReplies(this.context.db, workspaceId);
    if (!inputs || used >= replyLimit(inputs).limit) return "month";
    const device = await this.rateLimit.consume(
      `chat:example:device:${cookieHash}`,
      EXAMPLE_STAY.chatMessagesPerDevice,
      EXAMPLE_WINDOW_SECONDS,
    );
    if (!device.allowed) return "day";
    const stay = await this.rateLimit.consume(
      `chat:example:stay:${stayId}`,
      EXAMPLE_STAY.chatMessagesPerStay,
      EXAMPLE_WINDOW_SECONDS,
    );
    return stay.allowed ? null : "day";
  }

  private async intro(target: GuestTarget): Promise<GuestChat["intro"]> {
    const [row] = await this.context.db
      .select({ hostName: workspace.name, snapshot: guideVersion.snapshot })
      .from(guide)
      .innerJoin(guideVersion, eq(guideVersion.id, guide.publishedVersionId))
      .innerJoin(workspace, eq(workspace.id, guide.workspaceId))
      .where(and(eq(guide.id, target.guideId), eq(guide.workspaceId, target.workspaceId)))
      .limit(1);
    return {
      propertyName: target.propertyName,
      hostName: row ? hostDisplayName(row.hostName) : null,
      emergencyNumber: emergencyNumberFor(target.country),
      suggestions: row ? suggestionKeys(row.snapshot as GuideSnapshot) : [],
      // Spec 026 US5 scenario 4: the urgent phone is the emergency card's «Llamar a tu anfitrión».
      contact: await hostContact(this.context.db, target.workspaceId),
    };
  }

  private async conversationOf(target: GuestTarget, cookieHash: string) {
    const [row] = await this.context.db
      .select({ id: conversation.id, status: conversation.status })
      .from(conversation)
      .where(
        and(
          eq(conversation.workspaceId, target.workspaceId),
          eq(conversation.propertyId, target.propertyId),
          eq(conversation.cookieHash, cookieHash),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  private async byClientId(target: GuestTarget, cookieHash: string, clientId: string) {
    const conv = await this.conversationOf(target, cookieHash);
    if (!conv) return null;
    const [row] = await this.context.db
      .select()
      .from(chatMessage)
      .where(and(eq(chatMessage.conversationId, conv.id), eq(chatMessage.clientId, clientId)))
      .limit(1);
    return row ? { conversationId: conv.id, message: row } : null;
  }

  /** Messages after the cursor, oldest first; without a cursor, the latest page. */
  private async messages(
    conversationId: string,
    after: number | undefined,
  ): Promise<StoredChatMessage[]> {
    const rows = await this.context.db
      .select({
        id: chatMessage.id,
        seq: chatMessage.seq,
        author: chatMessage.author,
        kind: chatMessage.kind,
        body: chatMessage.body,
        payload: chatMessage.payload,
        createdAt: chatMessage.createdAt,
      })
      .from(chatMessage)
      .where(
        and(
          eq(chatMessage.conversationId, conversationId),
          ...(after !== undefined ? [gt(chatMessage.seq, after)] : []),
        ),
      )
      .orderBy(after !== undefined ? asc(chatMessage.seq) : desc(chatMessage.seq))
      .limit(PAGE);
    return after !== undefined ? rows : rows.reverse();
  }

  /** A reply is pending while the latest message is the guest's and recent (research R2). */
  private async pending(conversationId: string): Promise<boolean> {
    const [last] = await this.context.db
      .select({ author: chatMessage.author, createdAt: chatMessage.createdAt })
      .from(chatMessage)
      .where(eq(chatMessage.conversationId, conversationId))
      .orderBy(desc(chatMessage.seq))
      .limit(1);
    return last?.author === "guest" && Date.now() - last.createdAt.getTime() < PENDING_FOR_MS;
  }
}
