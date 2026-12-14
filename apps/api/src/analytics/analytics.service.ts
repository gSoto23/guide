import { Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import { property } from "@guidesk/db";
import {
  ANALYTICS_TOPICS,
  can,
  countedTopic,
  daysBetween,
  periodBounds,
  questionOutcome,
  UNANSWERED_TRACE_REASONS,
  type AnalyticsPeriod,
  type Role,
} from "@guidesk/domain";
import type {
  AnalyticsRequestStatus,
  AnalyticsSummary,
  AnalyticsTopicKey,
} from "@guidesk/contracts";
import { RequestDb } from "../database/request-db.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { NetworkAnalyticsReader } from "./network-analytics.reader.js";

const REQUEST_STATUSES: AnalyticsRequestStatus[] = [
  "confirmed",
  "declined",
  "cancelled",
  "host_cancelled",
  "expired",
];

const UNANSWERED_REASONS = new Set(Object.keys(UNANSWERED_TRACE_REASONS));

interface Scoped {
  id: string;
  name: string;
  removed: boolean;
  timeZone: string | null;
  from: string;
  today: string;
}

const bump = <K>(map: Map<K, number>, key: K, n: number) => map.set(key, (map.get(key) ?? 0) + n);

/**
 * H13 Analítica (spec 032c research R4): the guide's value, opens per day, the network's numbers
 * and the businesses where guests buy most, plus topics and extras requests. Guide numbers are
 * read in the request's transaction under the workspace's RLS, by day in each house's time zone;
 * network numbers come from {@link NetworkAnalyticsReader}. Assistant tests are never guest
 * questions (their traces have no conversation).
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly crossTenant: CrossTenantService,
    private readonly network: NetworkAnalyticsReader,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** The houses in scope with their period bounds; a foreign house is a logged 404. */
  private async scope(
    workspaceId: string,
    days: AnalyticsPeriod,
    propertyId: string | undefined,
  ): Promise<Scoped[]> {
    const rows = await this.tx
      .select({
        id: property.id,
        name: property.name,
        status: property.status,
        timeZone: property.timeZone,
      })
      .from(property)
      .where(
        and(
          eq(property.workspaceId, workspaceId),
          ...(propertyId ? [eq(property.id, propertyId)] : []),
        ),
      );
    if (propertyId && rows.length === 0) {
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "property", propertyId);
    }
    const now = new Date();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      removed: row.status !== "active",
      timeZone: row.timeZone,
      ...periodBounds(days, row.timeZone, now),
    }));
  }

  /** The scope as a SQL relation `p(id, tz, cur_from, today)`. */
  private scopeSql(scoped: Scoped[]) {
    const json = JSON.stringify(
      scoped.map((row) => ({
        id: row.id,
        tz: row.timeZone ?? "UTC",
        cur_from: row.from,
        today: row.today,
      })),
    );
    return sql`(SELECT * FROM jsonb_to_recordset(${json}::jsonb)
      AS x(id uuid, tz text, cur_from date, today date))`;
  }

  /** The earliest instant any house's period can start, for index-friendly filters. */
  private static earliest(scoped: Scoped[]): string {
    const day = scoped.reduce((min, row) => (row.from < min ? row.from : min), "9999");
    const date = new Date(`${day}T00:00:00Z`);
    return new Date(date.getTime() - 86_400_000).toISOString();
  }

  async summary(
    workspaceId: string,
    role: Role,
    days: AnalyticsPeriod,
    propertyId: string | undefined,
  ): Promise<AnalyticsSummary> {
    const scoped = await this.scope(workspaceId, days, propertyId);
    const guideValue = {
      stays: 0,
      staysOpened: 0,
      stayOpens: 0,
      questions: 0,
      answered: 0,
      unanswered: 0,
    };
    const opens = new Map<string, number>();
    const topics = new Map<AnalyticsTopicKey, number>();
    const byStatus = new Map<AnalyticsRequestStatus, number>();
    let requestsMade = 0;
    let staysWithRequest = 0;

    if (scoped.length > 0) {
      const p = this.scopeSql(scoped);
      const since = AnalyticsService.earliest(scoped);

      const stays = await this.tx.execute<{ n: number; opened: number; with_request: number }>(sql`
        SELECT count(*)::int AS n,
               count(*) FILTER (WHERE s.guide_opened_at IS NOT NULL)::int AS opened,
               count(*) FILTER (
                 WHERE s.guide_opened_at IS NOT NULL
                   AND EXISTS (SELECT 1 FROM service_request r WHERE r.stay_id = s.id)
               )::int AS with_request
          FROM stay s
          JOIN ${p} p ON p.id = s.property_id
         WHERE s.workspace_id = ${workspaceId}
           AND s.status = 'active'
           AND s.check_in_date BETWEEN p.cur_from AND p.today`);
      guideValue.stays = stays.rows[0]?.n ?? 0;
      guideValue.staysOpened = stays.rows[0]?.opened ?? 0;
      staysWithRequest = stays.rows[0]?.with_request ?? 0;

      const views = await this.tx.execute<{ day: string; link_kind: string; opens: number }>(sql`
        SELECT g.day::text AS day, g.link_kind, sum(g.opens)::int AS opens
          FROM guide_open_daily g
          JOIN ${p} p ON p.id = g.property_id
         WHERE g.workspace_id = ${workspaceId} AND g.day BETWEEN p.cur_from AND p.today
         GROUP BY 1, 2`);
      for (const row of views.rows) {
        bump(opens, row.day, row.opens);
        if (row.link_kind === "stay") guideValue.stayOpens += row.opens;
      }

      const traces = await this.tx.execute<{
        decision: string;
        reason: string | null;
        topic: string | null;
        n: number;
      }>(sql`
        SELECT t.decision, t.reason, t.classification->>'topic' AS topic, count(*)::int AS n
          FROM agent_trace t
          JOIN conversation c ON c.id = t.conversation_id
          JOIN ${p} p ON p.id = c.property_id
         WHERE t.workspace_id = ${workspaceId}
           AND t.conversation_id IS NOT NULL
           AND t.created_at >= ${since}::timestamptz
           AND (t.created_at AT TIME ZONE p.tz)::date BETWEEN p.cur_from AND p.today
         GROUP BY 1, 2, 3`);
      for (const row of traces.rows) {
        // Preguntas' rule: a guest question the chat couldn't answer, whatever its decision.
        if (row.reason && UNANSWERED_REASONS.has(row.reason)) guideValue.unanswered += row.n;
        const outcome = questionOutcome(row.decision);
        if (!outcome) continue;
        guideValue.questions += row.n;
        if (outcome === "automatic") guideValue.answered += row.n;
        const topic = countedTopic(row.topic ?? undefined);
        if (topic) bump(topics, topic, row.n);
      }

      const requests = await this.tx.execute<{
        status: AnalyticsRequestStatus | "waiting";
        n: number;
      }>(sql`
        SELECT d.status, coalesce(sum(d.count), 0)::int AS n
          FROM service_request_daily d
          JOIN ${p} p ON p.id = d.property_id
         WHERE d.workspace_id = ${workspaceId} AND d.day BETWEEN p.cur_from AND p.today
         GROUP BY 1`);
      // The daily counts hold a `waiting` row per request made and a row per later move; only the
      // moves are «Por estado», since the requests made are already their own figure.
      for (const row of requests.rows) {
        if (row.status === "waiting") requestsMade += row.n;
        else if (row.n > 0) bump(byStatus, row.status, row.n);
      }
    }

    const network = await this.network.read(workspaceId, days, propertyId, {
      earnings: can(role, "earnings.manage"),
    });

    // The chart runs from the earliest first day to the latest last day of the houses' periods.
    const first = scoped.reduce((min, row) => (row.from < min ? row.from : min), "9999");
    const last = scoped.reduce((max, row) => (row.today > max ? row.today : max), "");
    const fallback = periodBounds(days, null);
    const opensByDay = daysBetween(
      scoped.length > 0 ? first : fallback.from,
      scoped.length > 0 ? last : fallback.today,
    ).map((day) => ({ day, opens: opens.get(day) ?? 0 }));

    const only = propertyId ? scoped[0]! : null;
    return {
      period: {
        days,
        timeZones: [...new Set(scoped.map((row) => row.timeZone ?? "UTC"))].sort(),
        utcFallback: scoped.some((row) => row.timeZone === null),
      },
      scope: only
        ? { kind: "property", propertyId: only.id, propertyName: only.name, removed: only.removed }
        : { kind: "workspace" },
      guideValue,
      opensByDay,
      network: network.totals,
      topBusinesses: network.topBusinesses,
      topics: [...topics.entries()]
        .filter(([, n]) => n > 0)
        .sort(
          (a, b) => b[1] - a[1] || ANALYTICS_TOPICS.indexOf(a[0]) - ANALYTICS_TOPICS.indexOf(b[0]),
        )
        .map(([topic, count]) => ({ topic, count })),
      requests: {
        made: requestsMade,
        byStatus: REQUEST_STATUSES.filter((status) => (byStatus.get(status) ?? 0) > 0).map(
          (status) => ({ status, count: byStatus.get(status)! }),
        ),
        staysWithRequest,
      },
    };
  }
}
