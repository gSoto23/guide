/**
 * The in-guide chat (feature 005 research R10, budget 30 KB gzip with its styles). Loaded by the
 * page script on the first tap of Ask. It reads its strings from the page's JSON data block, shows
 * every message as plain text, and polls for replies: every 1.5 seconds while one is pending,
 * every 5 seconds otherwise, only while the chat is open (research R2, FR-007).
 */
import { WHATSAPP_GLYPH } from "@guidesk/ui/whatsapp-glyph";
import {
  emergencyCalls,
  handoffAction,
  type HandoffChannel,
  type HandoffContact,
} from "./handoff.js";

type Texts = Record<string, string>;

interface Section {
  id: string;
  title: string;
}

interface Message {
  seq: number;
  author: "guest" | "assistant";
  kind: "text" | "holding" | "emergency" | "pointer" | "greeting" | "pause";
  body: string;
  sections: Section[];
  emergency?: { number: string | null; text: string | null };
  handoff?: { channel: HandoffChannel | null };
}

/** Spec 026: the hand-off's channels and the urgent phone for the emergency card. */
type Contact = HandoffContact & { urgentPhone: string | null };

interface Chat {
  intro: {
    propertyName: string;
    hostName: string | null;
    emergencyNumber: string | null;
    suggestions: string[];
    contact: Contact;
  };
  conversation: { status: string; pending: boolean } | null;
  messages: Message[];
}

const MAX = 2000;
const FAST_MS = 1500;
const SLOW_MS = 5000;

const root = document.documentElement;
const publicId = root.dataset.publicId ?? "";
const lang = root.lang === "en" ? "en" : "es";
const block = document.getElementById("guest-texts");
const texts: Texts = block ? (JSON.parse(block.textContent ?? "{}") as Texts) : {};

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

function uuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Icons: the guide's line icons, drawn here so the chat ships no icon module --------------------------

const SVG = "http://www.w3.org/2000/svg";

function icon(paths: string[], size = 20): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  for (const [name, value] of Object.entries({
    class: "icon",
    viewBox: "0 0 24 24",
    width: String(size),
    height: String(size),
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
  })) {
    svg.setAttribute(name, value);
  }
  for (const d of paths) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/** Meta's WhatsApp glyph, unchanged, as `WhatsAppGlyph` draws it on the server (spec 026). */
function whatsappGlyph(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  for (const [name, value] of Object.entries({
    class: "whatsapp-glyph",
    viewBox: WHATSAPP_GLYPH.viewBox,
    width: "20",
    height: "20",
    "aria-hidden": "true",
    focusable: "false",
  })) {
    svg.setAttribute(name, value);
  }
  for (const d of WHATSAPP_GLYPH.paths) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("fill", WHATSAPP_GLYPH.fill);
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

const INFO = ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", "M12 11v5", "M12 8h.01"];
const CLOSE = ["M6 6l12 12", "M18 6L6 18"];
const ARROW_UP = ["M12 19V5", "M6 11l6-6 6 6"];
const COUNTER_FROM = 1800;

// The sheet (feature 023 FR-009) -------------------------------------------------------------------------

const dialog = el("dialog", "chat");
dialog.setAttribute("aria-labelledby", "chat-title");
const grabber = el("div", "chat-grabber");
grabber.setAttribute("aria-hidden", "true");
const head = el("div", "chat-head");
const info = el("button", "chat-icon chat-info");
info.type = "button";
info.setAttribute("aria-label", text("chat.info"));
info.setAttribute("aria-expanded", "false");
info.setAttribute("aria-controls", "chat-details");
info.append(icon(INFO, 22));
const heading = el("div", "chat-heading");
const avatar = el("span", "chat-avatar");
avatar.setAttribute("aria-hidden", "true");
const title = el("h2", "chat-title", text("chat.assistantName"));
title.id = "chat-title";
const subtitle = el("p", "chat-subtitle", text("chat.loading"));
heading.append(avatar, title, subtitle);
const close = el("button", "chat-icon chat-close");
close.type = "button";
close.setAttribute("aria-label", text("chat.close"));
close.append(icon(CLOSE, 16));
head.append(info, heading, close);

const body = el("div", "chat-body");
const intro = el("section", "chat-intro");
intro.hidden = true;
const details = el("div", "chat-details");
details.id = "chat-details";
details.hidden = true;
const log = el("div", "chat-log");
log.setAttribute("role", "list");
const typing = el("div", "chat-typing");
typing.hidden = true;
const dots = el("span", "chat-dots");
dots.setAttribute("aria-hidden", "true");
dots.append(el("i"), el("i"), el("i"));
typing.append(dots, el("span", "visually-hidden", text("chat.typing")));
// Complete replies are announced once (FR-005); the guest's own messages are not.
const live = el("p", "visually-hidden");
live.setAttribute("aria-live", "polite");
body.append(intro, log, typing, live);

const chips = el("div", "chat-chips");
chips.hidden = true;

const form = el("form", "chat-form");
const label = el("label", "visually-hidden", text("chat.label"));
label.htmlFor = "chat-input";
const field = el("div", "chat-field");
const input = el("textarea", "chat-input");
input.id = "chat-input";
input.rows = 1;
input.maxLength = MAX;
input.placeholder = text("chat.placeholder");
input.enterKeyHint = "send";
const send = el("button", "chat-send");
send.type = "submit";
send.setAttribute("aria-label", text("chat.send"));
send.append(icon(ARROW_UP, 20));
field.append(input, send);
const counter = el("p", "chat-counter");
counter.id = "chat-counter";
counter.hidden = true;
const status = el("p", "chat-status");
status.setAttribute("role", "alert");
status.hidden = true;
form.append(label, field, counter, status);
dialog.append(grabber, head, body, chips, form);
document.body.append(dialog);

let lastSeq = 0;
let loaded = false;
let pending = false;
let sending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let clientId = uuid();
let sentText = "";

function showStatus(message: string | null): void {
  status.textContent = message ?? "";
  status.hidden = !message;
}

/** The counter shows from 1,800 characters (feature 023); the field grows up to five lines. */
function updateCounter(): void {
  const count = [...input.value].length;
  const near = count >= COUNTER_FROM;
  counter.hidden = !near;
  counter.textContent = near ? text("chat.counter", { count }) : "";
  if (near) input.setAttribute("aria-describedby", counter.id);
  else input.removeAttribute("aria-describedby");
  form.dataset.empty = input.value.trim() ? "false" : "true";
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
}

function who(message: Message): string {
  return message.author === "guest" ? text("chat.you") : text("chat.assistant");
}

let contact: Contact = { whatsapp: null, email: null, urgentPhone: null };

function outLink(className: string, label: string, href: string): HTMLAnchorElement {
  const link = el("a", className, label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

/** Spec 026 (research R3): the card under a hand-off, with its button and the note. */
function handoffCard(channel: HandoffChannel | null): HTMLElement | null {
  const action = handoffAction(channel, contact);
  if (!action) return null;
  const card = el("div", "chat-handoff");
  if (action.kind === "platform") {
    card.append(
      outLink("button-secondary", text("chat.handoff.open", { channel: action.name }), action.url),
    );
  } else if (action.kind === "whatsapp") {
    const link = outLink("button-whatsapp", text("chat.handoff.whatsapp"), action.url);
    link.prepend(whatsappGlyph());
    card.append(link);
  } else if (action.kind === "email") {
    card.append(outLink("button-secondary", text("chat.handoff.email"), action.url));
  }
  card.append(el("p", "chat-muted", text("chat.handoff.note")));
  return card;
}

function render(message: Message): HTMLElement {
  const item = el("div", `chat-msg chat-msg-${message.author}`);
  item.setAttribute("role", "listitem");
  item.dataset.seq = String(message.seq);
  // Bubbles say who wrote them by side and color; the name stays for screen readers.
  item.append(el("p", "visually-hidden", who(message)));
  if (message.kind === "emergency") {
    const card = el("div", "chat-emergency");
    card.append(el("p", "chat-emergency-title", text("chat.emergencyTitle")));
    card.append(el("p", "chat-text", message.body));
    // Spec 026 US5 scenario 4: «Llamar al 911», then «Llamar a tu anfitrión».
    const number = message.emergency?.number ?? null;
    for (const call of emergencyCalls(number, contact.urgentPhone)) {
      const danger = call.key === "chat.call";
      const link = el(
        "a",
        danger ? "button-danger" : "button-secondary",
        text(call.key, { number: number ?? "" }),
      );
      link.href = call.href;
      card.append(link);
    }
    if (message.emergency?.text) card.append(el("p", "chat-text", message.emergency.text));
    item.append(card);
  } else {
    item.append(el("p", "chat-text", message.body));
  }
  if (message.kind === "holding") {
    const card = handoffCard(message.handoff?.channel ?? null);
    if (card) item.append(card);
  }
  if (message.sections.length > 0) {
    const source = el("p", "chat-source", `${text("chat.source")} `);
    message.sections.forEach((section, index) => {
      if (index > 0) source.append(", ");
      const link = el("a", undefined, section.title);
      link.href = `/g/${publicId}/${lang}/${section.id}`;
      source.append(link);
    });
    item.append(source);
  }
  return item;
}

function add(messages: Message[], announce: boolean): void {
  for (const message of messages) {
    if (message.seq <= lastSeq) continue;
    lastSeq = message.seq;
    log.append(render(message));
    if (message.author === "guest") chips.hidden = true;
    if (announce && message.author !== "guest") {
      live.textContent = `${who(message)}: ${message.body}`;
    }
  }
  body.scrollTop = body.scrollHeight;
}

function setPending(value: boolean): void {
  if (value && !pending) live.textContent = text("chat.typing");
  pending = value;
  typing.hidden = !value;
  if (value) body.scrollTop = body.scrollHeight;
}

function introOf(chat: Chat): void {
  const { propertyName, hostName, emergencyNumber, suggestions } = chat.intro;
  contact = chat.intro.contact;
  subtitle.textContent = propertyName;
  avatar.textContent = [...propertyName.trim()][0]?.toUpperCase() ?? "";
  // Feature 023: one welcome line; emergency, platform, and privacy wait behind the ⓘ button.
  intro.replaceChildren(el("p", "chat-welcome", text("chat.welcome")), details);
  details.replaceChildren(
    el(
      "p",
      undefined,
      hostName
        ? text("chat.intro", { property: propertyName, host: hostName })
        : text("chat.introNoHost", { property: propertyName }),
    ),
  );
  intro.hidden = false;
  if (emergencyNumber) {
    const line = el("p", "chat-details-emergency");
    const call = el("a", undefined, text("chat.introEmergency", { number: emergencyNumber }));
    call.href = `tel:${emergencyNumber.replace(/[^\d+]/g, "")}`;
    line.append(call);
    details.append(line);
  }
  details.append(el("p", "chat-muted", text("chat.introPlatform")));
  // Feature 014 FR-010: the privacy policy, on the portal, in a new tab.
  const privacyHref = root.dataset.privacyHref;
  if (privacyHref) {
    const line = el("p", "chat-muted");
    const link = el("a", undefined, text("privacy.link"));
    link.href = privacyHref;
    link.target = "_blank";
    link.rel = "noopener";
    line.append(link);
    details.append(line);
  }
  const asks = suggestions.map((key) => text(`chat.suggestions.${key}`)).filter(Boolean);
  chips.replaceChildren();
  chips.setAttribute("aria-label", text("chat.suggestionsTitle"));
  chips.setAttribute("role", "group");
  for (const ask of asks) {
    const button = el("button", "chat-chip", ask);
    button.type = "button";
    button.addEventListener("click", () => void submit(ask));
    chips.append(button);
  }
  chips.hidden = asks.length === 0 || chat.messages.some((message) => message.author === "guest");
}

function schedule(): void {
  clearTimeout(timer);
  if (!dialog.open) return;
  timer = setTimeout(() => void poll(), pending ? FAST_MS : SLOW_MS);
}

async function poll(): Promise<void> {
  if (!navigator.onLine) {
    showStatus(text("chat.offline"));
    schedule();
    return;
  }
  try {
    const after = loaded ? `&after=${lastSeq}` : "";
    const response = await fetch(`/api/v1/guest/chat?publicId=${publicId}${after}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.status === 404) {
      showStatus(text("chat.unavailable"));
      form.hidden = true;
      return;
    }
    if (response.ok) {
      const chat = (await response.json()) as Chat;
      if (!loaded) introOf(chat);
      add(chat.messages, loaded);
      loaded = true;
      setPending(chat.conversation?.pending ?? false);
      if (status.textContent === text("chat.offline")) showStatus(null);
    }
  } catch {
    // Network hiccup: try again on the next tick.
  }
  schedule();
}

async function submit(value: string): Promise<void> {
  const message = value.trim();
  if (!message || sending) return;
  if ([...message].length > MAX) {
    showStatus(text("chat.tooLong"));
    return;
  }
  // A retry of the same text keeps its ID, so the server stores it once.
  if (message !== sentText) {
    clientId = uuid();
    sentText = message;
  }
  sending = true;
  send.disabled = true;
  showStatus(null);
  try {
    const response = await fetch("/api/v1/guest/chat/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ publicId, text: message, language: lang, clientId }),
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.status === 202) {
      const result = (await response.json()) as { message: Message; pending: boolean };
      add([result.message], false);
      setPending(result.pending);
      if (input.value.trim() === message) input.value = "";
      sentText = "";
      updateCounter();
    } else if (response.status === 429) {
      const problem = (await response.json().catch(() => ({}))) as { retryAfterSeconds?: number };
      const minutes = Math.max(1, Math.ceil((problem.retryAfterSeconds ?? 600) / 60));
      showStatus(text("chat.paused", { minutes }));
    } else if (response.status === 422) {
      showStatus(text("chat.tooLong"));
    } else if (response.status === 404) {
      showStatus(text("chat.unavailable"));
    } else {
      showStatus(text("chat.error"));
    }
  } catch {
    showStatus(text("chat.error"));
  } finally {
    sending = false;
    send.disabled = false;
  }
  schedule();
}

/** Spec 036b FR-011: from 1024 px the chat is a side panel beside the page, which stays usable. */
const SIDE = "(min-width: 64rem)";

function open(): void {
  if (!dialog.open) {
    if (matchMedia(SIDE).matches) {
      dialog.show();
      document.documentElement.classList.add("chat-open");
    } else if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  input.focus();
  void poll();
}

function shut(): void {
  clearTimeout(timer);
  if (dialog.open) dialog.close();
  // The control that opened it, or the first Chat the page shows.
  const opener =
    document.querySelector<HTMLElement>("[data-ask-opener]") ??
    Array.from(document.querySelectorAll<HTMLElement>("button[data-ask]")).find(
      (ask) => ask.offsetParent !== null,
    );
  opener?.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void submit(input.value);
});
input.addEventListener("input", updateCounter);
input.addEventListener("keydown", (event) => {
  // Enter sends; Shift+Enter makes a new line.
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void submit(input.value);
  }
});
close.addEventListener("click", shut);
info.addEventListener("click", () => {
  const expanded = info.getAttribute("aria-expanded") !== "true";
  info.setAttribute("aria-expanded", String(expanded));
  details.hidden = !expanded;
});
// Pulling the sheet down by its header closes it, like iOS.
let pullFrom = -1;
head.addEventListener("touchstart", (event) => (pullFrom = event.touches[0]?.clientY ?? -1), {
  passive: true,
});
head.addEventListener(
  "touchmove",
  (event) => {
    if (pullFrom < 0) return;
    const pulled = (event.touches[0]?.clientY ?? pullFrom) - pullFrom;
    dialog.style.transform = pulled > 0 ? `translateY(${pulled}px)` : "";
  },
  { passive: true },
);
head.addEventListener("touchend", (event) => {
  if (pullFrom < 0) return;
  const pulled = (event.changedTouches[0]?.clientY ?? pullFrom) - pullFrom;
  pullFrom = -1;
  dialog.style.transform = "";
  if (pulled > 110) shut();
});
dialog.addEventListener("close", () => {
  clearTimeout(timer);
  document.documentElement.classList.remove("chat-open");
});
// Esc closes the panel as it closes the modal sheet, and both give focus back.
dialog.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.isComposing) return;
  event.preventDefault();
  shut();
});
document.addEventListener("guidesk:ask", open);
window.addEventListener("online", () => dialog.open && void poll());
updateCounter();
open();
