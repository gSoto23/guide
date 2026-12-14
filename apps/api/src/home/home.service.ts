import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { HomeSummary } from "@guidesk/contracts";
import { can, dayWindow, firstSteps, type Role } from "@guidesk/domain";
import { RequestDb } from "../database/request-db.js";
import { EarningsService } from "../money/earnings.service.js";
import { QuestionsService } from "../questions/questions.service.js";

/** Houses with no time zone yet use Costa Rica's (the product's first market). */
const DEFAULT_TIME_ZONE = "America/Costa_Rica";
/** «Terminar la guía» lines before «y N más» (FR-008). */
const GUIDE_TODOS = 3;

type HouseRow = { id: string; name: string; time_zone: string | null; guide_status: string | null };
type FactsRow = {
  calendar: boolean;
  shared: boolean;
  payout: boolean;
  pending_requests: number;
};
type StayRow = {
  id: string;
  property_id: string;
  guest_count: number | null;
  channel: string;
  check_in_date: string;
  checkout_date: string;
};

/**
 * Inicio (spec 032a US1, FR-006 to FR-009; research R4): one read for the landing page, in the
 * request's transaction, shaped by the caller's role. Owners and admins also get the month's
 * share and the payout step; invitados don't (spec 031 FR-024). At most five queries.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly earnings: EarningsService,
    private readonly questions: QuestionsService,
  ) {}

  async read(workspaceId: string, role: Role, now = new Date()): Promise<HomeSummary> {
    const tx = this.requestDb.current();
    const managesEarnings = can(role, "earnings.manage");
    const { rows: houses } = await tx.execute<HouseRow>(sql`
      SELECT pr.id, pr.name, pr.time_zone, g.status AS guide_status
        FROM property pr
        LEFT JOIN guide g ON g.property_id = pr.id
       WHERE pr.workspace_id = ${workspaceId} AND pr.status = 'active'
       ORDER BY pr.created_at, pr.id`);
    const { rows: factRows } = await tx.execute<FactsRow>(sql`
      SELECT
        (EXISTS (SELECT 1 FROM calendar_feed WHERE workspace_id = ${workspaceId})
          OR EXISTS (SELECT 1 FROM stay WHERE workspace_id = ${workspaceId})) AS calendar,
        (EXISTS (SELECT 1 FROM guide_open_daily WHERE workspace_id = ${workspaceId} AND opens > 0)
          OR EXISTS (SELECT 1 FROM stay WHERE workspace_id = ${workspaceId}
                       AND guide_opened_at IS NOT NULL)) AS shared,
        EXISTS (SELECT 1 FROM payout_details WHERE workspace_id = ${workspaceId}) AS payout,
        (SELECT count(*)::int FROM service_request
          WHERE workspace_id = ${workspaceId} AND status = 'waiting') AS pending_requests`);
    const facts = factRows[0]!;

    // Today and tomorrow in each house's own time zone (FR-007).
    const windows = new Map(
      houses.map((house) => [house.id, dayWindow(house.time_zone ?? DEFAULT_TIME_ZONE, now)]),
    );
    const days = [...windows.values()].flatMap((window) => [window.today, window.tomorrow]).sort();
    const stays =
      houses.length === 0
        ? []
        : (
            await tx.execute<StayRow>(sql`
              SELECT id, property_id, guest_count, channel, check_in_date::text,
                     checkout_date::text
                FROM stay
               WHERE workspace_id = ${workspaceId} AND status = 'active'
                 AND property_id = ANY(${`{${houses.map((house) => house.id).join(",")}}`}::uuid[])
                 AND (check_in_date BETWEEN ${days[0]}::date AND ${days.at(-1)}::date
                   OR checkout_date BETWEEN ${days[0]}::date AND ${days.at(-1)}::date)
               ORDER BY check_in_date, id`)
          ).rows;
    const names = new Map(houses.map((house) => [house.id, house.name]));
    const movements: HomeSummary["movements"] = [];
    for (const day of ["today", "tomorrow"] as const) {
      for (const kind of ["arrives", "leaves"] as const) {
        for (const stay of stays) {
          const date = windows.get(stay.property_id)![day];
          if ((kind === "arrives" ? stay.check_in_date : stay.checkout_date) !== date) continue;
          movements.push({
            day,
            kind,
            stayId: stay.id,
            propertyId: stay.property_id,
            propertyName: names.get(stay.property_id) ?? "",
            guests: stay.guest_count,
            channel: stay.channel,
          });
        }
      }
    }

    const pendingQuestions = await this.questions.pendingCount(workspaceId);
    const generated = managesEarnings
      ? await this.earnings.monthGenerated(workspaceId, { now })
      : null;

    const unfinished = houses.filter((house) => house.guide_status !== "published");
    const todos: HomeSummary["todos"] = [];
    if (facts.pending_requests > 0) {
      todos.push({ kind: "approve_requests", count: facts.pending_requests });
    }
    if (pendingQuestions > 0) todos.push({ kind: "answer_questions", count: pendingQuestions });
    for (const house of unfinished.slice(0, GUIDE_TODOS)) {
      todos.push({ kind: "finish_guide", propertyId: house.id, propertyName: house.name });
    }
    if (unfinished.length > GUIDE_TODOS) {
      todos.push({ kind: "more_guides", count: unfinished.length - GUIDE_TODOS });
    }
    if (managesEarnings && !facts.payout) todos.push({ kind: "add_payout_details" });

    const first = houses[0];
    return {
      date: dayWindow(first?.time_zone ?? DEFAULT_TIME_ZONE, now).today,
      tiles: {
        arrivingToday: movements.filter((m) => m.day === "today" && m.kind === "arrives").length,
        pendingRequests: facts.pending_requests,
        pendingQuestions,
        ...(generated ? { generatedThisMonthCrc: generated.crc } : {}),
      },
      movements,
      todos,
      steps: firstSteps(
        {
          property: houses.length > 0,
          guide: houses.some((house) => house.guide_status === "published"),
          calendar: facts.calendar,
          share: facts.shared,
          payout: facts.payout,
        },
        managesEarnings,
      ),
    };
  }
}
