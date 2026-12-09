import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import es from "@guidesk/i18n/messages/es.json";
import { closedAllWeek, type BusinessHours } from "@guidesk/domain";
import { HoursEditor } from "../components/admin/hours-editor";
import { closesNextDay, withRange } from "../lib/admin/businesses";

function render(hours: BusinessHours, serverErrors?: Record<string, string[]>): string {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "es",
      messages: es,
      timeZone: "America/Costa_Rica",
      children: createElement(HoursEditor, {
        value: hours,
        onChange: () => undefined,
        serverErrors,
      }),
    }),
  );
}

const count = (html: string, text: string) => html.split(text).length - 1;

/** The hours editor (spec 027 T026, research R9). */
describe("hours editor", () => {
  it("shows every day closed with a button to add hours", () => {
    const html = render(closedAllWeek());
    for (const day of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]) {
      expect(html).toContain(day);
    }
    expect(count(html, ">Cerrado<")).toBe(7);
    expect(count(html, "Agregar horario")).toBe(7);
  });

  it("takes two ranges a day at most", () => {
    const html = render({
      ...closedAllWeek(),
      mon: [
        { open: "08:00", close: "12:00" },
        { open: "14:00", close: "18:00" },
      ],
      tue: [{ open: "08:00", close: "12:00" }],
    });
    expect(count(html, ">Cerrado<")).toBe(5);
    expect(count(html, "Agregar otro horario")).toBe(1);
    expect(count(html, 'type="time"')).toBe(6);
    expect(html).toContain("Lunes, horario 2: cierra");
  });

  it("says when a range closes after midnight", () => {
    const html = render({ ...closedAllWeek(), fri: [{ open: "18:00", close: "02:00" }] });
    expect(html).toContain("(cierra al día siguiente)");
    expect(closesNextDay({ open: "18:00", close: "02:00" })).toBe(true);
    expect(closesNextDay({ open: "08:00", close: "17:00" })).toBe(false);
    expect(closesNextDay({ open: "08:00", close: "08:00" })).toBe(false);
  });

  it("shows overlaps and equal times by their day, and the API's errors too", () => {
    const html = render({
      ...closedAllWeek(),
      wed: [
        { open: "08:00", close: "12:00" },
        { open: "11:00", close: "15:00" },
      ],
      thu: [{ open: "09:00", close: "09:00" }],
    });
    expect(html).toContain("Los horarios de este día se cruzan.");
    expect(html).toContain("La hora de cierre no puede ser igual a la de apertura.");
    expect(html).toContain('aria-describedby="hours-wed-error"');
    const fromApi = render(closedAllWeek(), { "hours.sat": ["too_many"] });
    expect(fromApi).toContain("Máximo dos horarios por día.");
  });

  it("adds 09:00–17:00 first, then 18:00–22:00", () => {
    expect(withRange([])).toEqual([{ open: "09:00", close: "17:00" }]);
    expect(withRange([{ open: "09:00", close: "17:00" }])).toEqual([
      { open: "09:00", close: "17:00" },
      { open: "18:00", close: "22:00" },
    ]);
  });
});
