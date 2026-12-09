/**
 * Guidesk Benefits on the stay link (spec 028 research R8): the page is the property link's view;
 * this asks `benefits/me` for the stay's own code and points, fills the page, keeps the code for
 * offline use (FR-018, SEC-04: the code only, never access codes or points), and sends
 * missing-purchase reports (FR-023). The QR is built with `createElementNS` from checked path data.
 */
import type { CodeState, GuestBenefitsMe, QrData } from "@guidesk/contracts";

type Text = (key: string, values?: Record<string, string | number>) => string;

/** The shared `QR_PATH_PATTERN` (contracts), kept here so the bundle carries no schema code. */
export const QR_PATH = /^[MhvVHz0-9 ]+$/;
const CODE = /^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SVG = "http://www.w3.org/2000/svg";

export const storageKey = (publicId: string) => `guidesk_benefits_${publicId}`;

/** The code spelled for screen readers, as `formatBenefitCodeForSpeech` (domain) does. */
export function spelled(code: string): string {
  return code
    .split("-")
    .map((group) => group.split("").join(" "))
    .join(", ");
}

/** What the phone keeps: the code state alone, copied field by field (SEC-04). */
export function offlineCopy(code: CodeState): string {
  switch (code.state) {
    case "active":
      return JSON.stringify({
        state: "active",
        code: code.code,
        validUntil: code.validUntil,
        qr: { size: code.qr.size, path: code.qr.path },
      });
    case "upcoming":
      return JSON.stringify({ state: "upcoming", validFrom: code.validFrom });
    case "expired":
      return JSON.stringify({ state: "expired", validUntil: code.validUntil });
    default:
      return JSON.stringify({ state: "none" });
  }
}

/** The kept copy, or null when it is missing or not a code state this script would draw. */
export function readCopy(raw: string | null): CodeState | null {
  try {
    const value = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (!value) return null;
    if (value.state === "active") {
      const qr = value.qr as Partial<QrData> | undefined;
      const valid =
        typeof value.code === "string" &&
        CODE.test(value.code) &&
        typeof value.validUntil === "string" &&
        DAY.test(value.validUntil) &&
        typeof qr?.path === "string" &&
        QR_PATH.test(qr.path) &&
        Number.isInteger(qr.size);
      return valid ? offlineCode(value) : null;
    }
    if (value.state === "expired" && typeof value.validUntil === "string") {
      return DAY.test(value.validUntil) ? { state: "expired", validUntil: value.validUntil } : null;
    }
    return value.state === "upcoming" || value.state === "none" ? { state: "none" } : null;
  } catch {
    return null;
  }
}

function offlineCode(value: Record<string, unknown>): CodeState {
  const qr = value.qr as QrData;
  return {
    state: "active",
    code: value.code as string,
    validUntil: value.validUntil as string,
    qr: { size: qr.size, path: qr.path },
  };
}

/** Points needed for a souvenir, or 0 when the balance covers it. */
export const shortfall = (points: number, balance: number) => Math.max(0, points - balance);

export interface BenefitsDeps {
  publicId: string;
  lang: string;
  text: Text;
  api: (path: string, body?: object) => Promise<Response>;
  storage: Pick<Storage, "getItem" | "setItem">;
}

export function createBenefits({ publicId, lang, text, api, storage }: BenefitsDeps) {
  const day = (date: string) =>
    new Intl.DateTimeFormat(lang === "es" ? "es-CR" : "en-US", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${date}T12:00:00Z`));
  const points = (count: number, one: string, other: string) =>
    count === 1 ? text(one) : text(other, { count });
  const all = <T extends Element>(selector: string) =>
    Array.from(document.querySelectorAll<T>(selector));
  const node = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, content = "") => {
    const created = document.createElement(tag);
    created.className = className;
    created.textContent = content;
    return created;
  };

  function qrImage(qr: QrData): SVGSVGElement | null {
    if (!QR_PATH.test(qr.path) || !Number.isInteger(qr.size) || qr.size <= 0) return null;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "qr");
    svg.setAttribute("viewBox", `0 0 ${qr.size} ${qr.size}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", text("benefits.qrLabel"));
    svg.setAttribute("shape-rendering", "crispEdges");
    const back = document.createElementNS(SVG, "rect");
    back.setAttribute("width", String(qr.size));
    back.setAttribute("height", String(qr.size));
    back.setAttribute("fill", "#fff");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", qr.path);
    path.setAttribute("fill", "#000");
    svg.append(back, path);
    return svg;
  }

  /** The card's content for one code state, as the server draws it (`BenefitsCode`). */
  function codeCard(card: HTMLElement, code: CodeState): void {
    const variant = card.dataset.benefitsCode ?? "full";
    const parts: Node[] = [];
    if (code.state === "active") {
      const image = variant === "compact" ? null : qrImage(code.qr);
      if (image) parts.push(image);
      const value = node(
        "p",
        variant === "large" ? "benefit-code benefit-code-large" : "benefit-code",
      );
      const shown = node("span", "", code.code);
      shown.setAttribute("aria-hidden", "true");
      shown.setAttribute("translate", "no");
      value.append(
        shown,
        node(
          "span",
          "visually-hidden",
          text("benefits.codeSpelled", { characters: spelled(code.code) }),
        ),
      );
      parts.push(
        value,
        node("p", "benefit-valid", text("benefits.validUntil", { date: day(code.validUntil) })),
      );
      if (variant === "full") {
        const notes = node("ul", "benefit-notes");
        notes.append(
          node("li", "", text("benefits.oneCode")),
          node("li", "", text("benefits.showAtTill")),
        );
        parts.push(notes);
      }
    } else if (code.state === "expired") {
      parts.push(
        node("p", "benefit-valid", text("benefits.expired", { date: day(code.validUntil) })),
      );
    } else {
      parts.push(node("p", "muted", text("benefits.duringStay")));
    }
    card.replaceChildren(...parts);
  }

  function showCode(code: CodeState): void {
    all<HTMLElement>("[data-benefits-code]").forEach((card) => codeCard(card, code));
    const active = code.state === "active";
    all<HTMLElement>("[data-benefits-active]").forEach((item) => (item.hidden = !active));
    all<HTMLElement>("[data-benefits-inactive]").forEach((item) => {
      item.hidden = active;
      item.textContent =
        code.state === "expired"
          ? text("benefits.expired", { date: day(code.validUntil) })
          : text("benefits.duringStay");
    });
    all<HTMLElement>("[data-benefits-redeem]").forEach((item) => {
      if (active) item.textContent = text("benefits.redeemBefore", { date: day(code.validUntil) });
    });
  }

  function showPoints(me: GuestBenefitsMe): void {
    const balance = me.points.balance;
    const have = points(balance, "benefits.youHaveOne", "benefits.youHaveOther");
    all<HTMLElement>("[data-benefits-points], [data-benefits-balance]").forEach(
      (item) => (item.textContent = have),
    );
    all<HTMLElement>("[data-benefits-stay]").forEach((item) => (item.hidden = false));
    all<HTMLElement>("[data-benefits-missing]").forEach((item) => {
      const missing = shortfall(Number(item.dataset.benefitsMissing), balance);
      item.hidden = missing === 0;
      item.textContent = missing ? text("benefits.missingPoints", { count: missing }) : "";
    });
    const list = document.querySelector<HTMLElement>("[data-benefits-entries]");
    if (list) {
      list.replaceChildren(
        ...me.points.entries.map((entry) => {
          const row = node("li", "row points-entry");
          const label = entry.kind === "purchase" ? "benefits.purchase" : "benefits.redemption";
          const amount = points(
            Math.abs(entry.points),
            "benefits.pointsOne",
            "benefits.pointsOther",
          );
          row.append(
            node("span", "row-title", entry.businessName ?? text(label)),
            node("span", "muted", day(entry.createdAt.slice(0, 10))),
            node("span", "points-amount", `${entry.kind === "purchase" ? "+" : "−"}${amount}`),
          );
          return row;
        }),
      );
    }
    const empty = document.querySelector<HTMLElement>("[data-benefits-empty]");
    if (empty) empty.hidden = me.points.entries.length > 0;
    const report = document.querySelector<HTMLButtonElement>("[data-benefits-report]");
    if (report) report.hidden = !me.canReport;
    const expired = document.querySelector<HTMLElement>("[data-report-expired]");
    if (expired) expired.hidden = me.canReport || me.code.state !== "expired";
  }

  /** «¿Falta una compra?»: the sheet opens from Mis puntos and sends one report (FR-023). */
  function wireReport(me: GuestBenefitsMe, checkInDate: string | undefined): void {
    const button = document.querySelector<HTMLButtonElement>("[data-benefits-report]");
    const sheet = document.getElementById("report-sheet");
    const form = document.getElementById("report-form");
    if (!button || !(sheet instanceof HTMLDialogElement) || !(form instanceof HTMLFormElement)) {
      return;
    }
    const select = form.elements.namedItem("businessId") as HTMLSelectElement;
    const date = form.elements.namedItem("purchaseDate") as HTMLInputElement;
    const error = form.querySelector<HTMLElement>("[data-report-error]")!;
    const status = sheet.querySelector<HTMLElement>("[data-report-status]")!;
    select.append(
      ...me.businesses.map((business) => {
        const option = document.createElement("option");
        option.value = business.id;
        option.textContent = business.name;
        return option;
      }),
    );
    const today = new Date().toISOString().slice(0, 10);
    if (checkInDate && DAY.test(checkInDate)) date.min = checkInDate;
    date.max =
      me.code.state === "active" && me.code.validUntil < today ? me.code.validUntil : today;
    button.addEventListener("click", () => {
      form.hidden = false;
      status.textContent = "";
      sheet.showModal();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const note = String(data.get("note") ?? "").trim();
      error.hidden = true;
      void (async () => {
        let message = text("benefits.missingError");
        try {
          const response = await api("benefits/missing-purchases", {
            publicId,
            businessId: String(data.get("businessId") ?? ""),
            purchaseDate: String(data.get("purchaseDate") ?? ""),
            approxAmountCrc: Number(data.get("approxAmountCrc")),
            ...(note ? { note } : {}),
          });
          if (response.ok) {
            form.reset();
            form.hidden = true;
            status.textContent = text("benefits.missingSent");
            return;
          }
          const problem = (await response.json().catch(() => ({}))) as {
            code?: string;
            fields?: Record<string, string[]>;
          };
          const field = Object.values(problem.fields ?? {})[0]?.[0];
          if (field && text(`benefits.errors.${field}`)) message = text(`benefits.errors.${field}`);
          else if (problem.code === "report_limit") message = text("benefits.missingLimit");
          else if (problem.code === "rate_limited") message = text("benefits.missingTooMany");
          else if (problem.code === "code_not_valid") message = text("benefits.missingExpired");
        } catch {
          // Offline or the request failed: the generic message.
        }
        error.textContent = message;
        error.hidden = false;
      })();
    });
  }

  /**
   * After the session check: on the stay link, the stay's own code and points; offline, the kept
   * code. The property link keeps the server's view.
   */
  return async function start(stayLink: boolean, checkInDate: string | undefined): Promise<void> {
    if (
      !document.querySelector(
        "[data-benefits-code], [data-benefits-points], [data-benefits-balance]",
      )
    ) {
      return;
    }
    if (!stayLink) {
      if (navigator.onLine) return;
      const kept = readCopy(storage.getItem(storageKey(publicId)));
      if (kept) showCode(kept);
      return;
    }
    let response: Response;
    try {
      response = await api(`benefits/me?publicId=${publicId}`);
    } catch {
      const kept = readCopy(storage.getItem(storageKey(publicId)));
      if (kept) showCode(kept);
      return;
    }
    if (!response.ok) return;
    const me = (await response.json()) as GuestBenefitsMe;
    try {
      storage.setItem(storageKey(publicId), offlineCopy(me.code));
    } catch {
      // Storage full or blocked: the page still shows the code.
    }
    showCode(me.code);
    showPoints(me);
    wireReport(me, checkInDate);
  };
}
