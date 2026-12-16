import { expect, type Page } from "@playwright/test";
import { runSql } from "./db";
import type { PublishedGuide } from "./guest";

/** Feature 008 fixtures: extras through the member API and a stay link for the guest. Fictional data. */
export interface ExtraFixture {
  name: { es?: string; en?: string };
  price: number;
  leadTimeHours?: number;
  needsDate?: boolean;
  needsTime?: boolean;
  preApproved?: boolean;
  turnover?: "early_check_in" | "late_checkout" | null;
}

export async function addExtra(
  page: Page,
  guide: PublishedGuide,
  extra: ExtraFixture,
): Promise<{ id: string }> {
  const response = await page.request.post(`${guide.base}/extras`, {
    data: {
      sourceLanguage: "es",
      name: extra.name,
      description: {},
      price: extra.price,
      currency: "USD",
      leadTimeHours: extra.leadTimeHours ?? 0,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      needsDate: extra.needsDate ?? false,
      needsTime: extra.needsTime ?? false,
      dateRange: "stay",
      maxPerStay: 2,
      preApproved: extra.preApproved ?? false,
      turnover: extra.turnover ?? null,
      visible: true,
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { id: string };
}

export async function stayLinkFor(
  page: Page,
  guide: PublishedGuide,
  stayId: string,
): Promise<string> {
  const copied = await page.request.post(`${guide.base}/share/stays/${stayId}/link`, { data: {} });
  return ((await copied.json()) as { url: string }).url;
}

/** A date `offset` days from today in Costa Rica (UTC−6), as YYYY-MM-DD. */
export function costaRicaDay(offset: number): string {
  const date = new Date(Date.now() - 6 * 3_600_000);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** Spec 026 FR-024: the host's fictional WhatsApp number and email for requests. */
export const HOST_WHATSAPP = "50688887777";

export async function enableRequestChannels(
  page: Page,
  guide: PublishedGuide,
  channels: { whatsapp?: boolean; email?: boolean } = { whatsapp: true, email: true },
): Promise<void> {
  const contact = `/api/v1/workspaces/${guide.workspaceId}/contact`;
  const current = (await (await page.request.get(contact)).json()) as { version: number };
  const saved = await page.request.put(contact, {
    data: {
      whatsappNumber: HOST_WHATSAPP,
      whatsappEnabled: channels.whatsapp ?? false,
      email: "pedidos@example.com",
      emailEnabled: channels.email ?? false,
      urgentPhone: null,
      version: current.version,
    },
  });
  expect(saved.status(), await saved.text()).toBe(200);
}

/**
 * Spec 026 FR-012, FR-013: opens the request sheet on an extra's page, fills it, and sends it by
 * WhatsApp. WhatsApp itself is stubbed: the guest lands on wa.me, the prefilled text is returned,
 * and the guest comes back to the guide.
 */
export async function requestByWhatsApp(
  guest: Page,
  fill: { date?: string; time?: string; note?: string } = {},
): Promise<string> {
  await guest
    .context()
    .route("https://wa.me/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" }),
    );
  const sheet = await openRequestSheet(guest, fill);
  await sheet.getByRole("button", { name: "Pedir por WhatsApp" }).click();
  await guest.waitForURL(/^https:\/\/wa\.me\//);
  const text = new URL(guest.url()).searchParams.get("text") ?? "";
  await guest.goBack();
  return text;
}

/** Opens the sheet and fills what is given; returns the sheet for the caller's next step. */
export async function openRequestSheet(
  guest: Page,
  fill: { date?: string; time?: string; note?: string } = {},
) {
  await guest.getByRole("button", { name: "Pedir", exact: true }).click();
  const sheet = guest.getByRole("dialog", { name: "Pedir este servicio" });
  await expect(sheet).toBeVisible();
  if (fill.date) await sheet.getByLabel("Fecha").fill(fill.date);
  if (fill.time) await sheet.getByLabel("Hora").fill(fill.time);
  if (fill.note) await sheet.getByLabel("Nota para tu anfitrión (opcional)").fill(fill.note);
  return sheet;
}

/** A request as a guest would have left it, straight in the database, for the host's lists. */
export function seedRequest(
  guide: PublishedGuide,
  stayId: string,
  request: {
    name: { es: string; en: string };
    price: number;
    currency?: "USD" | "CRC";
    date?: string | null;
    time?: string | null;
    quantity?: number;
    note?: string | null;
    channel?: "whatsapp" | "email";
    status?: "waiting" | "confirmed" | "declined" | "expired";
    reason?: { code: "fully_booked" | "other"; text?: string };
    /** Hours from now; the default is tomorrow. */
    expiresIn?: number;
  },
): void {
  const answered = request.status === "confirmed" || request.status === "declined";
  runSql(
    `INSERT INTO service_request
       (workspace_id, property_id, stay_id, extra_name, source_language, price, currency,
        requested_date, requested_time, quantity, note, channel, status, reason_code, reason_text,
        answered_by, answered_at, expires_at, notified_at, created_at)
     VALUES ($1, $2, $3, $4, 'es', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
       CASE WHEN $15 THEN (SELECT user_id FROM membership WHERE workspace_id = $1 LIMIT 1) END,
       CASE WHEN $15 THEN now() END, now() + make_interval(hours => $16), now(),
       now() - interval '3 hours')`,
    [
      guide.workspaceId,
      guide.propertyId,
      stayId,
      JSON.stringify(request.name),
      request.price,
      request.currency ?? "USD",
      request.date ?? null,
      request.time ?? null,
      request.quantity ?? 1,
      request.note ?? null,
      request.channel ?? "whatsapp",
      request.status ?? "waiting",
      request.reason?.code ?? null,
      request.reason?.text ?? null,
      answered,
      request.expiresIn ?? 24,
    ],
  );
}
