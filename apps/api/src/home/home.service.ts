import { Injectable } from "@nestjs/common";
import { sql, type SQL } from "drizzle-orm";
import type { HomeExpiry, HomeStay, HomeSummary, HomeTodo } from "@guidesk/contracts";
import { DEFAULT_SECTION_KIND_VALUES } from "@guidesk/contracts/values";
import {
  addDays,
  can,
  dayWindow,
  firstName,
  firstSteps,
  guidesToFinish,
  HOME_QUESTION_LIMIT,
  homeTasks,
  localized,
  type Role,
} from "@guidesk/domain";
import { RequestDb } from "../database/request-db.js";
import { EarningsService } from "../money/earnings.service.js";
import { PhotosService } from "../photos/photos.service.js";
import { QuestionsService } from "../questions/questions.service.js";

/** Houses with no time zone yet use Costa Rica's (the product's first market). */
const DEFAULT_TIME_ZONE = "America/Costa_Rica";
/** «Próximos 14 días»: today and 13 more, and the houses it draws (spec 038 FR-017). */
const TIMELINE_DAYS = 14;
const TIMELINE_HOUSES = 10;
/** «Tus casas» (spec 038 FR-018). */
const CARD_HOUSES = 6;

type House = {
  id: string;
  name: string;
  time_zone: string | null;
  cover_media_id: string | null;
  guide_status: string | null;
  completeness: number | null;
};
type FactsRow = {
  calendar: boolean;
  shared: boolean;
  payout: boolean;
  pending_requests: number;
  different_extras: number;
  extra_name: Partial<Record<"es" | "en", string>> | null;
  source_language: "es" | "en" | null;
  first_expiry: Date | string | null;
  expiry_house: string | null;
  expire_together: boolean;
};
type StayRow = {
  id: string;
  property_id: string;
  guest_name: string | null;
  guest_count: number | null;
  channel: string;
  may_be_block: boolean;
  check_in_date: string;
  checkout_date: string;
};
type AheadRow = {
  property_id: string;
  next_arrival: string;
  next_day: string | null;
  on_next_day: number;
};
type BlockRow = {
  property_id: string;
  kind: (typeof DEFAULT_SECTION_KIND_VALUES)[number];
  missing: number;
};

const uuids = (ids: readonly string[]): SQL => sql`${`{${ids.join(",")}}`}::uuid[]`;
const dates = (days: readonly string[]): SQL => sql`${`{${days.join(",")}}`}::date[]`;

/**
 * Inicio (spec 032a US1, FR-006 to FR-009; spec 038 US2, research R3): one read for the landing
 * page, in the request's transaction, shaped by the caller's role. Owners and admins also get the
 * month's share, its purchases and the payout step; invitados don't (spec 031 FR-024). Every query
 * runs once whatever the number of houses: ten at most.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly earnings: EarningsService,
    private readonly questions: QuestionsService,
    private readonly photos: PhotosService,
  ) {}

  async read(
    workspaceId: string,
    role: Role,
    language: "es" | "en" = "es",
    now = new Date(),
  ): Promise<HomeSummary> {
    const managesEarnings = can(role, "earnings.manage");
    const houses = await this.houses(workspaceId);
    const facts = await this.facts(workspaceId);
    const date = dayWindow(houses[0]?.time_zone ?? DEFAULT_TIME_ZONE, now).today;

    // Today and tomorrow in each house's own time zone (FR-007).
    const windows = new Map(
      houses.map((house) => [house.id, dayWindow(house.time_zone ?? DEFAULT_TIME_ZONE, now)]),
    );
    // Calendario's order for the 14 days, Propiedades' (newest first) for the cards.
    const drawn = [...houses]
      .sort((a, b) => a.name.localeCompare(b.name, language))
      .slice(0, TIMELINE_HOUSES);
    const cards = [...houses].reverse().slice(0, CARD_HOUSES);
    const stays = await this.stays(workspaceId, windows, [...drawn, ...cards], date);
    const ahead = await this.ahead(workspaceId, windows);

    const names = new Map(houses.map((house) => [house.id, house.name]));
    const movements: HomeSummary["movements"] = [];
    for (const day of ["today", "tomorrow"] as const) {
      for (const kind of ["arrives", "leaves"] as const) {
        for (const stay of stays) {
          const on = windows.get(stay.property_id)![day];
          if ((kind === "arrives" ? stay.check_in_date : stay.checkout_date) !== on) continue;
          movements.push({
            day,
            date: on,
            kind,
            propertyId: stay.property_id,
            propertyName: names.get(stay.property_id) ?? "",
            ...toHomeStay(stay),
          });
        }
      }
    }

    const asked = await this.questions.mostRepeated(workspaceId, HOME_QUESTION_LIMIT);
    const month = managesEarnings ? await this.earnings.monthGenerated(workspaceId, { now }) : null;
    const firstExpiry: HomeExpiry | null = facts.first_expiry
      ? {
          at: new Date(facts.first_expiry).toISOString(),
          timeZone:
            houses.find((house) => house.id === facts.expiry_house)?.time_zone ?? DEFAULT_TIME_ZONE,
          together: facts.expire_together,
        }
      : null;

    const tasks = homeTasks({
      requests: facts.pending_requests > 0 ? { count: facts.pending_requests } : null,
      questions: asked.top,
      pendingQuestions: asked.pending,
      guides: guidesToFinish(
        houses.map((house) => ({
          propertyId: house.id,
          propertyName: house.name,
          published: house.guide_status === "published",
          completeness: house.completeness ?? 0,
        })),
      ),
      payout: managesEarnings && !facts.payout,
    });
    const blocks = await this.leastComplete(tasks.guides.map((guide) => guide.propertyId));
    const todos: HomeTodo[] = [
      ...(tasks.requests
        ? [
            {
              kind: "approve_requests" as const,
              count: tasks.requests.count,
              extraName:
                facts.different_extras === 1 && facts.extra_name && facts.source_language
                  ? localized(facts.extra_name, language, facts.source_language).text
                  : null,
              firstExpiry,
            },
          ]
        : []),
      ...tasks.questions.map((question) => ({ kind: "answer_question" as const, ...question })),
      ...tasks.guides.map((guide) => {
        const block = blocks.get(guide.propertyId);
        return {
          kind: "finish_guide" as const,
          ...guide,
          missing: block?.kind ?? null,
          moreMissing: (block?.missing ?? 0) > 1,
        };
      }),
      ...(tasks.payout ? [{ kind: "add_payout_details" as const }] : []),
    ];

    return {
      date,
      tiles: {
        arrivingToday: movements.filter(
          (m) => m.day === "today" && m.kind === "arrives" && !m.mayBeBlock,
        ).length,
        nextArrival: earliest(ahead.map((row) => row.next_arrival)),
        pendingRequests: facts.pending_requests,
        firstExpiry,
        pendingQuestions: asked.pending,
        distinctQuestions: asked.distinct,
        ...(month ? { generatedThisMonthCrc: month.crc, purchasesThisMonth: month.count } : {}),
      },
      movements,
      nextDay: nextDayOf(ahead, names),
      todos,
      rest: tasks.rest,
      timeline: {
        rows: drawn.map((house) => ({
          propertyId: house.id,
          propertyName: house.name,
          stays: stays
            .filter(
              (stay) =>
                stay.property_id === house.id &&
                stay.checkout_date >= date &&
                stay.check_in_date <= addDays(date, TIMELINE_DAYS - 1),
            )
            .map((stay) => ({
              ...toHomeStay(stay),
              checkInDate: stay.check_in_date,
              checkoutDate: stay.checkout_date,
            })),
        })),
        moreHouses: houses.length - drawn.length,
      },
      houses: await this.cards(workspaceId, cards, windows, stays, ahead),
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

  private async houses(workspaceId: string): Promise<House[]> {
    const { rows } = await this.requestDb.current().execute<House>(sql`
      SELECT pr.id, pr.name, pr.time_zone, pr.cover_media_id, g.status AS guide_status,
             g.completeness
        FROM property pr
        LEFT JOIN guide g ON g.property_id = pr.id
       WHERE pr.workspace_id = ${workspaceId} AND pr.status = 'active'
       ORDER BY pr.created_at, pr.id`);
    return rows;
  }

  private async facts(workspaceId: string): Promise<FactsRow> {
    const { rows } = await this.requestDb.current().execute<FactsRow>(sql`
      SELECT
        (EXISTS (SELECT 1 FROM calendar_feed WHERE workspace_id = ${workspaceId})
          OR EXISTS (SELECT 1 FROM stay WHERE workspace_id = ${workspaceId})) AS calendar,
        (EXISTS (SELECT 1 FROM guide_open_daily WHERE workspace_id = ${workspaceId} AND opens > 0)
          OR EXISTS (SELECT 1 FROM stay WHERE workspace_id = ${workspaceId}
                       AND guide_opened_at IS NOT NULL)) AS shared,
        EXISTS (SELECT 1 FROM payout_details WHERE workspace_id = ${workspaceId}) AS payout,
        waiting.*
        FROM (
          SELECT count(*)::int AS pending_requests,
                 count(DISTINCT extra_name ->> source_language)::int AS different_extras,
                 (array_agg(extra_name ORDER BY expires_at, id))[1] AS extra_name,
                 (array_agg(source_language ORDER BY expires_at, id))[1] AS source_language,
                 min(expires_at) FILTER (WHERE expires_at > now()) AS first_expiry,
                 (array_agg(property_id ORDER BY expires_at, id)
                   FILTER (WHERE expires_at > now()))[1] AS expiry_house,
                 coalesce(date_trunc('minute', min(expires_at))
                   = date_trunc('minute', max(expires_at)), false) AS expire_together
            FROM service_request
           WHERE workspace_id = ${workspaceId} AND status = 'waiting'
        ) waiting`);
    return rows[0]!;
  }

  /**
   * Today's and tomorrow's arrivals and departures of every house, and the whole 14 days of the
   * houses that are drawn. The same stays as Calendario: active, and each booking once. A possible
   * block comes marked and is no arrival in the counts.
   */
  private async stays(
    workspaceId: string,
    windows: ReadonlyMap<string, { today: string; tomorrow: string }>,
    shown: readonly House[],
    date: string,
  ): Promise<StayRow[]> {
    if (windows.size === 0) return [];
    const days = [...windows.values()].flatMap((window) => [window.today, window.tomorrow]).sort();
    const from = days[0]!;
    const to = days.at(-1)!;
    const { rows } = await this.requestDb.current().execute<StayRow>(sql`
      SELECT id, property_id, guest_name, guest_count, channel, may_be_block,
             check_in_date::text, checkout_date::text
        FROM stay
       WHERE workspace_id = ${workspaceId} AND status = 'active' AND duplicate_of_id IS NULL
         AND property_id = ANY(${uuids([...windows.keys()])})
         AND checkout_date >= ${from}::date
         AND (check_in_date BETWEEN ${from}::date AND ${to}::date
           OR checkout_date BETWEEN ${from}::date AND ${to}::date
           OR (property_id = ANY(${uuids(shown.map((house) => house.id))})
             AND check_in_date <= ${addDays(date, TIMELINE_DAYS)}::date))
       ORDER BY check_in_date, id`);
    return rows;
  }

  /** Each house's next arrival after its own today, and the first day with arrivals after tomorrow. */
  private async ahead(
    workspaceId: string,
    windows: ReadonlyMap<string, { today: string }>,
  ): Promise<AheadRow[]> {
    if (windows.size === 0) return [];
    const { rows } = await this.requestDb.current().execute<AheadRow>(sql`
      WITH ahead AS (
        SELECT s.property_id, s.check_in_date, s.check_in_date > w.today + 1 AS later
          FROM stay s
          JOIN unnest(${uuids([...windows.keys()])},
                      ${dates([...windows.values()].map((window) => window.today))})
               AS w(id, today) ON w.id = s.property_id
         WHERE s.workspace_id = ${workspaceId} AND s.status = 'active'
           AND s.duplicate_of_id IS NULL AND NOT s.may_be_block
           AND s.check_in_date > w.today AND s.checkout_date > w.today
      ), following AS (
        SELECT min(check_in_date) AS day FROM ahead WHERE later
      )
      SELECT ahead.property_id, min(ahead.check_in_date)::text AS next_arrival,
             following.day::text AS next_day,
             count(*) FILTER (WHERE ahead.later AND ahead.check_in_date = following.day)::int
               AS on_next_day
        FROM ahead CROSS JOIN following
       GROUP BY ahead.property_id, following.day`);
    return rows;
  }

  /** The least complete visible block of each guide, and how many are incomplete (FR-015). */
  private async leastComplete(propertyIds: readonly string[]): Promise<Map<string, BlockRow>> {
    if (propertyIds.length === 0) return new Map();
    const { rows } = await this.requestDb.current().execute<BlockRow>(sql`
      SELECT DISTINCT ON (g.property_id) g.property_id, s.kind,
             count(*) OVER (PARTITION BY g.property_id)::int AS missing
        FROM guide_section s
        JOIN guide g ON g.id = s.guide_id
       WHERE g.property_id = ANY(${uuids(propertyIds)})
         AND NOT s.hidden AND s.completeness < 100
         AND s.kind = ANY(${`{${DEFAULT_SECTION_KIND_VALUES.join(",")}}`}::text[])
       ORDER BY g.property_id, s.completeness, s.position`);
    return new Map(rows.map((row) => [row.property_id, row]));
  }

  /** «Tus casas» (FR-018): the opens are the house's own month, as in its Resumen. */
  private async cards(
    workspaceId: string,
    houses: readonly House[],
    windows: ReadonlyMap<string, { today: string }>,
    stays: readonly StayRow[],
    ahead: readonly AheadRow[],
  ): Promise<HomeSummary["houses"]> {
    if (houses.length === 0) return [];
    const covers = await this.photos.memberImages(houses.map((house) => house.cover_media_id));
    const { rows: opens } = await this.requestDb
      .current()
      .execute<{ property_id: string; opens: number }>(
        sql`
      SELECT o.property_id, sum(o.opens)::int AS opens
        FROM guide_open_daily o
        JOIN unnest(${uuids(houses.map((house) => house.id))},
                    ${dates(houses.map((house) => windows.get(house.id)!.today))})
             AS w(id, today) ON w.id = o.property_id
       WHERE o.workspace_id = ${workspaceId}
         AND o.day >= date_trunc('month', w.today) AND o.day < date_trunc('month', w.today) + interval '1 month'
       GROUP BY o.property_id`,
      );
    return houses.map((house) => {
      const { today } = windows.get(house.id)!;
      const inHouse = stays
        .filter(
          (stay) =>
            stay.property_id === house.id &&
            stay.check_in_date <= today &&
            stay.checkout_date > today,
        )
        .map((stay) => stay.checkout_date)
        .sort();
      return {
        propertyId: house.id,
        name: house.name,
        cover: covers.get(house.cover_media_id ?? "") ?? null,
        published: house.guide_status === "published",
        completeness: house.completeness ?? 0,
        today,
        occupiedUntil: inHouse.at(-1) ?? null,
        nextArrival: ahead.find((row) => row.property_id === house.id)?.next_arrival ?? null,
        opensThisMonth: opens.find((row) => row.property_id === house.id)?.opens ?? 0,
      };
    });
  }
}

function toHomeStay(stay: StayRow): HomeStay {
  return {
    stayId: stay.id,
    guestName: firstName(stay.guest_name),
    guests: stay.guest_count,
    channel: stay.channel,
    mayBeBlock: stay.may_be_block,
  };
}

const earliest = (days: readonly string[]): string | null => [...days].sort()[0] ?? null;

function nextDayOf(
  ahead: readonly AheadRow[],
  names: ReadonlyMap<string, string>,
): HomeSummary["nextDay"] {
  const date = ahead[0]?.next_day;
  if (!date) return null;
  const arriving = ahead.filter((row) => row.on_next_day > 0);
  const stays = arriving.reduce((sum, row) => sum + row.on_next_day, 0);
  return {
    date,
    stays,
    houses: arriving.length,
    everyHouse: names.size > 1 && arriving.length === names.size && stays === names.size,
    propertyName: arriving.length === 1 ? (names.get(arriving[0]!.property_id) ?? null) : null,
  };
}
