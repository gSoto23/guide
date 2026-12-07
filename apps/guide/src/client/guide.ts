/**
 * The guest guide's only script (feature 004 contracts/guide-web.md, budget 15 KB gzip). Pages
 * work without it except Show code and the confirmation form. It reads its strings from the
 * page's JSON data block, never from a bundled catalog, and never stores a locked value.
 */
type Texts = Record<string, string>;

interface Session {
  state: "public" | "before" | "inside" | "ended";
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

function formatInstant(iso: string, timeZone: string | undefined): string {
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  };
  const date = new Date(iso);
  const inProperty = new Intl.DateTimeFormat(lang, {
    ...options,
    timeZone,
    timeZoneName: "short",
  }).format(date);
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timeZone || device === timeZone) return inProperty;
  const local = new Intl.DateTimeFormat(lang, { ...options, timeZoneName: "short" }).format(date);
  return `${inProperty} (${text("stay.deviceTime", { time: local })})`;
}

function formatDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(lang, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

// Copy buttons -------------------------------------------------------------------------------------

function wireCopy(button: HTMLButtonElement): void {
  if (!navigator.clipboard) return;
  button.hidden = false;
  // Feature 023: "Copy password" keeps its icon; only the label's text changes.
  const label = button.querySelector("span") ?? button;
  const idle = label.textContent ?? "";
  const done = button.dataset.copied ?? text("copy.copied");
  button.addEventListener("click", () => {
    void navigator.clipboard.writeText(button.dataset.copy ?? "").then(() => {
      label.textContent = done || idle;
      setTimeout(() => (label.textContent = idle), 2000);
    });
  });
}

// Locked fields ------------------------------------------------------------------------------------

const fields = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>(".locked[data-field-id]"));

function setStatus(field: HTMLElement, message: string): void {
  const status = field.querySelector<HTMLElement>(".locked-status");
  if (status) status.textContent = message;
}

function clearValue(field: HTMLElement): void {
  field.querySelector(".locked-reveal")?.remove();
}

function showButton(field: HTMLElement): void {
  if (field.querySelector(".locked-show")) return;
  const button = el("button", "button-primary locked-show", text("locked.show"));
  button.type = "button";
  button.addEventListener("click", () => void reveal(field, button));
  field.querySelector(".locked-status")?.after(button);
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

function stayCard(): void {
  const card = document.getElementById("stay-card");
  if (!card) return;
  const stay = session?.stay;
  if (!stay || (session?.state !== "before" && session?.state !== "inside")) {
    card.hidden = true;
    return;
  }
  const checkIn = `${formatDay(stay.checkInDate)}${stay.checkInTime ? `, ${stay.checkInTime}` : ""}`;
  const checkout = `${formatDay(stay.checkoutDate)}${stay.checkoutTime ? `, ${stay.checkoutTime}` : ""}`;
  card.replaceChildren(
    el("h2", "card-title", text("stay.title")),
    el("p", "", text("stay.dates", { checkIn, checkout })),
  );
  card.hidden = false;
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
      box.append(shown, copy, el("span", "locked-note", text("locked.viewed")));
      field.querySelector(".locked-status")?.after(box);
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
  stayCard();
}

function countOpen(): void {
  if (!publicId) return;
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

// Explore (feature 009 research R8, R9) -------------------------------------------------------------

function onceToday(key: string): boolean {
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(key) === today) return false;
    localStorage.setItem(key, today);
    return true;
  } catch {
    return false;
  }
}

function wireExplore(): void {
  const page = document.querySelector<HTMLElement>("[data-explore-page]");
  if (!page || !publicId) return;
  if (page.dataset.explorePage === "list" && onceToday(`guidesk_explore_open:${publicId}`)) {
    void api("opens", { publicId, kind: "explore" }).catch(() => undefined);
  }
  const links = document.querySelectorAll<HTMLAnchorElement>("a[data-experience-ref]");
  links.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (!navigator.onLine) {
        event.preventDefault();
        return;
      }
      // The first tap per experience and day is marked for counting; nothing about the guest is.
      if (!onceToday(`guidesk_click:${publicId}:${link.dataset.experienceRef ?? ""}`)) return;
      const url = new URL(link.href);
      url.searchParams.set("c", "1");
      link.href = url.toString();
      setTimeout(() => {
        url.searchParams.delete("c");
        link.href = url.toString();
      }, 0);
    });
  });
  const sync = () => {
    const offline = !navigator.onLine;
    links.forEach((link) => {
      if (offline) link.setAttribute("aria-disabled", "true");
      else link.removeAttribute("aria-disabled");
    });
    document.querySelectorAll<HTMLElement>("[data-book-offline]").forEach((note) => {
      note.hidden = !offline;
    });
  };
  sync();
  window.addEventListener("online", sync);
  window.addEventListener("offline", sync);
}

// Extras (feature 008 research R6): the stay's requests, the form, and Cancel -----------------------

interface ExtraRequest {
  id: string;
  extraId: string | null;
  name: string;
  price: number;
  currency: string;
  requestedDate: string | null;
  requestedTime: string | null;
  quantity: number;
  status: string;
  reasonCode: string | null;
  reasonText: string | null;
  /** Feature 013: null when online payment isn't possible for this request. */
  payment: {
    state: "payable" | "open" | "paid" | "partially_refunded" | "refunded" | "disputed";
    amountMinor: number;
    currency: string;
    refundedMinor: number;
    reference: string | null;
  } | null;
}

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
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: session?.timeZone }).format(
    new Date(),
  );
  const arrival = card.dataset.dateRange === "before_arrival";
  input.min = arrival || stay.checkInDate < today ? today : stay.checkInDate;
  input.max = arrival ? stay.checkInDate : stay.checkoutDate;
}

function wireExtras(): void {
  if (!document.querySelector("[data-extras-page]") || !publicId) return;
  const box = document.querySelector<HTMLElement>("[data-extra-requests]");
  const card = document.querySelector<HTMLElement>("[data-extra-request]");
  const form = card?.querySelector<HTMLFormElement>("form");
  const note = card?.querySelector<HTMLElement>("[data-request-note]");
  const verify = card?.querySelector<HTMLButtonElement>("[data-request-verify]");
  const error = card?.querySelector<HTMLElement>("[data-request-error]");
  const done = card?.querySelector<HTMLElement>("[data-request-status]");
  const submit = form?.querySelector<HTMLButtonElement>("button[type=submit]");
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

  // Feature 013: Pay opens the provider's page; the guide only shows "paid" once the provider
  // confirms it to Guidesk (the return alone never does).
  const payButton = (request: ExtraRequest, message: HTMLElement) => {
    const payment = request.payment!;
    const amount = money(payment.amountMinor / 100, payment.currency);
    const button = el("button", "button", text("extras.payment.pay", { amount }));
    button.type = "button";
    button.disabled = offline();
    button.addEventListener("click", () => {
      button.disabled = true;
      message.textContent = text("extras.payment.redirecting");
      void api(`extras/requests/${request.id}/checkout?lang=${lang}`, { publicId })
        .then(async (response) => {
          if (response.ok) {
            const { checkoutUrl } = (await response.json()) as { checkoutUrl: string };
            window.location.assign(checkoutUrl);
            return;
          }
          const problem = (await response.json().catch(() => ({}))) as { code?: string };
          message.textContent =
            text(`extras.payment.errors.${problem.code ?? ""}`) || text("extras.errors.generic");
          if (problem.code === "not_payable" || problem.code === "already_paid") await load();
          button.disabled = false;
        })
        .catch(() => {
          message.textContent = text(offline() ? "extras.errors.offline" : "extras.errors.generic");
          button.disabled = false;
        });
    });
    return button;
  };

  const paymentPart = (request: ExtraRequest): HTMLElement[] => {
    const payment = request.payment;
    if (!payment) return [];
    const amount = money(payment.amountMinor / 100, payment.currency);
    if (payment.state === "payable" || payment.state === "open") {
      const message = el("p", "error");
      message.setAttribute("role", "alert");
      return [
        el("p", "muted", text("extras.payment.total", { amount })),
        ...(payment.state === "open" ? [el("p", "muted", text("extras.payment.open"))] : []),
        payButton(request, message),
        message,
      ];
    }
    const parts = [el("p", "request-paid", text("extras.payment.paid", { amount }))];
    if (payment.refundedMinor > 0) {
      const refunded = money(payment.refundedMinor / 100, payment.currency);
      parts.push(el("p", "", text("extras.payment.refunded", { amount: refunded })));
    }
    if (payment.state === "disputed") parts.push(el("p", "", text("extras.payment.disputed")));
    if (payment.reference) {
      parts.push(
        el("p", "muted", text("extras.payment.reference", { reference: payment.reference })),
      );
    }
    return parts;
  };

  const item = (request: ExtraRequest) => {
    const li = el("li", "card request");
    li.dataset.status = request.status;
    const name = request.quantity > 1 ? `${request.name} × ${request.quantity}` : request.name;
    const when = request.requestedDate
      ? `${formatDay(request.requestedDate)}${request.requestedTime ? `, ${request.requestedTime}` : ""}`
      : "";
    li.append(
      el("h3", "request-name", name),
      el("p", "muted", [when, money(request.price, request.currency)].filter(Boolean).join(" · ")),
      el(
        "p",
        "request-status",
        text(
          request.payment && request.status === "confirmed"
            ? "extras.status.confirmed_payable"
            : `extras.status.${request.status}`,
        ),
      ),
    );
    const reason = [
      request.reasonCode ? text(`extras.reasons.${request.reasonCode}`) : "",
      request.reasonText ?? "",
    ].filter(Boolean);
    if (reason.length > 0) li.append(el("p", "", reason.join(" ")));
    const charged = text(`extras.statusNote.${request.status}`);
    if (charged) li.append(el("p", "muted", charged));
    li.append(...paymentPart(request));
    if (request.status === "waiting" && state?.canRequest) {
      const message = el("p", "error");
      message.setAttribute("role", "alert");
      li.append(cancelButton(request, message), message);
    }
    return li;
  };

  const render = () => {
    if (!box) return;
    const only = box.dataset.extraFilter;
    const shown = (state?.requests ?? []).filter((request) => !only || request.extraId === only);
    box.querySelector("ul")?.replaceChildren(...shown.map(item));
    box.hidden = shown.length === 0;
  };

  const applyForm = () => {
    if (!form || !note || !submit) return;
    const allowed = Boolean(state?.canRequest);
    form.hidden = !allowed;
    note.hidden = allowed;
    note.textContent =
      !state && offline()
        ? text("extras.offline")
        : text(`extras.blocked.${state?.reason ?? ""}`) || text("extras.blocked.no_session");
    if (verify) verify.hidden = state?.reason !== "verify";
    submit.disabled = offline();
    const offlineNote = form.querySelector<HTMLElement>("[data-request-offline]");
    if (offlineNote) offlineNote.hidden = !offline();
  };

  async function load(): Promise<void> {
    try {
      const response = await api(`extras/requests?publicId=${publicId}&lang=${lang}`);
      state = response.ok ? ((await response.json()) as ExtraRequests) : null;
    } catch {
      state = null;
    }
    render();
    applyForm();
  }

  verify?.addEventListener("click", () => openVerify(() => void load()));
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!card || !error || !submit) return;
    if (offline()) {
      error.textContent = text("extras.errors.offline");
      return;
    }
    const data = new FormData(form);
    const body: Record<string, unknown> = {
      publicId,
      extraId: card.dataset.extraId,
      quantity: Number(data.get("quantity") ?? 1),
    };
    for (const key of ["date", "time", "note"]) {
      const value = String(data.get(key) ?? "").trim();
      if (value) body[key] = value;
    }
    submit.disabled = true;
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
          if (done) {
            done.textContent = text(
              created.status === "confirmed" ? "extras.sentConfirmed" : "extras.sent",
            );
          }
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
        submit.disabled = offline();
      });
  });
  window.addEventListener("online", () => void load());
  // Back from the provider's page: wait for its confirmation (a few checks), never assume it.
  if (new URLSearchParams(window.location.search).has("payment")) {
    if (done) done.textContent = text("extras.payment.processing");
    let checks = 0;
    const recheck = () => {
      checks += 1;
      void load().then(() => {
        const pending = (state?.requests ?? []).some((r) => r.payment?.state === "open");
        if (!pending && done) done.textContent = "";
        else if (checks < 6) setTimeout(recheck, 2000);
      });
    };
    setTimeout(recheck, 1500);
  }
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
  box.textContent = text(notice === "device_limit" ? "notice.deviceLimit" : "notice.ended");
  box.hidden = false;
}

function offlineBanner(): void {
  const at = root.dataset.offlineAt;
  const box = document.getElementById("offline-banner");
  if (!at || !box) return;
  const time = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }).format(
    new Date(at),
  );
  box.textContent = text("offline.banner", { time });
  box.hidden = false;
}

// Stay link exchange (research R5) -------------------------------------------------------------------

async function exchange(container: HTMLElement): Promise<void> {
  const token = location.pathname.split("/")[2] ?? "";
  try {
    const response = await api("stay-sessions", { token });
    if (response.ok) {
      const result = (await response.json()) as { guideUrl: string; notice: string | null };
      if (result.notice) sessionStorage.setItem("guidesk_notice", result.notice);
      location.replace(result.guideUrl);
      return;
    }
    if (response.status === 404) {
      location.replace("/g/unavailable");
      return;
    }
  } catch {
    // Network failure: offer a retry below.
  }
  const retry = el("button", "button-primary", text("exchange.retry"));
  retry.type = "button";
  retry.addEventListener("click", () => location.reload());
  container.append(el("p", "lead", text("exchange.failed")), retry);
}

// The chat (feature 005 research R10): its script and styles load on the first tap ---------------------

function wireAsk(): void {
  const ask = document.getElementById("ask") as HTMLButtonElement | null;
  if (!ask || !publicId) return;
  ask.hidden = false;
  let loaded = false;
  ask.addEventListener("click", () => {
    if (loaded) {
      document.dispatchEvent(new Event("guidesk:ask"));
      return;
    }
    loaded = true;
    const style = el("link");
    style.rel = "stylesheet";
    style.href = ask.dataset.chatStyle ?? "";
    document.head.append(style);
    const script = el("script");
    script.src = ask.dataset.chatScript ?? "";
    script.defer = true;
    script.addEventListener("error", () => (loaded = false));
    document.head.append(script);
  });
}

// Bottom sheets (feature 023 FR-006): their links lead to the section or anchor without scripts ------

function wireSheets(): void {
  document.querySelectorAll<HTMLAnchorElement>("a[data-sheet]").forEach((link) => {
    const sheet = document.getElementById(link.dataset.sheet ?? "");
    if (!(sheet instanceof HTMLDialogElement) || typeof sheet.showModal !== "function") return;
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      sheet.showModal();
    });
  });
  document.querySelectorAll<HTMLDialogElement>("dialog.sheet").forEach((sheet) => {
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
  });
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
  wireSheets();
  wireAsk();
  wireExplore();
  wireExtras();
  void loadSession().then(() => {
    countOpen();
    extraDates();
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
