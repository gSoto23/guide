import Link from "next/link";
import { useTranslations } from "next-intl";
import type { HomeExpiry, HomeSummary, HomeTodo } from "@guidesk/contracts";
import { bag, chat, chevron, house, Icon, layers, type IconData } from "@guidesk/ui";
import { expiryParts } from "@/lib/home";

type HomeText = ReturnType<typeof useTranslations<"home">>;

/** «Vence hoy, 6:35 p. m.», or which one does when they don't expire together (FR-012). */
export function expiryText(t: HomeText, locale: string, expiry: HomeExpiry, count: number): string {
  const key = count === 1 ? "one" : expiry.together ? "together" : "first";
  return t(`expiry.${key}`, expiryParts(locale, expiry));
}

interface Task {
  key: string;
  icon: IconData;
  path: string;
  title: string;
  detail: string | null;
  action: string;
  due?: boolean;
}

/**
 * «Por hacer» (spec 038 FR-013 to FR-015): one row per task, all of it one link, with its icon,
 * what it is, why, and the action as a button on wide screens or a chevron on a phone. Under the
 * rows, a link to each kind of task they leave out. `canManage` is false for an invitado, who sees
 * the questions and guides but doesn't answer or edit them.
 */
export function HomeTodos({
  locale,
  summary,
  canManage,
}: {
  locale: string;
  summary: Pick<HomeSummary, "todos" | "rest">;
  canManage: boolean;
}) {
  const t = useTranslations("home");
  const section = useTranslations("guide.sections");
  const { todos, rest } = summary;
  const left: { key: string; path: string; text: string }[] = [
    ...(rest.questions > 0
      ? [
          {
            key: "questions",
            path: "/questions",
            text: t("todos.moreQuestions", { count: rest.questions }),
          },
        ]
      : []),
    ...(rest.guides > 0
      ? [
          {
            key: "guides",
            path: "/properties",
            text: t("todos.moreGuides", { count: rest.guides }),
          },
        ]
      : []),
    ...(rest.payout ? [{ key: "payout", path: "/earnings", text: t("todos.payout") }] : []),
  ];
  const tasks = todos.map((todo) => taskOf(t, (kind) => section(kind), locale, todo, canManage));
  return (
    <section className="card screen-card" aria-labelledby="home-todos">
      <h2 id="home-todos">{t("todos.title")}</h2>
      {tasks.length === 0 && left.length === 0 ? <p className="muted">{t("todos.empty")}</p> : null}
      {tasks.length > 0 ? (
        <ul className="home-rows">
          {tasks.map((task) => (
            <li key={task.key}>
              <Link className="home-task" href={`/${locale}${task.path}`}>
                <span className="home-task-icon" aria-hidden="true">
                  <Icon data={task.icon} size={20} />
                </span>
                <span className="home-task-text">
                  <span className="home-task-title">{task.title}</span>
                  {task.detail ? (
                    <span className={task.due ? "home-task-detail home-due" : "home-task-detail"}>
                      {task.detail}
                    </span>
                  ) : null}
                </span>
                <span
                  className={`button button-small home-task-action ${
                    task.due ? "button-tint" : "button-secondary"
                  }`}
                >
                  {task.action}
                </span>
                <Icon data={chevron} size={18} className="home-task-chevron" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {left.length > 0 ? (
        <ul className="home-left">
          {left.map((item) => (
            <li key={item.key}>
              <Link href={`/${locale}${item.path}`}>{item.text}</Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function taskOf(
  t: HomeText,
  sectionName: (
    kind: NonNullable<Extract<HomeTodo, { kind: "finish_guide" }>["missing"]>,
  ) => string,
  locale: string,
  todo: HomeTodo,
  canManage: boolean,
): Task {
  switch (todo.kind) {
    case "approve_requests":
      return {
        key: todo.kind,
        icon: bag,
        path: "/extras",
        title: todo.extraName
          ? t("todos.approveNamed", { count: todo.count, extra: todo.extraName })
          : t("todos.approve", { count: todo.count }),
        detail: todo.firstExpiry ? expiryText(t, locale, todo.firstExpiry, todo.count) : null,
        action: t("todos.approveAction"),
        due: true,
      };
    case "answer_question":
      return {
        key: todo.traceId,
        icon: chat,
        path: `/questions?question=${encodeURIComponent(todo.traceId)}`,
        title: t("todos.question", { text: todo.text }),
        detail: todo.propertyName
          ? t("todos.askedIn", { count: todo.count, house: todo.propertyName })
          : t("todos.asked", { count: todo.count, houses: todo.houses }),
        action: canManage ? t("todos.questionAction") : t("todos.view"),
      };
    case "finish_guide": {
      const block = todo.missing ? sectionName(todo.missing) : null;
      return {
        key: todo.propertyId,
        icon: house,
        path: `/properties/${encodeURIComponent(todo.propertyId)}/guide`,
        title: t(todo.published ? "todos.complete" : "todos.finish", { house: todo.propertyName }),
        detail:
          todo.completeness === 100
            ? t("todos.ready")
            : block
              ? t(todo.moreMissing ? "todos.missingMore" : "todos.missing", {
                  score: todo.completeness,
                  block,
                })
              : t("todos.score", { score: todo.completeness }),
        action: canManage
          ? t(todo.published ? "todos.completeAction" : "todos.finishAction")
          : t("todos.view"),
      };
    }
    case "add_payout_details":
      return {
        key: todo.kind,
        icon: layers,
        path: "/earnings",
        title: t("todos.payout"),
        detail: t("todos.payoutDetail"),
        action: t("todos.payoutAction"),
      };
  }
}
