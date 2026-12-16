import Link from "next/link";
import { useTranslations } from "next-intl";
import type { HomeSummary } from "@guidesk/contracts";
import { formatColones, formatLongDay } from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { StatTile, StatTiles } from "../stat-tile";

type Step = HomeSummary["steps"][number];
type Todo = HomeSummary["todos"][number];

/** Where each missing first step is done (FR-009). */
const STEP_HREF: Record<Step["key"], string> = {
  property: "/properties/new",
  guide: "/properties",
  calendar: "/calendar",
  share: "/properties",
  payout: "/earnings",
};

/**
 * «Inicio» (spec 032a US1, screen H2; FR-006 to FR-009): the day's tiles, today's and tomorrow's
 * arrivals and departures, what is left to do, and the first steps until they are all done: first
 * for a new account, last after that (V1 FD 14). The API shapes it by role: «Este mes» and «Datos
 * de pago» come only to owners and admins.
 */
export function HomeView({ locale, summary }: { locale: string; summary: HomeSummary }) {
  const t = useTranslations("home");
  const href = (path: string) => `/${locale}${path}`;
  const generated = summary.tiles.generatedThisMonthCrc;
  const tiles: { key: string; value: string; path: string }[] = [
    { key: "arriving", value: String(summary.tiles.arrivingToday), path: "/calendar" },
    { key: "requests", value: String(summary.tiles.pendingRequests), path: "/extras" },
    { key: "questions", value: String(summary.tiles.pendingQuestions), path: "/questions" },
    ...(generated === undefined
      ? []
      : [{ key: "month", value: formatColones(locale, generated), path: "/earnings" }]),
  ];
  const days = (["today", "tomorrow"] as const)
    .map((day) => ({ day, items: summary.movements.filter((item) => item.day === day) }))
    .filter((group) => group.items.length > 0);
  const done = summary.steps.filter((step) => step.done).length;
  // V1 FD 14: until a guide is published, the first steps are the page's only real task.
  const newAccount = summary.steps.some(
    (step) => (step.key === "property" || step.key === "guide") && !step.done,
  );
  const steps =
    done < summary.steps.length ? (
      <section className="card" aria-labelledby="home-steps">
        <div className="interview-progress-head">
          <h2 id="home-steps">{t("steps.title")}</h2>
          <p className="muted">{t("steps.progress", { done, total: summary.steps.length })}</p>
        </div>
        <progress
          className="home-progress"
          max={summary.steps.length}
          value={done}
          aria-label={t("steps.title")}
        />
        <ol className="home-steps-list">
          {summary.steps.map((step) => (
            <li key={step.key} className={step.done ? "home-step-done" : undefined}>
              {step.done ? (
                <>
                  <span aria-hidden="true">✓ </span>
                  {t(`steps.${step.key}`)}
                  <span className="visually-hidden"> ({t("steps.done")})</span>
                </>
              ) : (
                <Link href={href(STEP_HREF[step.key])}>{t(`steps.${step.key}`)}</Link>
              )}
            </li>
          ))}
        </ol>
      </section>
    ) : null;

  return (
    <section aria-labelledby="home-title">
      <PageHeader
        title={t("title")}
        titleId="home-title"
        help={formatLongDay(locale, summary.date)}
      />
      {newAccount ? steps : null}
      <StatTiles label={t("tiles.label")}>
        {tiles.map((tile) => (
          <StatTile
            key={tile.key}
            label={t(`tiles.${tile.key}`)}
            value={tile.value}
            href={href(tile.path)}
          />
        ))}
      </StatTiles>
      <div className="home-columns">
        {/* Spec 035 FR-024: «Por hacer» first, so a phone shows it before the day's list. */}
        <section className="card" aria-labelledby="home-todos">
          <h2 id="home-todos">{t("todos.title")}</h2>
          {summary.todos.length === 0 ? <p className="muted">{t("todos.empty")}</p> : null}
          <ul className="home-list">
            {summary.todos.map((todo) => (
              <li key={todoKey(todo)}>
                <Link href={href(todoPath(todo))}>{todoText(t, todo)}</Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card" aria-labelledby="home-movements">
          <h2 id="home-movements">{t("movements.title")}</h2>
          {days.length === 0 ? <p className="muted">{t("movements.empty")}</p> : null}
          {days.map((group) => (
            <div key={group.day}>
              <h3 className="home-day">{t(`movements.${group.day}`)}</h3>
              <ul className="home-list">
                {group.items.map((item) => (
                  <li key={`${item.kind}-${item.stayId}`}>
                    <Link href={href(`/calendar/stays/${item.stayId}`)}>{item.propertyName}</Link>
                    <span className={item.kind === "arrives" ? "badge badge-success" : "badge"}>
                      {t(`movements.${item.kind}`)}
                    </span>
                    <span className="muted">
                      {[
                        item.guests === null ? null : t("movements.guests", { count: item.guests }),
                        item.channel,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
      {newAccount ? null : steps}
    </section>
  );
}

function todoKey(todo: Todo): string {
  return todo.kind === "finish_guide" ? `${todo.kind}-${todo.propertyId}` : todo.kind;
}

function todoPath(todo: Todo): string {
  switch (todo.kind) {
    case "approve_requests":
      return "/extras";
    case "answer_questions":
      return "/questions";
    case "finish_guide":
      return `/properties/${todo.propertyId}/guide`;
    case "more_guides":
      return "/properties";
    case "add_payout_details":
      return "/earnings";
  }
}

function todoText(t: ReturnType<typeof useTranslations<"home">>, todo: Todo): string {
  switch (todo.kind) {
    case "approve_requests":
    case "answer_questions":
    case "more_guides":
      return t(`todos.${todo.kind}`, { count: todo.count });
    case "finish_guide":
      return t("todos.finish_guide", { house: todo.propertyName });
    case "add_payout_details":
      return t("todos.add_payout_details");
  }
}
