/**
 * Spec 040 FR-H01 to FR-H04: the house link with Airbnb's reservation code (`?r=`). The script
 * takes the code out of the address at once, keeps it in this tab while it looks, asks the API for
 * a stay session, and opens the guide. A stay session the device already had gives way to the
 * code's; a code that isn't one takes the device back to that session's guide. A reservation not in the calendar yet is looked for again
 * after 30 s, 1 min, 2 min and 4 min, then the page says to come back later. The code goes in the
 * request's body only, never in an address the API sees.
 */

/** Seconds before each new look while the API answers «waiting» (FR-H03). */
export const RETRY_SECONDS = [30, 60, 120, 240] as const;

/** What the tab keeps while it looks: the code and how many «waiting» answers it had. */
export interface Pending {
  reference: string;
  waited: number;
}

const KEY = "guidesk_reservation";

/** The kept look for this house, or null (another house's, or not ours). */
export function readPending(raw: string | null, publicId: string): Pending | null {
  try {
    const value = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (
      value?.publicId === publicId &&
      typeof value.reference === "string" &&
      typeof value.waited === "number"
    ) {
      return { reference: value.reference, waited: value.waited };
    }
  } catch {
    // Not ours: nothing kept.
  }
  return null;
}

export type Answer =
  | { result: "open"; guideUrl: string; notice: string | null }
  | { result: "waiting" }
  | { result: "invalid" };

/** What the page does next with an answer, given the «waiting» answers before it. */
export function nextStep(
  answer: Answer,
  waited: number,
):
  | { kind: "open"; guideUrl: string; notice: string | null }
  | { kind: "retry"; seconds: number }
  | { kind: "not_found" }
  | { kind: "house" } {
  if (answer.result === "open") {
    return { kind: "open", guideUrl: answer.guideUrl, notice: answer.notice };
  }
  if (answer.result === "invalid") return { kind: "house" };
  const seconds = RETRY_SECONDS[waited];
  return seconds === undefined ? { kind: "not_found" } : { kind: "retry", seconds };
}

interface Deps {
  publicId: string;
  lang: string;
  text: (key: string) => string;
  api: (path: string, body?: object) => Promise<Response>;
  /** Called once the page settles on the house: the code opened nothing. */
  onHouse: () => void;
}

/**
 * Runs the look on a house page when the address carries `r`, or when this tab was still looking
 * before a reload. Does nothing anywhere else. True while it looks, so the page counts its open
 * only once it knows which guide it is (the stay's, after the redirect, or the house's).
 */
export function openReservation({ publicId, lang, text, api, onHouse }: Deps): boolean {
  const status = document.getElementById("reservation");
  const house = document.querySelector<HTMLElement>("[data-house-notice]");
  if (!status || !house) return false;
  const line = status.querySelector<HTMLElement>("[data-reservation-line]")!;
  const params = new URLSearchParams(location.search);
  const fromAddress = params.get("r");
  let pending: Pending | null;
  try {
    pending =
      fromAddress !== null
        ? { reference: fromAddress.trim().slice(0, 32), waited: 0 }
        : readPending(sessionStorage.getItem(KEY), publicId);
  } catch {
    // No session storage (private mode): the code from the address only, for this load.
    pending =
      fromAddress !== null ? { reference: fromAddress.trim().slice(0, 32), waited: 0 } : null;
  }
  if (fromAddress !== null) history.replaceState(null, "", `/g/${publicId}/${lang}`);
  if (!pending) return false;
  const store = (key: string, value: string | null) => {
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch {
      // Nothing kept: a reload shows the house.
    }
  };
  const keep = (value: Pending | null) =>
    store(KEY, value && JSON.stringify({ publicId, ...value }));
  const show = (message: string, houseToo: boolean) => {
    line.textContent = message;
    status.hidden = false;
    house.hidden = !houseToo;
  };
  const look = async (current: Pending): Promise<void> => {
    keep(current);
    let response: Response;
    try {
      response = await api("stay-sessions/reservation", {
        publicId,
        reference: current.reference,
      });
    } catch {
      return failed();
    }
    if (response.status === 429 || response.status >= 500) return failed();
    const step = nextStep(
      response.ok ? ((await response.json()) as Answer) : { result: "invalid" },
      current.waited,
    );
    if (step.kind === "open") {
      keep(null);
      store("guidesk_notice", step.notice);
      location.replace(step.guideUrl);
    } else if (step.kind === "house" && status.dataset.stayGuide) {
      // Not a code: the device keeps the stay it already had (FR-H02).
      keep(null);
      location.replace(status.dataset.stayGuide);
    } else if (step.kind === "retry") {
      show(text("reservation.waiting"), false);
      const next = { ...current, waited: current.waited + 1 };
      keep(next);
      setTimeout(() => void look(next), step.seconds * 1000);
    } else {
      keep(null);
      if (step.kind === "not_found") show(text("reservation.notFound"), true);
      else status.hidden = true;
      house.hidden = false;
      onHouse();
    }
  };
  const failed = () => {
    show(text("exchange.failed"), false);
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "button-primary";
    retry.textContent = text("exchange.retry");
    retry.addEventListener("click", () => location.reload());
    line.after(retry);
  };
  show(text("exchange.opening"), false);
  void look(pending);
  return true;
}
