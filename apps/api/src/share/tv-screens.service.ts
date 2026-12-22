import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { ShareTv, TvLinkCopy, TvPairingWindow } from "@guidesk/contracts";
import { tvScreen, tvScreenDevice, type DbHandle } from "@guidesk/db";
import {
  formatTvLink,
  TV_PAIRING_WINDOW_MINUTES,
  TV_SCREEN_LIMIT,
  type SecurityEventType,
} from "@guidesk/domain";
import { isUniqueViolation } from "../common/db-errors.js";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { TvLinkSecrets } from "./tv-link-secrets.js";
import type { Caller } from "../guides/guide-view.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";

/**
 * «Pantalla del televisor» on the Share screen (spec 040 Part I, FR-I09, FR-I10). The request
 * context (owners and admins, RLS) reads the link and its screens, opens the window and removes a
 * screen; creating or replacing the link, which writes ciphertext the request role can't touch,
 * runs in the system context after the route's permission and recent sign-in checks.
 */
@Injectable()
export class TvScreensService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    private readonly requestDb: RequestDb,
    private readonly secrets: TvLinkSecrets,
    private readonly securityLog: SecurityLogService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  private url(link: string): string {
    return `${this.config.GUIDE_URL.replace(/\/$/, "")}/tv/${formatTvLink(link)}`;
  }

  private async log(
    type: SecurityEventType,
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    metadata: Record<string, string | number | boolean> = {},
  ): Promise<void> {
    await this.securityLog.record({
      type,
      outcome: "success",
      actorUserId: caller.userId,
      workspaceId,
      targetType: "property",
      targetId: propertyId,
      metadata: { propertyId, ...metadata },
    });
  }

  /** The link's state and its screens, for the card. */
  async overview(workspaceId: string, propertyId: string): Promise<ShareTv> {
    const [link] = await this.tx
      .select({ id: tvScreen.id, pairingOpenUntil: tvScreen.pairingOpenUntil })
      .from(tvScreen)
      .where(
        and(
          eq(tvScreen.workspaceId, workspaceId),
          eq(tvScreen.propertyId, propertyId),
          eq(tvScreen.status, "active"),
        ),
      )
      .limit(1);
    if (!link) {
      return {
        hasLink: false,
        needsWindow: false,
        pairingOpenUntil: null,
        screens: [],
        limit: TV_SCREEN_LIMIT,
      };
    }
    const rows = await this.tx
      .select({
        id: tvScreenDevice.id,
        kind: tvScreenDevice.kind,
        pairedAt: tvScreenDevice.pairedAt,
        lastSeenAt: tvScreenDevice.lastSeenAt,
        removedAt: tvScreenDevice.removedAt,
      })
      .from(tvScreenDevice)
      .where(eq(tvScreenDevice.tvScreenId, link.id))
      .orderBy(asc(tvScreenDevice.pairedAt));
    const open = link.pairingOpenUntil && link.pairingOpenUntil > new Date();
    return {
      hasLink: true,
      needsWindow: rows.length > 0,
      pairingOpenUntil: open ? link.pairingOpenUntil!.toISOString() : null,
      screens: rows
        .filter((row) => row.removedAt === null)
        .map((row) => ({
          id: row.id,
          kind: row.kind,
          pairedAt: row.pairedAt.toISOString(),
          lastSeenAt: row.lastSeenAt.toISOString(),
        })),
      limit: TV_SCREEN_LIMIT,
    };
  }

  private async active(workspaceId: string, propertyId: string) {
    const [row] = await this.handle.db
      .select({
        id: tvScreen.id,
        tokenCiphertext: tvScreen.tokenCiphertext,
        dataKeyId: tvScreen.dataKeyId,
      })
      .from(tvScreen)
      .where(
        and(
          eq(tvScreen.workspaceId, workspaceId),
          eq(tvScreen.propertyId, propertyId),
          eq(tvScreen.status, "active"),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** «Copiar enlace»: the house's link, created on the first copy (FR-I01). */
  async copy(caller: Caller, workspaceId: string, propertyId: string): Promise<TvLinkCopy> {
    let link: string | null = null;
    const existing = await this.active(workspaceId, propertyId);
    if (!existing) {
      const id = randomUUID();
      const created = await this.secrets.create(workspaceId, id);
      try {
        await this.handle.db.insert(tvScreen).values({
          id,
          workspaceId,
          propertyId,
          tokenHash: created.tokenHash,
          tokenCiphertext: created.tokenCiphertext,
          dataKeyId: created.dataKeyId,
          createdBy: caller.userId,
        });
        link = created.link;
      } catch (error) {
        // Another copy created it a moment ago: show that one.
        if (!isUniqueViolation(error)) throw error;
      }
    }
    if (!link) {
      const row = existing ?? (await this.active(workspaceId, propertyId));
      if (!row) throw new ApiProblem(409, "conflict");
      link = await this.secrets.link(workspaceId, row.id, row.dataKeyId, row.tokenCiphertext);
    }
    await this.log("guide.tv_link_copied", caller, workspaceId, propertyId);
    return { url: this.url(link) };
  }

  /**
   * «Cambiar enlace»: a new link; the old one, every screen paired with it and every QR it drew
   * stop working, in one transaction (D3 condition 5). The new link pairs its first TV freely.
   */
  async replace(caller: Caller, workspaceId: string, propertyId: string): Promise<TvLinkCopy> {
    const id = randomUUID();
    const created = await this.secrets.create(workspaceId, id);
    const now = new Date();
    const screens = await this.handle.db.transaction(async (tx) => {
      const [old] = await tx
        .select({ id: tvScreen.id })
        .from(tvScreen)
        .where(
          and(
            eq(tvScreen.workspaceId, workspaceId),
            eq(tvScreen.propertyId, propertyId),
            eq(tvScreen.status, "active"),
          ),
        )
        .for("update");
      let ended = 0;
      if (old) {
        await tx
          .update(tvScreen)
          .set({ status: "replaced", replacedAt: now, replacedBy: caller.userId })
          .where(eq(tvScreen.id, old.id));
        const removed = await tx
          .update(tvScreenDevice)
          .set({ removedAt: now, removedBy: caller.userId })
          .where(and(eq(tvScreenDevice.tvScreenId, old.id), isNull(tvScreenDevice.removedAt)))
          .returning({ id: tvScreenDevice.id });
        ended = removed.length;
      }
      await tx.insert(tvScreen).values({
        id,
        workspaceId,
        propertyId,
        tokenHash: created.tokenHash,
        tokenCiphertext: created.tokenCiphertext,
        dataKeyId: created.dataKeyId,
        createdBy: caller.userId,
      });
      return ended;
    });
    await this.log("guide.tv_link_replaced", caller, workspaceId, propertyId, { screens });
    return { url: this.url(created.link) };
  }

  /** «Conectar otro televisor»: for 10 minutes, one more screen may pair (C2). */
  async openPairing(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
  ): Promise<TvPairingWindow> {
    const until = new Date(Date.now() + TV_PAIRING_WINDOW_MINUTES * 60_000);
    const opened = await this.tx
      .update(tvScreen)
      .set({ pairingOpenUntil: until })
      .where(
        and(
          eq(tvScreen.workspaceId, workspaceId),
          eq(tvScreen.propertyId, propertyId),
          eq(tvScreen.status, "active"),
        ),
      )
      .returning({ id: tvScreen.id });
    if (opened.length === 0) throw new ApiProblem(409, "conflict");
    await this.log("guide.tv_pairing_opened", caller, workspaceId, propertyId);
    return { pairingOpenUntil: until.toISOString() };
  }

  /** «Quitar»: that screen shows no QR again; the link still needs the window after it. */
  async remove(
    caller: Caller,
    workspaceId: string,
    propertyId: string,
    screenId: string,
  ): Promise<void> {
    const [removed] = await this.tx
      .update(tvScreenDevice)
      .set({ removedAt: new Date(), removedBy: caller.userId })
      .where(
        and(
          eq(tvScreenDevice.id, screenId),
          eq(tvScreenDevice.workspaceId, workspaceId),
          eq(tvScreenDevice.propertyId, propertyId),
          isNull(tvScreenDevice.removedAt),
        ),
      )
      .returning({ kind: tvScreenDevice.kind });
    if (!removed) throw new ApiProblem(404, "not_found");
    await this.log("guide.tv_screen_removed", caller, workspaceId, propertyId, {
      kind: removed.kind,
    });
  }
}
