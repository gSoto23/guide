import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  extra,
  property,
  serviceRequest,
  serviceRequestDaily,
  stay,
  type Database,
  type Transaction,
} from "@guidesk/db";
import {
  COSTA_RICA_TIME_ZONE,
  costaRicaDate,
  localized,
  nextMonthOf,
  todayIn,
  type ServiceRequestStatus,
} from "@guidesk/domain";
import type {
  MemberServiceRequest,
  RequestsMonthSummary,
  ServiceRequestAnswerBody,
  ServiceRequestPage,
  ServiceRequestsQuery,
} from "@guidesk/contracts";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { PhotosService, type MemberImage } from "../photos/photos.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";

const PAGE = 50;
const CLOSED: ServiceRequestStatus[] = ["declined", "cancelled", "host_cancelled", "expired"];

/** Adds one to the day's count for a status (FR-026); counts only, no personal data. */
export async function countRequest(
  db: Database | Transaction,
  target: { workspaceId: string; propertyId: string; timeZone: string | null },
  status: ServiceRequestStatus,
): Promise<void> {
  await db
    .insert(serviceRequestDaily)
    .values({
      workspaceId: target.workspaceId,
      propertyId: target.propertyId,
      day: todayIn(target.timeZone ?? "UTC"),
      status,
      count: 1,
    })
    .onConflictDoUpdate({
      target: [serviceRequestDaily.propertyId, serviceRequestDaily.day, serviceRequestDaily.status],
      set: { count: sql`${serviceRequestDaily.count} + 1` },
    });
}

interface ListedRow {
  request: typeof serviceRequest.$inferSelect;
  propertyName: string;
  timeZone: string | null;
  checkInDate: string;
  checkoutDate: string;
  guestName: string | null;
  answeredByName: string | null;
  mediaId: string | null;
}

export interface RequestsCaller {
  userId: string;
  language: "es" | "en";
}

/**
 * Add-on requests for members (feature 008 US3, FR-016, FR-017, research R4): waiting first, the
 * soonest requested moment first; confirm, decline, and cancel only from the expected status, so the
 * first answer wins. Every answer is logged with IDs and the status only.
 */
@Injectable()
export class ServiceRequestsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly crossTenant: CrossTenantService,
    private readonly securityLog: SecurityLogService,
    private readonly photos: PhotosService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** The columns of one listed request, with its house, stay, answerer and extra's photo. */
  private rowsQuery() {
    const answerer = sql`(SELECT coalesce(nullif(u.name, ''), u.email) FROM "user" u WHERE u.id = ${serviceRequest.answeredBy})`;
    return this.tx
      .select({
        request: serviceRequest,
        propertyName: property.name,
        timeZone: property.timeZone,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
        guestName: stay.guestName,
        answeredByName: sql<string | null>`${answerer}`,
        mediaId: extra.mediaId,
      })
      .from(serviceRequest)
      .innerJoin(property, eq(property.id, serviceRequest.propertyId))
      .innerJoin(stay, eq(stay.id, serviceRequest.stayId))
      .leftJoin(extra, eq(extra.id, serviceRequest.extraId));
  }

  /** Spec 039: each request with its extra's current photo, signed once per photo. */
  private async items(rows: ListedRow[], language: "es" | "en"): Promise<MemberServiceRequest[]> {
    const images = await this.photos.memberImages(rows.map((row) => row.mediaId));
    return rows.map((row) =>
      this.item(row, language, row.mediaId ? (images.get(row.mediaId) ?? null) : null),
    );
  }

  async list(
    caller: RequestsCaller,
    workspaceId: string,
    query: ServiceRequestsQuery,
  ): Promise<ServiceRequestPage> {
    const offset = Number(query.before ?? 0);
    const status = query.status ?? "all";
    const statuses: ServiceRequestStatus[] =
      status === "waiting"
        ? ["waiting"]
        : status === "decided"
          ? ["confirmed", ...CLOSED]
          : status === "upcoming"
            ? ["confirmed"]
            : ["waiting", "confirmed", ...CLOSED];
    // Spec 032a: waiting ones by arrival, the oldest first (FR-029); spec 039: decided ones by when
    // the guest asked, the newest first, as «Historial» groups them by that month; the approved ones
    // still to do and the whole list (a stay's view, waiting first) by the soonest date.
    const soonest = [
      asc(sql`coalesce(${serviceRequest.requestedDate}, ${stay.checkInDate})`),
      asc(serviceRequest.requestedTime),
    ];
    const order =
      status === "waiting"
        ? [asc(serviceRequest.createdAt)]
        : status === "decided"
          ? [desc(serviceRequest.createdAt)]
          : status === "upcoming"
            ? soonest
            : [
                sql`(${serviceRequest.status} = 'waiting') DESC`,
                ...soonest,
                desc(serviceRequest.createdAt),
              ];
    // Spec 039: still to do means its day, or the stay's last day when it has none, is today or
    // later in the house's time zone.
    const today = sql`(now() AT TIME ZONE coalesce(${property.timeZone}, 'UTC'))::date`;
    const ahead =
      status === "upcoming"
        ? [sql`coalesce(${serviceRequest.requestedDate}, ${stay.checkoutDate}) >= ${today}`]
        : [];
    const rows = await this.rowsQuery()
      .where(
        and(
          eq(serviceRequest.workspaceId, workspaceId),
          inArray(serviceRequest.status, statuses),
          ...(query.propertyId ? [eq(serviceRequest.propertyId, query.propertyId)] : []),
          ...(query.stayId ? [eq(serviceRequest.stayId, query.stayId)] : []),
          ...ahead,
        ),
      )
      .orderBy(...order, asc(serviceRequest.id))
      .limit(PAGE + 1)
      .offset(offset);
    return {
      items: await this.items(rows.slice(0, PAGE), caller.language),
      next: rows.length > PAGE ? String(offset + PAGE) : null,
      waiting: await this.waiting(workspaceId),
    };
  }

  /**
   * The workspace's requests waiting for an answer: «Pedidos»'s count, and the menu's «Extras»
   * (spec 039 review).
   */
  async waiting(workspaceId: string): Promise<number> {
    const [waiting] = await this.tx
      .select({ n: sql<number>`count(*)::int` })
      .from(serviceRequest)
      .where(
        and(eq(serviceRequest.workspaceId, workspaceId), eq(serviceRequest.status, "waiting")),
      );
    return waiting?.n ?? 0;
  }

  /**
   * «Este mes» in Extras (spec 032a FR-032): requests made this Costa Rica month, how many were
   * approved and rejected, and the approved amounts per currency (price × quantity).
   */
  async summary(
    workspaceId: string,
    month?: string,
    propertyId?: string,
  ): Promise<RequestsMonthSummary> {
    const theMonth = month ?? costaRicaDate(new Date()).slice(0, 7);
    const from = `${theMonth}-01T00:00:00-06:00`;
    const to = `${nextMonthOf(theMonth)}-01T00:00:00-06:00`;
    const { rows } = await this.tx.execute<{
      currency: string | null;
      total: number;
      approved: number;
      rejected: number;
      amount: string | null;
    }>(sql`
      SELECT currency, count(*)::int AS total,
             count(*) FILTER (WHERE status = 'confirmed')::int AS approved,
             count(*) FILTER (WHERE status = 'declined')::int AS rejected,
             sum(price * quantity) FILTER (WHERE status = 'confirmed')::text AS amount
        FROM service_request
       WHERE workspace_id = ${workspaceId}
         AND (${propertyId ?? null}::uuid IS NULL OR property_id = ${propertyId ?? null}::uuid)
         AND created_at >= ${from}::timestamptz AND created_at < ${to}::timestamptz
       GROUP BY currency
       ORDER BY currency`);
    return {
      month: theMonth,
      total: rows.reduce((sum, row) => sum + row.total, 0),
      approved: rows.reduce((sum, row) => sum + row.approved, 0),
      rejected: rows.reduce((sum, row) => sum + row.rejected, 0),
      approvedAmounts: rows
        .filter((row) => row.currency !== null && row.amount !== null && row.approved > 0)
        .map((row) => ({ currency: row.currency!, amount: Number(row.amount) })),
    };
  }

  private item(
    row: ListedRow,
    language: "es" | "en",
    image: MemberImage | null,
  ): MemberServiceRequest {
    const r = row.request;
    return {
      id: r.id,
      extraId: r.extraId,
      name: localized(r.extraName, language, r.sourceLanguage).text,
      price: r.price,
      currency: r.currency as MemberServiceRequest["currency"],
      requestedDate: r.requestedDate,
      requestedTime: r.requestedTime ? r.requestedTime.slice(0, 5) : null,
      quantity: r.quantity,
      status: r.status,
      reasonCode: r.reasonCode,
      reasonText: r.reasonText,
      channel: r.channel,
      createdAt: r.createdAt.toISOString(),
      image,
      propertyId: r.propertyId,
      propertyName: row.propertyName,
      // Spec 039 review: Pedidos says when a request expires in its house's time zone, as Inicio.
      timeZone: row.timeZone ?? COSTA_RICA_TIME_ZONE,
      stay: {
        checkInDate: row.checkInDate,
        checkoutDate: row.checkoutDate,
        guestName: row.guestName,
      },
      note: r.note,
      answeredBy: row.answeredByName,
      answeredAt: r.answeredAt?.toISOString() ?? null,
      expiresAt: r.expiresAt.toISOString(),
    };
  }

  private async answer(
    caller: RequestsCaller,
    workspaceId: string,
    requestId: string,
    from: ServiceRequestStatus,
    to: ServiceRequestStatus,
    reason: ServiceRequestAnswerBody | null,
  ): Promise<MemberServiceRequest> {
    const [current] = await this.tx
      .select({
        id: serviceRequest.id,
        status: serviceRequest.status,
        propertyId: serviceRequest.propertyId,
        expiresAt: serviceRequest.expiresAt,
        timeZone: property.timeZone,
      })
      .from(serviceRequest)
      .innerJoin(property, eq(property.id, serviceRequest.propertyId))
      .where(and(eq(serviceRequest.id, requestId), eq(serviceRequest.workspaceId, workspaceId)))
      .limit(1);
    if (!current) {
      throw await this.crossTenant.notFoundInRequest(
        this.tx,
        workspaceId,
        "service_request",
        requestId,
      );
    }
    const expired = from === "waiting" && current.expiresAt.getTime() <= Date.now();
    const [updated] = expired
      ? []
      : await this.tx
          .update(serviceRequest)
          .set({
            status: to,
            reasonCode: reason?.reasonCode ?? null,
            reasonText: reason?.reasonText ?? null,
            answeredBy: caller.userId,
            answeredAt: sql`now()`,
          })
          .where(and(eq(serviceRequest.id, requestId), eq(serviceRequest.status, from)))
          .returning({ id: serviceRequest.id });
    if (!updated) throw new ApiProblem(409, from === "waiting" ? "not_waiting" : "not_confirmed");
    await countRequest(
      this.tx,
      { workspaceId, propertyId: current.propertyId, timeZone: current.timeZone },
      to,
    );
    await this.securityLog.record({
      type: "service_request.answered",
      outcome: "success",
      actorUserId: caller.userId,
      workspaceId,
      targetType: "service_request",
      targetId: requestId,
      metadata: { propertyId: current.propertyId, requestId, status: to },
    });
    const page = await this.rowsQuery().where(eq(serviceRequest.id, requestId)).limit(1);
    const [answered] = await this.items(page, caller.language);
    return answered!;
  }

  confirm(caller: RequestsCaller, workspaceId: string, requestId: string) {
    return this.answer(caller, workspaceId, requestId, "waiting", "confirmed", null);
  }

  decline(
    caller: RequestsCaller,
    workspaceId: string,
    requestId: string,
    body: ServiceRequestAnswerBody,
  ) {
    return this.answer(caller, workspaceId, requestId, "waiting", "declined", body);
  }

  cancel(
    caller: RequestsCaller,
    workspaceId: string,
    requestId: string,
    body: ServiceRequestAnswerBody,
  ) {
    return this.answer(caller, workspaceId, requestId, "confirmed", "host_cancelled", body);
  }
}
