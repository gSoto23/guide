import type { Page } from "@playwright/test";
import type { BenefitsPlace } from "./benefits";
import { querySql, runSql } from "./db";

/**
 * Spec 030 end-to-end helpers: bookings on for a seeded business, straight in the local e2e
 * database (the admin portal's A2 form is 027's), and what Guidesk saved. All data is fictional.
 */

/**
 * Panama: no other spec uses it, so the businesses near the house are this spec's own. UTC−5, an
 * hour ahead of the helpers' Costa Rica days, so the spec books from tomorrow on.
 */
export const BOOKING_PLACE: BenefitsPlace = {
  country: "PA",
  timeZone: "America/Panama",
  pin: { latitude: 8.7804, longitude: -82.441 },
  zone: { slug: "prueba-e2e-boquete", name: "Prueba Boquete", prefix: "EBQ" },
};

/** The business's fictional WhatsApp number for bookings (country code and number). */
export const BUSINESS_WHATSAPP = "50766667777";

/** Turns bookings on for a seeded business, asking the time and the party unless told not to. */
export function enableBookings(
  name: string,
  asks: { time?: boolean; party?: boolean } = {},
): string {
  runSql(
    `UPDATE business SET booking_enabled = true, booking_whatsapp = $2,
       booking_asks_time = $3, booking_asks_party = $4
     WHERE name = $1`,
    [name, BUSINESS_WHATSAPP, asks.time ?? true, asks.party ?? true],
  );
  const [row] = querySql<{ id: string }>(`SELECT id FROM business WHERE name = $1`, [name]);
  if (!row) throw new Error(`No business named ${name}`);
  return row.id;
}

/** The bookings saved for a business, oldest first. */
export function bookingsOf(businessId: string) {
  return querySql<{
    status: string;
    local_date: string;
    local_time: string | null;
    party_size: number | null;
    note: string | null;
  }>(
    `SELECT status, to_char(local_date, 'YYYY-MM-DD') AS local_date,
            to_char(local_time, 'HH24:MI') AS local_time, party_size, note
     FROM booking WHERE business_id = $1 ORDER BY created_at`,
    [businessId],
  );
}

/**
 * Submits the booking sheet (the script's JSON submit) and returns the `wa.me` address the script
 * opened, with WhatsApp itself stubbed.
 */
export async function openWhatsApp(guest: Page, submit: () => Promise<void>): Promise<URL> {
  await guest
    .context()
    .route("https://wa.me/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" }),
    );
  await submit();
  await guest.waitForURL(/^https:\/\/wa\.me\//);
  return new URL(guest.url());
}

/**
 * Submits the booking page's form without the script and returns where the API's 303 sends the
 * browser. Playwright routes only the first request of a redirect chain, so the post itself is
 * caught: it reaches the API as sent, and the browser gets a stub page instead of WhatsApp.
 */
export async function postBookingForm(guest: Page, submit: () => Promise<void>): Promise<URL> {
  const pattern = "**/api/v1/guest/bookings?*";
  let answered: (location: string) => void = () => undefined;
  const location = new Promise<string>((resolve) => (answered = resolve));
  await guest.route(pattern, async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    answered(response.status() === 303 ? (response.headers()["location"] ?? "") : "");
    await route.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" });
  });
  await submit();
  const target = await location;
  await guest.unroute(pattern);
  if (!target) throw new Error("The booking form's post did not answer 303");
  return new URL(target);
}

/**
 * A booking made through the guest API with the stay cookie of `guest` (on its guide page), as the
 * sheet makes it; returns its id and the `/r/{token}` path of the WhatsApp message.
 */
export async function bookThroughApi(
  guest: Page,
  businessId: string,
  date: string,
  time: string,
): Promise<{ id: string; linkPath: string }> {
  const origin = new URL(guest.url()).origin;
  const publicId = new URL(guest.url()).pathname.split("/")[2];
  const response = await guest.request.post(`${origin}/api/v1/guest/bookings?lang=es`, {
    headers: { origin },
    data: { publicId, businessId, date, time, party: 2 },
  });
  if (response.status() !== 201) {
    throw new Error(`The booking was not created: ${response.status()} ${await response.text()}`);
  }
  const body = (await response.json()) as { booking: { id: string }; whatsappUrl: string };
  const text = new URL(body.whatsappUrl).searchParams.get("text") ?? "";
  const link = /https?:\/\/\S+\/r\/[A-Za-z0-9_-]{43}/.exec(text)?.[0];
  if (!link) throw new Error("The WhatsApp message has no booking link");
  return { id: body.booking.id, linkPath: new URL(link).pathname };
}
