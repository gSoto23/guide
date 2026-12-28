/**
 * «Reservar por WhatsApp» on the stay link (spec 030 US1, research D3 and D4). The page and the
 * sheet are the property link's view, cached for everyone: this shows the button or the stay-link
 * note, narrows the form's dates and times to the stay's code with the domain's slot functions,
 * posts the booking as JSON and opens the `wa.me` link the API returns. Without script the form
 * posts itself and the API answers with redirects.
 */
import type { GuestBenefitsMe } from "@guidesk/contracts";
import { bookingDays, bookingTimes, type BookingWindow } from "@guidesk/domain/booking-slots";
import { yearShown } from "@guidesk/domain/time-text";
import { todayIn } from "./benefits.js";

type Text = (key: string, values?: Record<string, string | number>) => string;
type Hours = Parameters<typeof bookingDays>[0];

/** What the form carries for the script: the business's hours, what it asks, and its zone. */
export interface BookingFormData {
  hours: Hours;
  asksTime: boolean;
  asksParty: boolean;
  timeZone: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/**
 * A date as the form lists it, «sábado, 12 de diciembre» or "Saturday, December 12", with the year
 * when it isn't this year on the device (spec 045 FR-B01).
 */
export function bookingDayLabel(
  date: string,
  lang: string,
  year = String(new Date().getFullYear()),
): string {
  return new Intl.DateTimeFormat(lang === "es" ? "es-CR" : "en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...yearShown(date, year),
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

/** The form's data attribute, checked field by field; null when it isn't what the page wrote. */
export function readFormData(raw: string | undefined): BookingFormData | null {
  try {
    const value = JSON.parse(raw ?? "") as Partial<BookingFormData>;
    const hours = value.hours as Record<string, unknown> | undefined;
    if (
      !hours ||
      !WEEKDAYS.every((day) => Array.isArray(hours[day])) ||
      typeof value.asksTime !== "boolean" ||
      typeof value.asksParty !== "boolean" ||
      typeof value.timeZone !== "string"
    ) {
      return null;
    }
    return value as BookingFormData;
  } catch {
    return null;
  }
}

/** The days and, for one of them, the times the stay's code allows (FR-005). */
export function bookingChoices(
  form: BookingFormData,
  window: BookingWindow,
  date: string | null,
  now = new Date(),
): { days: string[]; times: string[] } {
  const days = bookingDays(form.hours, window, form.asksTime, now, form.timeZone);
  const day = date && days.includes(date) ? date : (days[0] ?? null);
  return {
    days,
    times: form.asksTime && day ? bookingTimes(form.hours, day, window, now, form.timeZone) : [],
  };
}

/** The JSON body from the form's fields, leaving out the empty ones as the form post does. */
export function bookingBody(fields: FormData): Record<string, string | number> {
  const body: Record<string, string | number> = {};
  for (const [key, value] of fields) {
    if (typeof value !== "string" || value.trim() === "") continue;
    body[key] = key === "party" ? Number(value) : value;
  }
  return body;
}

/** Only the link the API builds for the business's WhatsApp may open (as `safeChannelUrl`). */
export function bookingTarget(url: unknown): string | null {
  return typeof url === "string" && url.startsWith("https://wa.me/") ? url : null;
}

export function createBookings({
  lang,
  text,
  api,
}: {
  lang: string;
  text: Text;
  api: (path: string, body?: object) => Promise<Response>;
}) {
  const all = <T extends Element>(selector: string) =>
    Array.from(document.querySelectorAll<T>(selector));

  function options(select: HTMLSelectElement, values: string[], label: (value: string) => string) {
    const current = select.value;
    select.replaceChildren(
      ...values.map((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label(value);
        return option;
      }),
    );
    if (values.includes(current)) select.value = current;
  }

  function wireStepper(form: HTMLFormElement): void {
    const input = form.querySelector<HTMLInputElement>("input[name='party']");
    if (!input) return;
    form.querySelectorAll<HTMLButtonElement>("button[data-step]").forEach((button) => {
      button.hidden = false;
      button.addEventListener("click", () => {
        const next = Number(input.value || "2") + Number(button.dataset.step);
        input.value = String(Math.min(20, Math.max(1, next)));
      });
    });
  }

  function wireForm(form: HTMLFormElement, data: BookingFormData, span: BookingWindow): void {
    const dates = form.querySelector<HTMLSelectElement>("select[name='date']");
    const times = form.querySelector<HTMLSelectElement>("select[name='time']");
    const error = form.querySelector<HTMLElement>("[data-booking-error]");
    const until = form.querySelector<HTMLElement>("[data-booking-until]");
    const submit = form.querySelector<HTMLButtonElement>("button[type='submit']");
    if (until) {
      until.textContent = text("benefits.booking.until", {
        date: bookingDayLabel(span.lastDay, lang),
      });
      until.hidden = false;
    }
    const refresh = () => {
      const choices = bookingChoices(data, span, dates?.value ?? null);
      if (dates) options(dates, choices.days, (day) => bookingDayLabel(day, lang));
      if (times) options(times, choices.times, (time) => time);
      if (submit) submit.disabled = choices.days.length === 0;
      const empty =
        choices.days.length === 0
          ? "benefits.booking.noDays"
          : data.asksTime && choices.times.length === 0
            ? "benefits.booking.noTimes"
            : null;
      if (!error) return;
      if (empty) {
        error.textContent = text(empty);
        error.hidden = false;
        error.dataset.empty = "";
      } else if (error.dataset.empty !== undefined) {
        // Another date has times again: the empty line goes.
        error.hidden = true;
        delete error.dataset.empty;
      }
    };
    refresh();
    dates?.addEventListener("change", refresh);
    wireStepper(form);
    const show = (message: string) => {
      if (!error) return;
      error.textContent = message;
      error.hidden = false;
      delete error.dataset.empty;
    };
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (error) error.hidden = true;
      if (submit) submit.disabled = true;
      void (async () => {
        let response: Response;
        try {
          response = await api(`bookings?lang=${lang}`, bookingBody(new FormData(form)));
        } catch {
          show(text("benefits.booking.errors.offline"));
          if (submit) submit.disabled = false;
          return;
        }
        const body = (await response.json().catch(() => ({}))) as {
          whatsappUrl?: unknown;
          code?: string;
          lastDay?: string;
        };
        const target = response.ok ? bookingTarget(body.whatsappUrl) : null;
        if (target) {
          globalThis.location.assign(target);
          if (submit) submit.disabled = false;
          return;
        }
        show(bookingErrorText(body.code, body.lastDay, lang, text));
        if (submit) submit.disabled = false;
      })();
    });
  }

  /**
   * After the session check. The property link gets the stay-link note instead of the button and
   * the form (SEC-01); the stay link gets them only while its code is valid, with the form narrowed
   * to the code's days: from today in the business's zone, before arrival too, to the code's last
   * day (amended 2026-12-27). With no answer (offline), or without `benefits/me`, the page stays as
   * the server drew it and the API decides on submit.
   */
  return function start(stayLink: boolean | null, me: GuestBenefitsMe | null): void {
    const opens = all<HTMLElement>("[data-booking-open]");
    if (opens.length === 0 || stayLink === null) return;
    const show = (selector: string) =>
      all<HTMLElement>(selector).forEach((item) => (item.hidden = false));
    if (!stayLink) {
      opens.forEach((item) => (item.hidden = true));
      show("[data-booking-stay-only]");
      return;
    }
    if (!me) return;
    const code = me.code;
    if (code.state !== "active") {
      opens.forEach((item) => (item.hidden = true));
      show("[data-booking-inactive]");
      return;
    }
    for (const form of all<HTMLFormElement>("form[data-booking-form]")) {
      const data = readFormData(form.dataset.bookingForm);
      if (!data) continue;
      const span: BookingWindow = { firstDay: todayIn(data.timeZone), lastDay: code.validUntil };
      wireForm(form, data, span);
    }
  };
}

/** The API's refusals the form names, by code; anything else reads as the generic error. */
export const BOOKING_ERRORS = [
  "no_session",
  "not_stay_link",
  "not_found",
  "code_not_valid",
  "date_outside_code",
  "closed_then",
  "too_soon",
  "rate_limited",
  // Spec 039: the public example guide sends no booking.
  "example_stay",
] as const;

/**
 * A refusal's text, for the sheet and for the page after a form post. A date outside the code names
 * the code's last day, which the API sends (research D4); without it the text is the generic one.
 */
export function bookingErrorText(
  code: string | null | undefined,
  lastDay: string | null | undefined,
  lang: string,
  text: Text,
): string {
  if (code === "date_outside_code") {
    return lastDay && DAY.test(lastDay)
      ? text("benefits.booking.errors.date_outside_code", { date: bookingDayLabel(lastDay, lang) })
      : text("benefits.booking.errors.generic");
  }
  const known = (BOOKING_ERRORS as readonly string[]).includes(code ?? "");
  return text(`benefits.booking.errors.${known ? code : "generic"}`);
}
