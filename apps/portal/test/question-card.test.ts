import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { HostQuestion, HostQuestionDetail } from "@guidesk/contracts";
import {
  AnswerForm,
  QuestionSummary,
  type AnswerProblem,
} from "../components/questions/question-card";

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
    expect(pending).toContain(
      '<span class="badge badge-neutral">La guía no tiene esa información</span>',
    );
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
    expect(capped).toContain(
      '<span class="badge badge-waiting">Se acabaron las respuestas del mes</span>',
    );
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
