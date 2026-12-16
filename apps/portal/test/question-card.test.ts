import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { HostQuestion, HostQuestionDetail, HostQuestionGroup } from "@guidesk/contracts";
import { ConfirmProvider } from "../components/confirm-dialog";
import {
  AnswerForm,
  answerProblem,
  QuestionSummary,
  type AnswerProblem,
} from "../components/questions/question-card";
import { QuestionGroupCard } from "../components/questions/question-group";
import type { CurrentWorkspace } from "../lib/use-workspace";

const QUESTION: HostQuestion = {
  traceId: "t1",
  propertyId: "p1",
  propertyName: "Casa Colibrí",
  at: "2026-12-11T20:30:00.000Z",
  text: "¿Hay farmacia cerca?",
  reason: "no_info",
};
const DETAIL: HostQuestionDetail = {
  question: QUESTION,
  blocks: [
    { id: "s1", kind: "arrival", title: null },
    { id: "s2", kind: "custom", title: { es: "Playas" } },
  ],
  hasUnpublishedChanges: false,
  canSave: true,
};

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: element,
    }),
  );
}

const form = (detail: HostQuestionDetail, problem: AnswerProblem | null = null) =>
  render(
    createElement(AnswerForm, {
      locale: "es",
      detail,
      busy: false,
      problem,
      onSave: () => undefined,
      onDiscard: () => undefined,
      onCancel: () => undefined,
    }),
  );

describe("a question card (spec 032a US4, T028)", () => {
  it("shows the question, its house and its reason, and how it was resolved", () => {
    const pending = render(createElement(QuestionSummary, { locale: "es", question: QUESTION }));
    expect(pending).toContain("¿Hay farmacia cerca?");
    expect(pending).toContain("Casa Colibrí");
    expect(pending).toContain('<span class="badge badge-neutral">Sin información</span>');
    const capped = render(
      createElement(QuestionSummary, {
        locale: "es",
        question: {
          ...QUESTION,
          reason: "reply_cap",
          resolution: { outcome: "saved", at: "2026-12-11T21:00:00.000Z", by: "Ana" },
        },
      }),
    );
    expect(capped).toContain('<span class="badge badge-waiting">Tope de respuestas</span>');
    expect(capped).toContain('<span class="badge badge-success">Guardada en la guía</span>');
    expect(capped).toContain("Ana, ");
  });

  it("offers the house's blocks, and saving that publishes", () => {
    const html = form(DETAIL);
    expect(html).toContain(">Bienvenida y check-in</option>");
    expect(html).toContain(">Playas</option>");
    expect(html).toContain("Guardar en la guía");
    expect(html).not.toContain("Guardar sin publicar");
    expect(html).not.toContain("otros cambios sin publicar");
    expect(html).toContain("Descartar");
  });

  it("warns about other unpublished changes and offers «Guardar sin publicar»", () => {
    const html = form({ ...DETAIL, hasUnpublishedChanges: true });
    expect(html).toContain(
      "La guía tiene otros cambios sin publicar. «Guardar en la guía» los publica junto con esta respuesta.",
    );
    expect(html).toContain("Guardar sin publicar");
  });

  it("asks before saving a likely access code", () => {
    const html = form(DETAIL, "contains_access_code");
    expect(html).toContain("parece tener un código de acceso");
    expect(html).toContain("Guardar igual");
  });

  it("gives an invitado no save, only «Descartar»", () => {
    const html = form({ ...DETAIL, canSave: false });
    expect(html).not.toContain("Guardar en la guía");
    expect(html).toContain("Solo dueños y administradores agregan respuestas a la guía.");
    expect(html).toContain("Descartar");
  });
});

describe("a question group (spec 035 R11, FR-032)", () => {
  const group: HostQuestionGroup = {
    key: "tienen un adaptador",
    text: "¿Tienen un adaptador?",
    reason: "no_info",
    count: 10,
    houses: [
      { id: "p1", name: "Casa Colibrí" },
      { id: "p2", name: "Casa Tucán" },
      { id: "p3", name: "Casa Perezoso" },
    ],
    latestAt: "2026-12-11T20:30:00.000Z",
    traceIds: ["t1", "t2"],
  };
  const card = (canManage: boolean) =>
    render(
      createElement(ConfirmProvider, {
        children: createElement(QuestionGroupCard, {
          locale: "es",
          workspace: { canManage } as CurrentWorkspace,
          group,
          onDone: () => undefined,
        }),
      }),
    );

  it("shows the text once with how many times and in how many houses", () => {
    const html = card(true);
    expect(html).toContain("¿Tienen un adaptador?");
    expect(html).toContain("10 veces · 3 casas");
    expect(html).toContain("Casa Colibrí, Casa Tucán, Casa Perezoso");
    expect(html).toContain(">Responder</button>");
    expect(html).toContain(">Descartar</button>");
  });

  it("lets an invitado discard but not answer", () => {
    const html = card(false);
    expect(html).not.toContain(">Responder</button>");
    expect(html).toContain(">Descartar</button>");
  });

  it("offers the template blocks for several houses and always «Guardar sin publicar»", () => {
    const html = render(
      createElement(AnswerForm, {
        locale: "es",
        detail: { ...DETAIL, blocks: [{ id: "arrival", kind: "arrival", title: null }] },
        busy: false,
        problem: null,
        manyHouses: true,
        onSave: () => undefined,
        onDiscard: () => undefined,
        onCancel: () => undefined,
      }),
    );
    expect(html).toContain("La respuesta se agrega al bloque elegido en cada casa.");
    expect(html).toContain("Guardar sin publicar");
  });

  it("maps the API's codes to the form's problems", () => {
    expect(answerProblem("not_ready_to_publish")).toBe("not_ready");
    expect(answerProblem("contains_access_code")).toBe("contains_access_code");
    expect(answerProblem("workspace_pending_deletion")).toBe("failed");
    expect(answerProblem(undefined)).toBe("failed");
  });
});
