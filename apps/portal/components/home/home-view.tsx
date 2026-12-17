import Link from "next/link";
import { useTranslations } from "next-intl";
import type { HomeSummary } from "@guidesk/contracts";
import { fullDay, shortWeekday } from "@/lib/home";
import { formatColones } from "@/lib/provider/format";
import { PageHeader } from "../shell/page-header";
import { StatTile, StatTiles } from "../stat-tile";
import { HomeHouses } from "./home-houses";
import { HomeMovements, HomeStrip } from "./home-stays";
import { expiryText, HomeTodos } from "./home-todos";

type Step = HomeSummary["steps"][number];

/** Where each missing first step is done (FR-009). */
const STEP_HREF: Record<Step["key"], string> = {
  property: "/properties/new",
  guide: "/properties",
  calendar: "/calendar",
  share: "/properties",
  payout: "/earnings",
};

/**
 * «Inicio» (spec 032a US1, screen H2; spec 038 US2): the day's tiles, each with a line of context,
 * what is left to do, who arrives and leaves, the next 14 days on wide screens, the houses, and the
 * first steps until they are all done: first for a new account, last after that (V1 FD 14). A new
 * account sees no card without content (FR-019). The API shapes it by role: «Este mes» and «Datos
 * de pago» come only to owners and admins.
 */
export function HomeView({
  locale,
  summary,
  canManage,
}: {
  locale: string;
  summary: HomeSummary;
  canManage: boolean;
}) {
  const t = useTranslations("home");
  const { tiles, todos, rest, movements, nextDay, timeline, houses } = summary;
  const done = summary.steps.filter((step) => step.done).length;
  // V1 FD 14: until a guide is published, the first steps are the page's only real task.
  const newAccount = summary.steps.some(
    (step) => (step.key === "property" || step.key === "guide") && !step.done,
  );
  const steps =
    done < summary.steps.length ? (
      <section className="card screen-card" aria-labelledby="home-steps">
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
                <Link href={`/${locale}${STEP_HREF[step.key]}`}>{t(`steps.${step.key}`)}</Link>
              )}
            </li>
          ))}
        </ol>
      </section>
    ) : null;
  const showTodos = !newAccount || todos.length > 0 || rest.questions > 0;
  const showMovements = !newAccount || movements.length > 0 || nextDay !== null;
  const showStrip =
    timeline.rows.length > 0 && (!newAccount || timeline.rows.some((row) => row.stays.length > 0));

  return (
    <section aria-labelledby="home-title" className="home">
      <PageHeader title={t("title")} titleId="home-title" help={fullDay(locale, summary.date)} />
      {newAccount ? steps : null}
      {houses.length > 0 ? (
        <StatTiles label={t("tiles.label")} roomy>
          <StatTile
            label={t("tiles.arriving")}
            value={String(tiles.arrivingToday)}
            href={`/${locale}/calendar`}
            period={
              tiles.nextArrival
                ? t("tiles.nextArrival", { day: shortWeekday(locale, tiles.nextArrival) })
                : undefined
            }
          />
          <StatTile
            label={t("tiles.requests")}
            value={String(tiles.pendingRequests)}
            href={`/${locale}/extras`}
            period={
              tiles.firstExpiry
                ? expiryText(t, locale, tiles.firstExpiry, tiles.pendingRequests)
                : undefined
            }
            due
          />
          <StatTile
            label={t("tiles.questions")}
            value={String(tiles.pendingQuestions)}
            href={`/${locale}/questions`}
            period={
              tiles.distinctQuestions > 0
                ? t("tiles.distinct", { count: tiles.distinctQuestions })
                : undefined
            }
          />
          {tiles.generatedThisMonthCrc === undefined ? null : (
            <StatTile
              label={t("tiles.month")}
              value={formatColones(locale, tiles.generatedThisMonthCrc)}
              href={`/${locale}/earnings`}
              period={
                tiles.purchasesThisMonth
                  ? t("tiles.purchases", { count: tiles.purchasesThisMonth })
                  : undefined
              }
            />
          )}
        </StatTiles>
      ) : null}
      {showTodos || showMovements ? (
        <div className="home-columns">
          {/* Spec 035 FR-024: «Por hacer» first, so a phone shows it before the day's list. */}
          {showTodos ? <HomeTodos locale={locale} summary={summary} canManage={canManage} /> : null}
          {showMovements ? <HomeMovements locale={locale} summary={summary} /> : null}
        </div>
      ) : null}
      {showStrip ? <HomeStrip locale={locale} summary={summary} /> : null}
      {houses.length > 0 ? <HomeHouses locale={locale} houses={houses} /> : null}
      {newAccount ? null : steps}
    </section>
  );
}
