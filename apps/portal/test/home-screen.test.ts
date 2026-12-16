import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import type { HomeSummary } from "@guidesk/contracts";
import { HomeView } from "../components/home/home-view";

const OWNER: HomeSummary = {
  date: "2026-12-11",
  tiles: { arrivingToday: 1, pendingRequests: 2, pendingQuestions: 1, generatedThisMonthCrc: 3200 },
  movements: [
    {
      day: "today",
      kind: "arrives",
      stayId: "s1",
      propertyId: "p1",
      propertyName: "Casa Colibrí",
      guests: 2,
      channel: "Airbnb",
    },
    {
      day: "tomorrow",
      kind: "leaves",
      stayId: "s2",
      propertyId: "p2",
      propertyName: "Casa Búho",
      guests: null,
      channel: "Directo",
    },
  ],
  todos: [
    { kind: "approve_requests", count: 2 },
    { kind: "answer_questions", count: 1 },
    { kind: "finish_guide", propertyId: "p2", propertyName: "Casa Búho" },
    { kind: "more_guides", count: 2 },
    { kind: "add_payout_details" },
  ],
  steps: [
    { key: "property", done: true },
    { key: "guide", done: true },
    { key: "calendar", done: true },
    { key: "share", done: false },
    { key: "payout", done: false },
  ],
};

function render(summary: HomeSummary): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(HomeView, { locale: "es", summary }),
    }),
  );
}

describe("Inicio (spec 032a US1, T014)", () => {
  it("shows the four tiles, the day's movements, what to do and the steps left", () => {
    const html = render(OWNER);
    expect(html).toContain("Llegan hoy");
    expect(html).toContain("Por aprobar");
    expect(html).toContain("Sin respuesta");
    expect(html).toContain("Este mes");
    expect(html).toMatch(/3[\s.,]?200/);
    expect(html).toContain('href="/es/calendar/stays/s1">Casa Colibrí</a>');
    expect(html).toContain("2 huéspedes");
    expect(html).toContain("Mañana");
    expect(html).toContain('href="/es/extras">Aprobar 2 pedidos</a>');
    expect(html).toContain('href="/es/questions">Responder 1 pregunta</a>');
    expect(html).toContain('href="/es/properties/p2/guide">Terminar la guía de Casa Búho</a>');
    expect(html).toContain("y 2 guías más por terminar");
    expect(html).toContain('href="/es/earnings">Agregar tus datos de pago</a>');
    expect(html).toContain("3 de 5");
    expect(html).toContain('href="/es/earnings">Datos de pago</a>');
  });

  it("puts «Primeros pasos» first for a new account, and last once a guide is published", () => {
    const before = (html: string, first: string, second: string) =>
      html.indexOf(first) < html.indexOf(second);
    expect(before(render(OWNER), "Llegan hoy", "Primeros pasos")).toBe(true);
    for (const key of ["property", "guide"]) {
      const steps = OWNER.steps.map((step) => (step.key === key ? { ...step, done: false } : step));
      expect(before(render({ ...OWNER, steps }), "Primeros pasos", "Llegan hoy"), key).toBe(true);
    }
  });

  it("gives an invitado three tiles and four steps, and hides the steps once done", () => {
    const agent: HomeSummary = {
      ...OWNER,
      tiles: { arrivingToday: 0, pendingRequests: 0, pendingQuestions: 0 },
      movements: [],
      todos: [],
      steps: OWNER.steps.filter((step) => step.key !== "payout"),
    };
    const html = render(agent);
    expect(html).not.toContain("Este mes");
    expect(html).not.toContain("Datos de pago");
    expect(html).toContain("3 de 4");
    expect(html).toContain("Nadie llega ni sale hoy ni mañana.");
    expect(html).toContain("Todo al día.");
    const finished = render({
      ...agent,
      steps: agent.steps.map((step) => ({ ...step, done: true })),
    });
    expect(finished).not.toContain("Primeros pasos");
  });
});
