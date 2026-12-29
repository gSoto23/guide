/**
 * The guest guide's only script (feature 004 contracts/guide-web.md, budget 15 KB gzip). Pages
 * work without it except Show code and the confirmation form. It reads its strings from the
 * page's JSON data block, never from a bundled catalog, and never stores a locked value.
 */
import type { GuestBookingView } from "@guidesk/contracts";
import { stayDay, stayEnds, wholeTimes, yearShown } from "@guidesk/domain/time-text";
import { createBenefits, rememberedRadius, todayIn } from "./benefits.js";
import { wireFilters } from "./benefits-filters.js";
import { createBookings } from "./bookings.js";
import { createMyBookings } from "./my-bookings.js";
import { channelTarget, pendingLabel, requestCard, type ExtraRequest } from "./requests.js";
import { openReservation } from "./reservation.js";

type Texts = Record<string, string>;

interface Session {
  state: "public" | "before" | "inside" | "ended";
  inactive?: true;
  /** ADR-0017: the last day Benefits work, while they do. */
  benefitsUntil?: string;
  stay?: {
    checkInDate: string;
    checkoutDate: string;
    checkInTime: string | null;
    checkoutTime: string | null;
  };
  opensAt?: string;
  timeZone?: string;
  codeRequired: boolean;
  verified: boolean;
  lockedUntil: string | null;
}

const root = document.documentElement;
const publicId = root.dataset.publicId ?? "";
const lang = root.lang || "es";
const textsBlock = document.getElementById("guest-texts");
const texts: Texts = textsBlock ? (JSON.parse(textsBlock.textContent ?? "{}") as Texts) : {};
const HIDE_AFTER_MS = 5 * 60 * 1000;
let session: Session | null = null;

function text(key: string, values: Record<string, string | number> = {}): string {
  return (texts[key] ?? "").replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  content?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

async function api(path: string, body?: object): Promise<Response> {
  return fetch(`/api/v1/guest/${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
}

/** This year in the house (its time zone, from the session), for the dates' years (spec 045). */
const thisYear = () => todayIn(session?.timeZone).slice(0, 4);

function formatInstant(iso: string, timeZone: string | undefined): string {
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...yearShown(todayIn(timeZone, date), thisYear()),
    hour: "numeric",
    minute: "2-digit",
  };
  const inProperty = wholeTimes(
    new Intl.DateTimeFormat(lang, { ...options, timeZone, timeZoneName: "short" }).format(date),
  );
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timeZone || device === timeZone) return inProperty;
  const local = wholeTimes(
    new Intl.DateTimeFormat(lang, { ...options, timeZoneName: "short" }).format(date),
  );
  return `${inProperty} (${text("stay.deviceTime", { time: local })})`;
}

function formatDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(lang, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...yearShown(date, thisYear()),
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

// Copy buttons -------------------------------------------------------------------------------------

function wireCopy(button: HTMLButtonElement): void {
  if (!navigator.clipboard) return;
  button.hidden = false;
  // An icon button keeps its icons and shows the check while it says «Copiado» (spec 040); a
  // button with text changes its text.
  const icon = button.classList.contains("copy-icon");
  const label = icon ? null : button;
  const idle = label?.textContent ?? "";
  const done = text("copy.copied");
  // A button named by its field («Copiar dirección») takes «Copiado» as its name while it shows
  // it, so the visible text stays part of the name (WCAG 2.5.3).
  const name = button.getAttribute("aria-label");
  button.addEventListener("click", () => {
    void navigator.clipboard.writeText(button.dataset.copy ?? "").then(() => {
      if (label) label.textContent = done;
      button.classList.toggle("is-copied", icon);
      if (name) button.setAttribute("aria-label", done);
      // Spec 026 SC-006: screen readers hear it once, from the page's live region.
      const status = document.getElementById("copy-status");
      if (status) status.textContent = done;
      setTimeout(() => {
        if (label) label.textContent = idle;
        button.classList.remove("is-copied");
        if (name) button.setAttribute("aria-label", name);
        if (status) status.textContent = "";
      }, 2000);
    });
  });
}

// Locked fields ------------------------------------------------------------------------------------

const fields = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>(".locked[data-field-id]"));

// Spec 036b FR-016: a chip inside a sentence keeps its status in the note after the paragraph.
const chip = (field: HTMLElement): boolean => field.classList.contains("locked-chip");

function setStatus(field: HTMLElement, message: string): void {
  const next = field.closest("p")?.nextElementSibling;
  const status = chip(field)
    ? next?.matches("[data-locked-note]")
      ? next
      : null
    : field.querySelector<HTMLElement>(".locked-status");
  if (status) status.textContent = message;
}

/** Where «Mostrar código» and the value go: after the status, or after a chip's dots. */
const slot = (field: HTMLElement) => field.querySelector(".locked-status, .locked-dots");

function clearValue(field: HTMLElement): void {
  field.querySelector(".locked-reveal")?.remove();
}

function showButton(field: HTMLElement): void {
  if (field.querySelector(".locked-show")) return;
  const button = el("button", "button-primary locked-show", text("locked.show"));
  button.type = "button";
  button.addEventListener("click", () => void reveal(field, button));
  slot(field)?.after(button);
}

function applyState(): void {
  for (const field of fields()) {
    field.dataset.state = session?.state ?? "public";
    field.querySelector(".locked-show")?.remove();
    clearValue(field);
    if (!navigator.onLine || root.dataset.offlineAt) {
      setStatus(field, text("locked.offline"));
      continue;
    }
    switch (session?.state) {
      case "before":
        setStatus(
          field,
          text("locked.before", { date: formatInstant(session.opensAt ?? "", session.timeZone) }),
        );
        break;
      case "inside":
        setStatus(field, "");
        showButton(field);
        break;
      case "ended":
        setStatus(field, text("locked.ended"));
        break;
      default:
        setStatus(field, text("locked.public"));
    }
  }
}

/**
 * Spec 040 item 17: the stay's days go into the Check-in row («15 dic, 15:00 → 25 dic, 10:00») and
 * its sheet («Entrada, desde las 15:00» over «Martes 15 de diciembre»), with the year when it isn't
 * this one (spec 045). Without a stay both keep the house's times.
 */
function stayDays(): void {
  const stay =
    session?.state === "before" || session?.state === "inside" ? (session.stay ?? null) : null;
  for (const summary of document.querySelectorAll<HTMLElement>("[data-checkin-summary]")) {
    summary.dataset.house ??= summary.textContent ?? "";
    summary.textContent = stay
      ? text("stay.dates", stayEnds(stay, lang, thisYear()))
      : summary.dataset.house;
    summary.hidden = !summary.textContent;
  }
  for (const times of document.querySelectorAll<HTMLElement>("[data-stay-times]")) {
    times.hidden = Boolean(stay);
  }
  for (const cell of document.querySelectorAll<HTMLElement>("[data-stay-day]")) {
    cell.hidden = !stay;
    if (!stay) continue;
    const arriving = cell.dataset.stayDay === "in";
    const time = arriving ? stay.checkInTime : stay.checkoutTime;
    const label = cell.querySelector(".stay-day-label");
    const day = cell.querySelector(".stay-day-value");
    if (label) {
      label.textContent = time
        ? text(arriving ? "stay.inFrom" : "stay.outBy", { time })
        : text(arriving ? "stay.in" : "stay.out");
    }
    if (day) {
      day.textContent = stayDay(
        arriving ? stay.checkInDate : stay.checkoutDate,
        lang,
        "long",
        thisYear(),
      );
    }
  }
}

async function reveal(field: HTMLElement, button: HTMLButtonElement): Promise<void> {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = text("locked.showing");
  try {
    const response = await api("reveals", { publicId, fieldId: field.dataset.fieldId });
    if (response.ok) {
      const { value } = (await response.json()) as { value: string };
      button.remove();
      const box = el("span", "locked-reveal");
      const shown = el("span", "locked-value", value);
      shown.setAttribute(
        "aria-label",
        text("locked.spelled", { characters: value.split("").join(" ") }),
      );
      const copy = el("button", "copy", text("copy.copy"));
      copy.type = "button";
      copy.dataset.copy = value;
      // «Copiar Código de la caja»: each copy button names its field (WCAG 2.4.6).
      const name = field.querySelector(".locked-label")?.textContent?.trim();
      if (name) copy.setAttribute("aria-label", text("copy.field", { field: name }));
      box.append(shown, copy);
      if (chip(field)) setStatus(field, text("locked.viewed"));
      else box.append(el("span", "locked-note", text("locked.viewed")));
      slot(field)?.after(box);
      wireCopy(copy);
      return;
    }
    const problem = (await response.json().catch(() => ({}))) as { code?: string };
    if (problem.code === "verification_required") {
      openVerify(() => {
        const button = field.querySelector<HTMLButtonElement>(".locked-show");
        if (button) void reveal(field, button);
      });
    } else if (problem.code === "not_in_window" || problem.code === "no_session") {
      await loadSession();
      return;
    } else {
      setStatus(field, text("locked.error"));
    }
  } catch {
    setStatus(field, navigator.onLine ? text("locked.error") : text("locked.offline"));
  }
  button.disabled = false;
  button.textContent = label;
}

// Confirmation code (G-04) ---------------------------------------------------------------------------

function openVerify(onVerified: () => void): void {
  document.getElementById("verify")?.remove();
  const sheet = el("div", "overlay");
  sheet.id = "verify";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "verify-title");
  const form = el("form", "overlay-panel");
  const title = el("h2", "card-title", text("verify.title"));
  title.id = "verify-title";
  const input = el("input", "input");
  input.id = "verify-code";
  input.name = "code";
  input.autocomplete = "one-time-code";
  input.autocapitalize = "characters";
  input.maxLength = 12;
  input.required = true;
  const labelEl = el("label", "label", text("verify.label"));
  labelEl.htmlFor = input.id;
  const message = el("p", "error");
  message.setAttribute("role", "alert");
  const submit = el("button", "button-primary", text("verify.submit"));
  submit.type = "submit";
  const cancel = el("button", "button-secondary", text("verify.cancel"));
  cancel.type = "button";
  cancel.addEventListener("click", () => sheet.remove());
  form.append(
    title,
    el("p", "", text("verify.body")),
    labelEl,
    input,
    message,
    submit,
    cancel,
    el("p", "muted", text("locked.fallback")),
  );
  sheet.append(form);
  document.body.append(sheet);
  input.focus();
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      submit.disabled = true;
      const response = await api("verify", { publicId, code: input.value }).catch(() => null);
      submit.disabled = false;
      if (response?.status === 204) {
        sheet.remove();
        onVerified();
        return;
      }
      const problem = response
        ? ((await response.json().catch(() => ({}))) as {
            code?: string;
            attemptsLeft?: number;
            retryAfterSeconds?: number;
          })
        : {};
      if (problem.code === "verification_locked") {
        const minutes = Math.ceil((problem.retryAfterSeconds ?? 900) / 60);
        message.textContent = text("verify.locked", { minutes });
        submit.disabled = true;
      } else if (problem.code === "invalid_code") {
        message.textContent = text("verify.wrong", { count: problem.attemptsLeft ?? 0 });
      } else {
        message.textContent = text("locked.error");
      }
    })();
  });
}

// Session, notices, opens ----------------------------------------------------------------------------

async function loadSession(): Promise<void> {
  if (!publicId) return;
  try {
    const response = await api(`session?publicId=${publicId}`);
    session = response.ok ? ((await response.json()) as Session) : null;
  } catch {
    session = null;
  }
  applyState();
  stayDays();
}

function countOpen(): void {
  // Spec 046 FR-B04: «Ver la guía» from Admin adds #sin-conteo, so staff's visit isn't a guest's.
  if (!publicId || location.hash === "#sin-conteo") return;
  const key = `guidesk_open:${publicId}`;
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch {
    return;
  }
  const kind = session && session.state !== "public" ? "stay" : "property";
  void api("opens", { publicId, kind }).catch(() => undefined);
}

// Extras (feature 008 research R6): the stay's requests, the form, and Cancel -----------------------

interface ExtraRequests {
  canRequest: boolean;
  reason: string | null;
  requests: ExtraRequest[];
}

function money(price: number, currency: string): string {
  if (price === 0) return text("extras.free");
  try {
    return new Intl.NumberFormat(lang === "es" ? "es-CR" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: price % 1 === 0 ? 0 : 2,
    }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

/** Keeps the date picker inside the stay (the API checks every rule again). */
function extraDates(): void {
  const card = document.querySelector<HTMLElement>("[data-extra-request]");
  const input = card?.querySelector<HTMLInputElement>("input[name=date]");
  const stay = session?.stay;
  if (!card || !input || !stay) return;
  const today = todayIn(session?.timeZone);
  const arrival = card.dataset.dateRange === "before_arrival";
  input.min = arrival || stay.checkInDate < today ? today : stay.checkInDate;
  input.max = arrival ? stay.checkInDate : stay.checkoutDate;
}

/**
 * Spec 026 FR-012 (C19): the request form opens as a sheet on phones and a dialog on desktop over
 * the extra's page. Without script, or without <dialog>, it stays in the page.
 */
function requestSheet(card: HTMLElement, form: HTMLFormElement): HTMLDialogElement | null {
  if (typeof HTMLDialogElement !== "function" || !("showModal" in HTMLDialogElement.prototype)) {
    return null;
  }
  const sheet = el("dialog", "sheet");
  sheet.id = "request-sheet";
  sheet.setAttribute("aria-labelledby", "request-sheet-title");
  const head = el("div", "sheet-head");
  const title = el(
    "h2",
    "sheet-title",
    card.querySelector("#extra-request-title")?.textContent ?? "",
  );
  title.id = "request-sheet-title";
  const close = el("button", "sheet-close", "✕");
  close.type = "button";
  close.setAttribute("aria-label", text("extras.close"));
  close.addEventListener("click", () => sheet.close());
  head.append(el("span"), title, close);
  const body = el("div", "sheet-body");
  body.append(form);
  sheet.append(el("div", "sheet-grabber"), head, body);
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet) sheet.close();
  });
  document.body.append(sheet);
  return sheet;
}

/** What the bookings list takes from this script (spec 030 US3). */
function bookingsDeps() {
  return {
    publicId,
    lang,
    text,
    api,
    el,
    offline: () => !navigator.onLine || Boolean(root.dataset.offlineAt),
  };
}

/** Spec 030 R5: in a house without extras, Benefits lists the stay's bookings as «Mis reservas». */
function wireMyBookings(stayLink: boolean): void {
  const box = document.querySelector<HTMLElement>("[data-my-bookings]");
  if (!box || !stayLink || !publicId) return;
  const list = createMyBookings(bookingsDeps());
  let bookings: GuestBookingView[] = [];
  const render = () => {
    box.querySelector("ul")?.replaceChildren(...bookings.map((row) => list.item(row, changed)));
    box.hidden = bookings.length === 0;
  };
  const load = async () => {
    bookings = await list.load();
    render();
  };
  const changed = (updated: GuestBookingView | null) => {
    if (!updated) {
      void load();
      return;
    }
    bookings = bookings.map((row) => (row.id === updated.id ? updated : row));
    render();
  };
  void load();
}

function wireExtras(): void {
  if (!document.querySelector("[data-extras-page]") || !publicId) return;
  const box = document.querySelector<HTMLElement>("[data-extra-requests]");
  // Spec 030 FR-016: the list page merges the stay's bookings with its requests, newest first.
  const myBookings = box && !box.dataset.extraFilter ? createMyBookings(bookingsDeps()) : null;
  let bookings: GuestBookingView[] = [];
  const card = document.querySelector<HTMLElement>("[data-extra-request]");
  const form = card?.querySelector<HTMLFormElement>("form");
  const note = card?.querySelector<HTMLElement>("[data-request-note]");
  const verify = card?.querySelector<HTMLButtonElement>("[data-request-verify]");
  const error = card?.querySelector<HTMLElement>("[data-request-error]");
  const done = card?.querySelector<HTMLElement>("[data-request-status]");
  const submits = Array.from(
    form?.querySelectorAll<HTMLButtonElement>("button[type=submit]") ?? [],
  );
  const outside = document.querySelector<HTMLElement>("[data-extras-outside]");
  const sheet = card && form ? requestSheet(card, form) : null;
  const open = sheet ? el("button", "button-primary", text("extras.ask")) : null;
  if (open && note) {
    open.type = "button";
    open.hidden = true;
    open.addEventListener("click", () => sheet && showSheet(sheet));
    note.after(open);
  }
  let state: ExtraRequests | null = null;
  const offline = () => !navigator.onLine || Boolean(root.dataset.offlineAt);

  const cancelButton = (request: ExtraRequest, message: HTMLElement) => {
    const button = el("button", "button-secondary", text("extras.cancel"));
    button.type = "button";
    button.disabled = offline();
    button.addEventListener("click", () => {
      button.disabled = true;
      void api(`extras/requests/${request.id}/cancel?lang=${lang}`, { publicId })
        .then(async (response) => {
          if (response.ok) {
            const updated = (await response.json()) as ExtraRequest;
            state!.requests = state!.requests.map((r) => (r.id === updated.id ? updated : r));
            render();
            if (done) done.textContent = text("extras.cancelled");
            return;
          }
          const problem = (await response.json().catch(() => ({}))) as { code?: string };
          if (problem.code === "not_waiting") await load();
          message.textContent =
            text(`extras.errors.${problem.code ?? ""}`) || text("extras.errors.generic");
          button.disabled = false;
        })
        .catch(() => {
          message.textContent = text(offline() ? "extras.errors.offline" : "extras.errors.generic");
          button.disabled = false;
        });
    });
    return button;
  };

  const item = (request: ExtraRequest) => {
    const view = requestCard(request, Boolean(state?.canRequest), text);
    const li = el("li", "card request");
    li.dataset.status = request.status;
    const name = request.quantity > 1 ? `${request.name} × ${request.quantity}` : request.name;
    const when = request.requestedDate
      ? `${formatDay(request.requestedDate)}${request.requestedTime ? `, ${request.requestedTime}` : ""}`
      : "";
    li.append(
      el("h3", "request-name", name),
      el("p", "muted", [when, money(request.price, request.currency)].filter(Boolean).join(" · ")),
      el("p", "request-status", view.status),
    );
    if (view.reason) li.append(el("p", "", view.reason));
    if (view.note) li.append(el("p", "muted", view.note));
    const actions = el("div", "request-actions");
    if (view.reopen) {
      const reopen = el("a", "request-reopen", view.reopen.label);
      reopen.href = view.reopen.href;
      reopen.rel = "noopener";
      actions.append(reopen);
    }
    if (view.reopen || view.cancellable) li.append(actions);
    if (view.cancellable) {
      const message = el("p", "error");
      message.setAttribute("role", "alert");
      actions.append(cancelButton(request, message));
      li.append(message);
    }
    return li;
  };

  const bookingChanged = (updated: GuestBookingView | null) => {
    if (!updated) {
      void load();
      return;
    }
    bookings = bookings.map((booking) => (booking.id === updated.id ? updated : booking));
    render();
  };

  const render = () => {
    if (!box) return;
    const only = box.dataset.extraFilter;
    const shown = [
      ...(state?.requests ?? [])
        .filter((request) => !only || request.extraId === only)
        .map((request) => ({ at: request.createdAt, node: () => item(request) })),
      ...bookings.map((booking) => ({
        at: booking.createdAt,
        node: () => myBookings!.item(booking, bookingChanged),
      })),
    ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    box.querySelector("ul")?.replaceChildren(...shown.map((entry) => entry.node()));
    box.hidden = shown.length === 0;
    const pending = document.querySelector<HTMLElement>("[data-extras-pending]");
    const label = pending?.querySelector("span");
    if (!pending || !label) return;
    label.textContent = pendingLabel(state?.requests ?? [], bookings, text);
    pending.hidden = label.textContent === "";
  };

  const applyList = () => {
    const allowed = Boolean(state?.canRequest);
    document.querySelectorAll<HTMLElement>(".extra-ask").forEach((link) => {
      link.hidden = !allowed;
    });
    if (!outside) return;
    outside.hidden = allowed;
    // FR-014: before the stay, «Podrás pedirlos durante tu estadía»; after it, why not.
    outside.textContent =
      state?.reason === "ended" || state?.reason === "verify"
        ? text(`extras.blocked.${state.reason}`)
        : text("extras.outside");
  };

  const applyForm = () => {
    if (!form || !note) return;
    const allowed = Boolean(state?.canRequest);
    form.hidden = !allowed;
    if (open) open.hidden = !allowed;
    note.hidden = allowed;
    note.textContent =
      !state && offline()
        ? text("extras.offline")
        : text(`extras.blocked.${state?.reason ?? ""}`) || text("extras.blocked.no_session");
    if (verify) verify.hidden = state?.reason !== "verify";
    for (const button of submits) button.disabled = offline();
    const offlineNote = form.querySelector<HTMLElement>("[data-request-offline]");
    if (offlineNote) offlineNote.hidden = !offline();
    // «Pedir» on the list leads here with #pedir: the sheet opens once the stay can request.
    if (allowed && sheet && !sheet.open && location.hash === "#pedir") {
      history.replaceState(null, "", location.pathname + location.search);
      showSheet(sheet);
    }
  };

  async function load(): Promise<void> {
    const [requests, stayBookings] = await Promise.all([
      api(`extras/requests?publicId=${publicId}&lang=${lang}`)
        .then(async (response) => (response.ok ? ((await response.json()) as ExtraRequests) : null))
        .catch(() => null),
      myBookings ? myBookings.load() : Promise.resolve([]),
    ]);
    state = requests;
    bookings = stayBookings;
    render();
    applyList();
    applyForm();
  }

  verify?.addEventListener("click", () => openVerify(() => void load()));
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!card || !error) return;
    const chosen =
      event.submitter instanceof HTMLButtonElement ? event.submitter.value : submits[0]?.value;
    if (offline()) {
      error.textContent = text("extras.errors.offline");
      return;
    }
    const data = new FormData(form);
    const body: Record<string, unknown> = {
      publicId,
      extraId: card.dataset.extraId,
      quantity: Number(data.get("quantity") ?? 1),
      channel: chosen,
    };
    for (const key of ["date", "time", "note"]) {
      const value = String(data.get(key) ?? "").trim();
      if (value) body[key] = value;
    }
    for (const button of submits) button.disabled = true;
    error.textContent = "";
    if (done) done.textContent = "";
    void api(`extras/requests?lang=${lang}`, body)
      .then(async (response) => {
        if (response.status === 201) {
          const created = (await response.json()) as ExtraRequest;
          form.reset();
          state = {
            canRequest: true,
            reason: null,
            requests: [created, ...(state?.requests ?? [])],
          };
          render();
          sheet?.close();
          if (done) {
            done.textContent = text(
              created.status === "confirmed" ? "extras.sentConfirmed" : "extras.sent",
            );
          }
          // FR-013: saved first; now the prefilled WhatsApp message or email opens.
          const target = channelTarget(created);
          if (target) window.location.assign(target);
          return;
        }
        const problem = (await response.json().catch(() => ({}))) as {
          code?: string;
          rule?: string;
        };
        if (problem.code === "verification_required") {
          openVerify(() => void load());
        } else if (problem.code === "rule_failed") {
          error.textContent =
            text(`extras.rules.${problem.rule ?? ""}`, { hours: card.dataset.lead ?? "" }) ||
            text("extras.errors.generic");
        } else {
          if (problem.code === "no_session" || problem.code === "not_requestable") await load();
          error.textContent =
            text(`extras.errors.${problem.code ?? ""}`) || text("extras.errors.generic");
        }
      })
      .catch(() => {
        error.textContent = text(offline() ? "extras.errors.offline" : "extras.errors.generic");
      })
      .finally(() => {
        for (const button of submits) button.disabled = offline();
      });
  });
  window.addEventListener("online", () => void load());
  window.addEventListener("offline", () => {
    applyForm();
    render();
  });
  void load();
}

function showNotice(): void {
  const box = document.getElementById("notice");
  let notice: string | null;
  try {
    notice = sessionStorage.getItem("guidesk_notice");
    sessionStorage.removeItem("guidesk_notice");
  } catch {
    return;
  }
  if (!box || !notice) return;
  const keys: Record<string, string> = {
    device_limit: "notice.deviceLimit",
    inactive: "notice.inactive",
  };
  box.textContent = text(keys[notice] ?? "notice.ended");
  box.hidden = false;
}

/**
 * Spec 040 FR-H05: once this phone's stay ended, or the host revoked its link, the house link shows
 * the house again; the notice says why.
 */
function endedNotice(): void {
  const box = document.getElementById("notice");
  if (!box || !box.hidden || session?.state !== "ended") return;
  // ADR-0017: past the stay, Benefits work until 30 days after checkout; the notice says until when.
  const until = session.benefitsUntil;
  box.textContent = until
    ? text("notice.benefitsOnly", {
        date: new Intl.DateTimeFormat(lang, {
          day: "numeric",
          month: "long",
          ...yearShown(until, thisYear()),
          timeZone: "UTC",
        }).format(new Date(`${until}T12:00:00Z`)),
      })
    : text(session.inactive ? "notice.inactive" : "notice.ended");
  box.hidden = false;
}

function offlineBanner(): void {
  const at = root.dataset.offlineAt;
  const box = document.getElementById("offline-banner");
  if (!at || !box) return;
  const time = wholeTimes(
    new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }).format(new Date(at)),
  );
  box.textContent = text("offline.banner", { time });
  box.hidden = false;
}

// Stay link exchange (research R5), and the TV's QR (spec 040 FR-I05) -------------------------------

async function exchange(container: HTMLElement): Promise<void> {
  const [kind, token = ""] = location.pathname.split("/").slice(1);
  const tv = kind === "t";
  // The QR's ticket leaves the address bar and the history before any request.
  if (tv) history.replaceState(null, "", "/t/");
  // Spec 042 FR-011: a stay link may ask for a language (the public home's example link does).
  const lang = tv ? null : new URLSearchParams(location.search).get("lang");
  await openStay(container, tv, token, lang === "es" || lang === "en" ? `/${lang}` : "");
}

async function openStay(
  container: HTMLElement,
  tv: boolean,
  token: string,
  language = "",
): Promise<void> {
  try {
    const response = await api(
      tv ? "tv-tickets" : "stay-sessions",
      tv ? { ticket: token } : { token },
    );
    if (response.ok) {
      const result = (await response.json()) as { guideUrl: string; notice: string | null };
      if (result.notice) sessionStorage.setItem("guidesk_notice", result.notice);
      location.replace(`${result.guideUrl}${language}`);
      return;
    }
    if (response.status === 404) {
      location.replace("/g/unavailable");
      return;
    }
  } catch {
    // Network failure: offer a retry below.
  }
  const failed = el("p", "lead", text("exchange.failed"));
  const retry = el("button", "button-primary", text("exchange.retry"));
  retry.type = "button";
  // A ticket is no longer in the address, so the retry posts it again from here.
  retry.addEventListener("click", () => {
    if (!tv) return location.reload();
    failed.remove();
    retry.remove();
    void openStay(container, tv, token, language);
  });
  container.append(failed, retry);
}

// The chat (feature 005 research R10): its script and styles load on the first tap ---------------------

function wireAsk(): void {
  // Spec 036b FR-008: the tab bar's Chat and, from 1024 px, the top bar's.
  const asks = Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-ask]"));
  const first = asks[0];
  if (!first || !publicId) return;
  let loaded = false;
  // FR-011: the chat gives focus back to the control that opened it.
  const openFrom = (opener: HTMLElement) => {
    document
      .querySelectorAll("[data-ask-opener]")
      .forEach((marked) => marked.removeAttribute("data-ask-opener"));
    opener.setAttribute("data-ask-opener", "");
    if (loaded) {
      document.dispatchEvent(new Event("guidesk:ask"));
      return;
    }
    loaded = true;
    const style = el("link");
    style.rel = "stylesheet";
    style.href = first.dataset.chatStyle ?? "";
    document.head.append(style);
    const script = el("script");
    script.src = first.dataset.chatScript ?? "";
    script.defer = true;
    script.addEventListener("error", () => (loaded = false));
    document.head.append(script);
  };
  for (const ask of asks) {
    ask.hidden = false;
    ask.addEventListener("click", () => openFrom(ask));
  }
  // Spec 026: a block page's «Pregúntale al asistente» opens the same chat.
  document.querySelectorAll<HTMLElement>("[data-ask-link]").forEach((link) => {
    link.hidden = false;
    const button = link.querySelector("button");
    button?.addEventListener("click", () => openFrom(button));
  });
}

// The language button says whether its menu is open (spec 036b FR-029) ----------------------------

function wireLanguageMenu(): void {
  const menu = document.getElementById("lang-menu");
  const button = document.querySelector<HTMLElement>('[popovertarget="lang-menu"]');
  if (!menu || !button) return;
  menu.addEventListener("toggle", (event) => {
    button.setAttribute("aria-expanded", String((event as ToggleEvent).newState === "open"));
  });
}

// A business gallery's arrows (spec 036b FR-012): one photo per press, off at either end ----------

function wireGallery(): void {
  const strip = document.getElementById("business-photos");
  const arrows = Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-gallery]"));
  if (!strip || arrows.length === 0) return;
  // aria-disabled, not disabled: a pressed arrow keeps the keyboard focus at the end.
  const ends = () => {
    for (const arrow of arrows) {
      const end =
        arrow.dataset.gallery === "-1"
          ? strip.scrollLeft <= 1
          : strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
      arrow.setAttribute("aria-disabled", String(end));
    }
  };
  for (const arrow of arrows) {
    arrow.hidden = false;
    arrow.addEventListener("click", () => {
      if (arrow.getAttribute("aria-disabled") === "true") return;
      const photo = strip.querySelector("img");
      const step = (photo?.getBoundingClientRect().width ?? strip.clientWidth) + 8;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      strip.scrollBy({
        left: Number(arrow.dataset.gallery) * step,
        behavior: still ? "auto" : "smooth",
      });
    });
  }
  strip.addEventListener("scroll", ends, { passive: true });
  ends();
}

// Bottom sheets (feature 023 FR-006): their links lead to the section or anchor without scripts ------

function wireSheets(): void {
  document.querySelectorAll<HTMLAnchorElement>("a[data-sheet]").forEach((link) => {
    const sheet = document.getElementById(link.dataset.sheet ?? "");
    if (!(sheet instanceof HTMLDialogElement) || typeof sheet.showModal !== "function") return;
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      openSheet(sheet);
    });
  });
  document.querySelectorAll<HTMLDialogElement>("dialog.sheet").forEach(wireSheet);
}

/** Spec 036b AC-SEC-004: a map frame in a sheet loads only once the sheet has been opened. */
function openSheet(sheet: HTMLDialogElement): void {
  sheet.dataset.opened = "";
  if (navigator.onLine) {
    sheet.querySelectorAll<HTMLIFrameElement>("iframe[data-src]:not([src])").forEach(loadFrame);
  }
  showSheet(sheet);
}

/**
 * Spec 044 FR-E01: Safari loads an address set on a frame already in the page with the page's
 * referrer policy (`no-referrer`), not the frame's own, and Google's embed refuses a request with
 * no referrer. A copy that has its address and `referrerpolicy` before it enters the page is
 * loaded with its own policy, so the frame is replaced, never given an address in place.
 */
function loadFrame(frame: HTMLIFrameElement): void {
  const copy = frame.cloneNode(false) as HTMLIFrameElement;
  copy.setAttribute("src", frame.dataset.src ?? "");
  frame.replaceWith(copy);
}

/**
 * Spec 040 FR-A01: a sheet opens with its title focused, not its ✕. iOS Safari draws the focus ring
 * on a control that a script focuses after a tap, so the ✕ showed a box. The title is no control,
 * so it shows none; a screen reader starts at the sheet's name, and Tab reaches the ✕ with its ring.
 */
function showSheet(sheet: HTMLDialogElement): void {
  sheet.showModal();
  const title = sheet.querySelector<HTMLElement>(".sheet-title");
  if (!title) return;
  title.tabIndex = -1;
  title.focus();
}

/** A sheet closes from its ✕, the dimmed backdrop and a pull down from the top. */
function wireSheet(sheet: HTMLDialogElement): void {
  sheet.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => sheet.close());
  });
  // A tap on the dimmed backdrop closes it, as Escape does.
  sheet.addEventListener("click", (event) => {
    if (event.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) sheet.close();
  });
  // Pulling it down from the top closes it, like iOS.
  let startY = -1;
  sheet.addEventListener(
    "touchstart",
    (event) => {
      startY = sheet.scrollTop <= 0 ? (event.touches[0]?.clientY ?? -1) : -1;
    },
    { passive: true },
  );
  sheet.addEventListener(
    "touchmove",
    (event) => {
      if (startY < 0) return;
      const pulled = (event.touches[0]?.clientY ?? startY) - startY;
      sheet.style.transform = pulled > 0 ? `translateY(${pulled}px)` : "";
    },
    { passive: true },
  );
  sheet.addEventListener("touchend", (event) => {
    if (startY < 0) return;
    const pulled = (event.changedTouches[0]?.clientY ?? startY) - startY;
    startY = -1;
    sheet.style.transform = "";
    if (pulled > 90) sheet.close();
  });
}

// Share with the group (spec 044 Part C) -------------------------------------------------------------

/**
 * Beneficios' «Compartir» shares the title's line (spec 044, image 5, option A), and the title never
 * takes two lines for it. The device's own font decides the widths, so the page measures: the button
 * first drops its word (its name stays «Compartir con tu grupo»), then the title one size, then 2 px
 * at a time down to 24 px for wider fonts (CI's Linux font is about a fifth wider than a phone's).
 */
function fitHead(line: HTMLElement): void {
  const title = line.querySelector<HTMLElement>(".title");
  if (!title) return;
  title.style.fontSize = "";
  const fits = () => title.offsetHeight <= parseFloat(getComputedStyle(title).lineHeight) * 1.5;
  for (const fit of ["", "icon", "tight"]) {
    if (fit) line.dataset.fit = fit;
    else delete line.dataset.fit;
    if (fits()) return;
  }
  for (let rem = 1.75; rem >= 1.5 && !fits(); rem -= 0.125) title.style.fontSize = `${rem}rem`;
}

/**
 * The row shows while the phone is online and the page isn't a saved copy (FR-C06). The sheet asks
 * for the session's own stay link as it opens, so a tap on «Compartir» is still the guest's gesture
 * for the share dialog (FR-C02). The link stays in this closure while the sheet is open: never in
 * storage, the page or the worker's copies.
 */

function wireShare(): void {
  const open = document.querySelector<HTMLButtonElement>("button[data-share-open]");
  const sheet = document.getElementById("share-sheet");
  if (!open || !(sheet instanceof HTMLDialogElement) || typeof sheet.showModal !== "function")
    return;
  const send = sheet.querySelector<HTMLButtonElement>("[data-share-send]");
  const copyLink = sheet.querySelector<HTMLButtonElement>("[data-share-copy]");
  const status = sheet.querySelector<HTMLElement>("[data-share-status]");
  const words = sheet.querySelector<HTMLElement>("[data-share-title]");
  if (!send || !copyLink || !status || !words) return;
  const line = open.closest<HTMLElement>(".page-head-line");
  const show = () => {
    open.hidden = !navigator.onLine || Boolean(root.dataset.offlineAt);
    if (line) fitHead(line);
  };
  show();
  window.addEventListener("online", show);
  window.addEventListener("offline", show);
  if (line) window.addEventListener("resize", () => fitHead(line));
  send.hidden = typeof navigator.share !== "function";
  copyLink.hidden = !navigator.clipboard;
  let url = "";
  const ready = (on: boolean) => (send.disabled = copyLink.disabled = !on);
  open.addEventListener("click", () => {
    url = "";
    ready(false);
    status.textContent = "";
    showSheet(sheet);
    void api("share-link", { publicId })
      .then(async (response) => {
        if (!response.ok) {
          status.textContent = text(response.status === 404 ? "share.gone" : "share.error");
          return;
        }
        url = ((await response.json()) as { url: string }).url;
        ready(sheet.open);
      })
      .catch(() => (status.textContent = text("share.error")));
  });
  sheet.addEventListener("close", () => {
    url = "";
    ready(false);
  });
  send.addEventListener("click", () => {
    const { shareTitle: title, shareText } = words.dataset;
    void navigator.share({ title, text: shareText, url }).catch(() => undefined);
  });
  copyLink.addEventListener("click", () => {
    void navigator.clipboard.writeText(url).then(() => (status.textContent = text("share.copied")));
  });
}

// Map frame (spec 026 FR-006) ------------------------------------------------------------------------

/**
 * Offline, the frame keeps its address as `data-src`, so the placeholder under it shows the address
 * instead of the browser's error page; a saved copy already comes that way (sw-rules). Back online,
 * the frame loads, as a fresh copy (FR-E01), so the frames are looked up again each time.
 */
function wireMap(): void {
  const frames = () => document.querySelectorAll<HTMLIFrameElement>(".map-box iframe");
  if (frames().length === 0) return;
  const set = (online: boolean) => {
    for (const frame of frames()) {
      if (frame.closest("dialog.sheet:not([data-opened])")) continue;
      const src = frame.getAttribute("src") ?? frame.dataset.src;
      if (!src) continue;
      frame.dataset.src = src;
      if (!online) frame.removeAttribute("src");
      else if (!frame.hasAttribute("src")) loadFrame(frame);
    }
  };
  // A saved copy the worker serves while the phone is online (the network took over 4 s) comes
  // with `data-src` too, and no `online` event follows: its frames load now (spec 040 FR-A02).
  set(navigator.onLine);
  window.addEventListener("online", () => set(true));
  window.addEventListener("offline", () => set(false));
}

// Install card (spec 026 R16) ------------------------------------------------------------------------

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function wireInstall(): void {
  const card = document.getElementById("install");
  const button = document.getElementById("install-button");
  const ios = document.getElementById("install-ios");
  if (!card || !button || !ios) return;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return;
  let deferred: InstallPrompt | null = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPrompt;
    card.hidden = false;
  });
  window.addEventListener("appinstalled", () => (card.hidden = true));
  button.addEventListener("click", () => {
    if (deferred) {
      void deferred
        .prompt()
        .then(() => deferred?.userChoice)
        .then((choice) => {
          if (choice?.outcome === "accepted") card.hidden = true;
          deferred = null;
        });
    } else {
      ios.hidden = false;
      button.hidden = true;
    }
  });
  // iOS Safari never fires beforeinstallprompt: show the card with the share-sheet steps.
  const iosSafari =
    /iP(hone|ad|od)/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
  if (iosSafari) card.hidden = false;
}

// Start -----------------------------------------------------------------------------------------------

function start(): void {
  const exchanging = document.getElementById("exchange");
  if (exchanging) {
    void exchange(exchanging);
    return;
  }
  document.querySelectorAll<HTMLButtonElement>("button.copy[data-copy]").forEach(wireCopy);
  document.querySelectorAll<HTMLAnchorElement>("a[data-switch-locale]").forEach((link) => {
    link.addEventListener("click", () => {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `guidesk_lang=${link.dataset.switchLocale}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    });
  });
  showNotice();
  offlineBanner();
  // Spec 040 FR-H01: the house link with the reservation's code opens the stay's guide.
  // While it looks, the page is neither the house's nor the stay's yet: no open, no notice.
  const settled = () => {
    countOpen();
    endedNotice();
  };
  const opening = openReservation({ publicId, lang, text, api, onHouse: settled });
  wireSheets();
  wireShare();
  wireAsk();
  wireGallery();
  wireLanguageMenu();
  wireMap();
  wireInstall();
  wireExtras();
  // Blocked storage throws on access (cookies off): the page then works without the saved copy.
  const storage = {
    getItem: (key: string) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key: string, value: string) => localStorage.setItem(key, value),
    removeItem: (key: string) => localStorage.removeItem(key),
  };
  // Spec 028 FR-011a: G4 opens at the distance the guest chose earlier in this browser session;
  // spec 036b FR-005: the filters apply in the page, and so does the remembered distance.
  if (document.querySelector("[data-benefits-list]")) {
    const remember = () => {
      try {
        return rememberedRadius(location.href, publicId, sessionStorage);
      } catch {
        // No session storage (private mode): the page keeps the address's distance.
        return null;
      }
    };
    const go = wireFilters(() => void remember());
    const to = remember();
    if (to) (go ?? ((href: string) => location.replace(href)))(to);
  }
  const benefits = createBenefits({ publicId, lang, text, api, storage, wireSheet, showSheet });
  const bookings = createBookings({ lang, text, api });
  void loadSession().then(async () => {
    if (!opening) settled();
    extraDates();
    // Spec 028: the stay link's own code and points; the property link keeps the page's view.
    const stayLink = Boolean(session && session.state !== "public");
    const me = await benefits(stayLink, session?.timeZone);
    // Spec 030: the booking button and form follow the same code; no session answer, no change.
    bookings(session ? stayLink : null, me);
    wireMyBookings(stayLink);
  });
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > HIDE_AFTER_MS) applyState();
  });
  window.addEventListener("online", () => void loadSession());
  window.addEventListener("offline", applyState);
  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }
}

start();
