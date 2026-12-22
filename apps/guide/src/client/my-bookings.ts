/**
 * The guest's bookings (spec 030 US3, FR-016 to FR-019, R1): what each card says, and the answers
 * the stay link may give. The list is filled by the page script only, after the API checks the
 * stay link, so a cached page never holds anyone's bookings. Extras merges it with the host's
 * requests under «Mis pedidos y reservas»; a house without extras shows it in Benefits as «Mis
 * reservas» (R5).
 */
import type { GuestBookingAction, GuestBookingView } from "@guidesk/contracts";
import { bookingDayLabel } from "./bookings.js";

type Text = (key: string, values?: Record<string, string | number>) => string;

/** C3: statuses read by meaning, never red for a decline. */
type BookingTone = "waiting" | "done" | "closed";

interface BookingCardAction {
  action: GuestBookingAction;
  label: string;
  /** Cancelling asks first (FR-019); answering a proposal doesn't (FR-018). */
  confirm: boolean;
}

export interface BookingCard {
  status: string;
  tone: BookingTone;
  /** «Fecha, hora · personas». */
  when: string;
  /** Why a booking was declined or cancelled; else empty. */
  reason: string;
  actions: BookingCardAction[];
}

const TONES: Record<GuestBookingView["status"], BookingTone> = {
  pending: "waiting",
  proposed: "waiting",
  confirmed: "done",
  came: "done",
  past: "closed",
  declined: "closed",
  unconfirmed: "closed",
  cancelled: "closed",
};

/** The proposal's time, with its day when it moves the booking to another date. */
function proposalLabel(view: GuestBookingView, lang: string): string {
  const proposal = view.proposal;
  if (!proposal) return "";
  if (proposal.date === view.date && proposal.time) return proposal.time;
  const day = bookingDayLabel(proposal.date, lang);
  return proposal.time ? `${day}, ${proposal.time}` : day;
}

export function bookingCard(view: GuestBookingView, text: Text, lang: string): BookingCard {
  const proposed = proposalLabel(view, lang);
  const party =
    view.party === null
      ? ""
      : view.party === 1
        ? text("benefits.booking.partyOne")
        : text("benefits.booking.partyOther", { count: view.party });
  const day = bookingDayLabel(view.date, lang);
  const actions: BookingCardAction[] = [];
  // A proposal is answered with «Aceptar {hora}» or «No me sirve», which also closes it.
  if (view.actions.includes("accept")) {
    actions.push(
      {
        action: "accept",
        label: text("benefits.booking.accept", { time: proposed }),
        confirm: false,
      },
      { action: "decline", label: text("benefits.booking.notForMe"), confirm: false },
    );
  } else if (view.actions.includes("cancel")) {
    actions.push({ action: "cancel", label: text("benefits.booking.cancel"), confirm: true });
  }
  return {
    status: text(`benefits.booking.status.${view.status}`, { time: proposed }),
    tone: TONES[view.status],
    when: [view.time ? `${day}, ${view.time}` : day, party].filter(Boolean).join(" · "),
    reason:
      (view.status === "declined" || view.status === "cancelled") && view.reason
        ? text(`benefits.booking.reasons.${view.reason}`)
        : "",
    actions,
  };
}

/** The API's refusals of an answer the card names (spec 039 adds the public example guide's). */
const ANSWER_REFUSALS = new Set(["too_late", "already_answered", "example_stay"]);

/** A refusal's text on the booking card; anything else reads as the generic one. */
export function answerErrorText(code: string | undefined, text: Text): string {
  return text(
    `benefits.booking.answerErrors.${code && ANSWER_REFUSALS.has(code) ? code : "generic"}`,
  );
}

type El = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  content?: string,
) => HTMLElementTagNameMap[K];

/**
 * The cards' DOM. `load` answers the stay's bookings, or an empty list for the property link and
 * on any failure; `item` draws one card whose buttons post the answer and call `changed` with the
 * updated booking, or with null when the list should be read again (FR-015's races).
 */
export function createMyBookings({
  publicId,
  lang,
  text,
  api,
  el,
  offline,
}: {
  publicId: string;
  lang: string;
  text: Text;
  api: (path: string, body?: object) => Promise<Response>;
  el: El;
  offline: () => boolean;
}) {
  async function load(): Promise<GuestBookingView[]> {
    try {
      const response = await api(`bookings?publicId=${publicId}`);
      return response.ok ? ((await response.json()) as GuestBookingView[]) : [];
    } catch {
      return [];
    }
  }

  function item(
    view: GuestBookingView,
    changed: (updated: GuestBookingView | null) => void,
  ): HTMLLIElement {
    const card = bookingCard(view, text, lang);
    const li = el("li", "card request booking");
    li.dataset.tone = card.tone;
    li.append(
      el("h3", "request-name", view.businessName),
      el("p", "muted", card.when),
      el("p", "request-status", card.status),
    );
    if (card.reason) li.append(el("p", "", card.reason));
    if (card.actions.length === 0) return li;
    const message = el("p", "error");
    message.setAttribute("role", "alert");
    const row = el("div", "booking-actions");
    const send = (action: GuestBookingAction) => {
      if (offline()) {
        message.textContent = text("benefits.booking.answerErrors.offline");
        return;
      }
      row.querySelectorAll("button").forEach((button) => (button.disabled = true));
      void api(`bookings/${view.id}/${action}`, { publicId })
        .then(async (response) => {
          if (response.ok) {
            changed((await response.json()) as GuestBookingView);
            return;
          }
          const problem = (await response.json().catch(() => ({}))) as { code?: string };
          message.textContent = answerErrorText(problem.code, text);
          if (problem.code === "too_late" || problem.code === "already_answered") {
            changed(null);
          }
        })
        .catch(() => {
          message.textContent = text("benefits.booking.answerErrors.generic");
        })
        .finally(() => {
          row.querySelectorAll("button").forEach((button) => (button.disabled = false));
        });
    };
    const ask = (action: GuestBookingAction) => {
      const question = el("p", "booking-ask", text("benefits.booking.cancelAsk"));
      const yes = el("button", "button-secondary", text("benefits.booking.cancelYes"));
      const no = el("button", "button-secondary", text("benefits.booking.cancelNo"));
      yes.type = "button";
      no.type = "button";
      yes.addEventListener("click", () => send(action));
      no.addEventListener("click", () => {
        row.replaceChildren(...buttons());
        row.querySelector("button")?.focus();
      });
      row.replaceChildren(question, yes, no);
      yes.focus();
    };
    const buttons = () =>
      card.actions.map(({ action, label, confirm }, index) => {
        const button = el(
          "button",
          index === 0 && !confirm ? "button-primary" : "button-secondary",
        );
        button.type = "button";
        button.textContent = label;
        button.addEventListener("click", () => (confirm ? ask(action) : send(action)));
        return button;
      });
    row.append(...buttons());
    li.append(row, message);
    return li;
  }

  return { load, item };
}
