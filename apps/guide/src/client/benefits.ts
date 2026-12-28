/**
 * Guidesk Benefits on the stay link (spec 028 research R8): the page is the property link's view;
 * this asks `benefits/me` for the stay's own code and points, fills the page, keeps the code for
 * offline use (FR-018, SEC-04: the code only, never access codes or points), and sends
 * missing-purchase reports (FR-023). The QR is built with `createElementNS` from checked path data.
 */
import type { CodeState, GuestBenefitsMe, QrData } from "@guidesk/contracts";
import { yearShown } from "@guidesk/domain/time-text";

type Text = (key: string, values?: Record<string, string | number>) => string;

/** The shared `QR_PATH_PATTERN` (contracts), kept here so the bundle carries no schema code. */
export const QR_PATH = /^[MhvVHz0-9 ]+$/;
/** The domain's `BENEFIT_CODE_PATTERN`, kept here for the same reason (a test keeps them equal). */
export const CODE = /^[A-Z]{2,3}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SVG = "http://www.w3.org/2000/svg";

const storageKey = (publicId: string) => `guidesk_benefits_${publicId}`;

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
    case "expired":
      return JSON.stringify({ state: "expired", validUntil: code.validUntil });
    default:
      return JSON.stringify({ state: "none" });
  }
}

/** Today in a time zone (the house's when known), as `YYYY-MM-DD`. */
export function todayIn(timeZone: string | undefined, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA").format(now);
  }
}

/** Whole colones as the domain's `formatColones` writes them: «₡2 500» (es), "₡2,500" (en). */
export function colones(crc: number, lang: string): string {
  const value = new Intl.NumberFormat(lang === "es" ? "es-CR" : "en-US", {
    maximumFractionDigits: 0,
    useGrouping: "always",
  }).format(crc);
  return `₡${value}`;
}

/**
 * The kept copy, or null when it is missing or not a code state this script would draw. A code
 * whose last day (30 days after checkout, ADR-0017) is before `today` reads as expired, so a phone
 * offline after it never shows it as active (FR-012).
 */
export function readCopy(raw: string | null, today: string): CodeState | null {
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
      if (!valid) return null;
      return (value.validUntil as string) < today
        ? { state: "expired", validUntil: value.validUntil as string }
        : offlineCode(value);
    }
    if (value.state === "expired" && typeof value.validUntil === "string") {
      return DAY.test(value.validUntil) ? { state: "expired", validUntil: value.validUntil } : null;
    }
    // A copy kept before 2026-12-27 may say «upcoming»: it draws nothing until the API answers.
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

const RADIUS = /^(?:10|25|50|100|country)$/;
const radiusKey = (publicId: string) => `guidesk_benefits_radius_${publicId}`;

/**
 * Spec 028 FR-011a: G4 keeps the guest's distance for the browser session, per guide link. A
 * distance in the address is remembered; an address without one (the tab bar, the home card)
 * returns the same page with the remembered distance, or null to stay.
 */
export function rememberedRadius(
  href: string,
  publicId: string,
  storage: Pick<Storage, "getItem" | "setItem">,
): string | null {
  const url = new URL(href);
  const asked = url.searchParams.get("r");
  if (asked !== null) {
    if (RADIUS.test(asked)) storage.setItem(radiusKey(publicId), asked);
    return null;
  }
  const stored = storage.getItem(radiusKey(publicId));
  if (!stored || !RADIUS.test(stored) || stored === "10") return null;
  url.searchParams.set("r", stored);
  return url.toString();
}

export interface BenefitsDeps {
  publicId: string;
  lang: string;
  text: Text;
  api: (path: string, body?: object) => Promise<Response>;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** Closes a sheet from its ✕, the backdrop and a pull down, as the page's other sheets. */
  wireSheet: (sheet: HTMLDialogElement) => void;
  /** Opens a sheet with its title focused, as the page's other sheets (spec 040 FR-A01). */
  showSheet: (sheet: HTMLDialogElement) => void;
}

/** The report form's fields, by the name the API uses in `fields`. */
const REPORT_FIELDS = {
  businessId: "report-business",
  purchaseDate: "report-date",
  approxAmountCrc: "report-amount",
  note: "report-note",
} as const;
type ReportField = keyof typeof REPORT_FIELDS;

/** The empty or out-of-range fields, with their message keys, before anything is sent. */
export function reportErrors(values: {
  businessId: string;
  purchaseDate: string;
  approxAmountCrc: string;
  note: string;
}): Partial<Record<ReportField, string>> {
  const errors: Partial<Record<ReportField, string>> = {};
  if (!values.businessId) errors.businessId = "business_required";
  if (!DAY.test(values.purchaseDate)) errors.purchaseDate = "date_required";
  const amount = Number(values.approxAmountCrc);
  if (!values.approxAmountCrc || !Number.isInteger(amount) || amount < 1 || amount > 5_000_000) {
    errors.approxAmountCrc = "amount_out_of_range";
  }
  if (values.note.length > 500) errors.note = "note_too_long";
  return errors;
}

export function createBenefits({
  publicId,
  lang,
  text,
  api,
  storage,
  wireSheet,
  showSheet,
}: BenefitsDeps) {
  /** The house's time zone, from the session (stay link); the phone's otherwise. */
  let timeZone: string | undefined;
  // The code's last day, with the year when it isn't this one in the house (spec 045 FR-B01).
  const day = (date: string) =>
    new Intl.DateTimeFormat(lang === "es" ? "es-CR" : "en-US", {
      day: "numeric",
      month: "long",
      ...yearShown(date, todayIn(timeZone).slice(0, 4)),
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
    const variant = card.dataset.benefitsCode ?? "compact";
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
    } else if (code.state === "expired") {
      parts.push(
        node("p", "benefit-valid", text("benefits.expired", { date: day(code.validUntil) })),
      );
    } else {
      parts.push(node("p", "muted", text("benefits.codeLater")));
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
          : text("benefits.codeLater");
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
          const label = `benefits.${entry.kind}`;
          const amount = points(
            Math.abs(entry.points),
            "benefits.pointsOne",
            "benefits.pointsOther",
          );
          // The day in the house's time zone, not UTC: an evening purchase stays on its day.
          const when = day(todayIn(timeZone, new Date(entry.createdAt)));
          // A purchase shows its total; a correction or a reversal says so, since it follows the
          // purchase or redemption it changes (spec 033b FR-008).
          const detail =
            entry.amountCrc !== null
              ? ` · ${colones(entry.amountCrc, lang)}`
              : (entry.kind === "correction" || entry.kind === "reversal") && entry.businessName
                ? ` · ${text(label)}`
                : "";
          // The name over its day and amount, so a long name keeps the row's width (036b FR-039).
          const about = node("span", "row-text");
          about.append(
            node("span", "row-title", entry.businessName ?? text(label)),
            node("span", "row-sub", `${when}${detail}`),
          );
          row.append(
            about,
            node("span", "points-amount", `${entry.points > 0 ? "+" : "−"}${amount}`),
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

  /**
   * «¿Falta una compra?»: the sheet opens from Mis puntos and sends one report (FR-023). It comes
   * from its template only here, on the stay link (AC-SEC-001). Each field shows its own error
   * (WCAG 3.3.1); the alert at the bottom is for errors that belong to no field.
   */
  function wireReport(me: GuestBenefitsMe): void {
    const button = document.querySelector<HTMLButtonElement>("[data-benefits-report]");
    const template = document.getElementById("report-sheet-template");
    if (!button || !(template instanceof HTMLTemplateElement)) return;
    template.after(template.content.cloneNode(true));
    const sheet = document.getElementById("report-sheet");
    const form = document.getElementById("report-form");
    if (!(sheet instanceof HTMLDialogElement) || !(form instanceof HTMLFormElement)) return;
    wireSheet(sheet);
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
    // The house's today, so the picker never offers a day the API would call future. The first
    // day is the code's own (it works from the booking, amended 2026-12-27): the API checks it.
    const today = todayIn(timeZone);
    date.max =
      me.code.state === "active" && me.code.validUntil < today ? me.code.validUntil : today;

    const fieldOf = (name: ReportField) =>
      document.getElementById(REPORT_FIELDS[name]) as HTMLElement | null;
    const showErrors = (errors: Partial<Record<ReportField, string>>) => {
      let first: HTMLElement | null = null;
      for (const name of Object.keys(REPORT_FIELDS) as ReportField[]) {
        const field = fieldOf(name);
        const slot = document.getElementById(`${REPORT_FIELDS[name]}-error`);
        if (!field || !slot) continue;
        const key = errors[name];
        slot.textContent = key ? text(`benefits.errors.${key}`) : "";
        slot.hidden = !key;
        if (key) {
          field.setAttribute("aria-invalid", "true");
          field.setAttribute("aria-describedby", slot.id);
          first ??= field;
        } else {
          field.removeAttribute("aria-invalid");
          field.removeAttribute("aria-describedby");
        }
      }
      first?.focus();
      return first !== null;
    };

    button.addEventListener("click", () => {
      form.hidden = false;
      status.textContent = "";
      showSheet(sheet);
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const values = {
        businessId: String(data.get("businessId") ?? ""),
        purchaseDate: String(data.get("purchaseDate") ?? ""),
        approxAmountCrc: String(data.get("approxAmountCrc") ?? "").trim(),
        note: String(data.get("note") ?? "").trim(),
      };
      error.hidden = true;
      if (showErrors(reportErrors(values))) return;
      void (async () => {
        let message = text("benefits.missingError");
        try {
          const response = await api("benefits/missing-purchases", {
            publicId,
            businessId: values.businessId,
            purchaseDate: values.purchaseDate,
            approxAmountCrc: Number(values.approxAmountCrc),
            ...(values.note ? { note: values.note } : {}),
          });
          if (response.ok) {
            form.reset();
            form.hidden = true;
            status.textContent = text("benefits.missingSent");
            // The focused button is now hidden: focus the confirmation, inside the sheet.
            status.focus();
            return;
          }
          const problem = (await response.json().catch(() => ({}))) as {
            code?: string;
            fields?: Record<string, string[]>;
          };
          const known: Partial<Record<ReportField, string>> = {};
          for (const [name, codes] of Object.entries(problem.fields ?? {})) {
            const key = codes[0];
            if (name in REPORT_FIELDS && key && text(`benefits.errors.${key}`)) {
              known[name as ReportField] = key;
            }
          }
          if (showErrors(known)) return;
          if (problem.code === "report_limit") message = text("benefits.missingLimit");
          else if (problem.code === "rate_limited") message = text("benefits.missingTooMany");
          else if (problem.code === "code_not_valid") message = text("benefits.missingExpired");
          else if (problem.code === "example_stay") message = text("benefits.missingExample");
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
   * code. The property link keeps the server's view. Resolves to the stay's `benefits/me`, which
   * the booking form uses too (spec 030), or null without it.
   */
  return async function start(
    stayLink: boolean,
    houseTimeZone?: string,
  ): Promise<GuestBenefitsMe | null> {
    timeZone = houseTimeZone;
    if (
      !document.querySelector(
        "[data-benefits-code], [data-benefits-points], [data-benefits-balance], [data-booking-form]",
      )
    ) {
      return null;
    }
    const showKept = () => {
      const kept = readCopy(storage.getItem(storageKey(publicId)), todayIn(timeZone));
      if (kept) showCode(kept);
    };
    if (!stayLink) {
      if (!navigator.onLine) showKept();
      return null;
    }
    let response: Response;
    try {
      response = await api(`benefits/me?publicId=${publicId}`);
    } catch {
      showKept();
      return null;
    }
    // No session or not this guide's stay link any more: forget the kept code.
    if (response.status === 401 || response.status === 403) {
      try {
        storage.removeItem(storageKey(publicId));
      } catch {
        // Blocked storage: nothing was kept.
      }
      return null;
    }
    if (!response.ok) return null;
    const me = (await response.json()) as GuestBenefitsMe;
    try {
      storage.setItem(storageKey(publicId), offlineCopy(me.code));
    } catch {
      // Storage full or blocked: the page still shows the code.
    }
    showCode(me.code);
    showPoints(me);
    wireReport(me);
    return me;
  };
}
