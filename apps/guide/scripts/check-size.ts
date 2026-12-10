/**
 * Size check for the guest app (feature 004 SC-001, plan Performance Budget): the browser script
 * at most 15 KB gzip, and script plus styles plus a rendered home page at most 150 KB, as for the
 * Benefits page (spec 028 T035) and for a business page with its booking sheet and the booking
 * page (spec 030 T029); the chat's script and styles at most 30 KB gzip together (feature 005 plan).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist", "public");
const manifest = JSON.parse(readFileSync(join(out, "assets-manifest.json"), "utf8")) as Record<
  string,
  string
>;
const gz = (path: string) => gzipSync(readFileSync(join(out, path))).length / 1024;

const script = gz(manifest["guide.js"]!);
const style = gz(manifest["guide.css"]!);
const chat = gz(manifest["chat.js"]!) + gz(manifest["chat.css"]!);
const SCRIPT_BUDGET_KB = 15;
const CHAT_BUDGET_KB = 30;
const PAGE_BUDGET_KB = 150;

const { createHandler } = await import(join(root, "dist", "handler.js"));
const { loadConfig } = await import(join(root, "dist", "config.js"));
const { loadAssets } = await import(join(root, "dist", "assets.js"));
const { FIXTURE_PUBLIC_ID } = await import(join(root, "dist", "fixtures", "guide.js"));
const handle = createHandler({
  config: { ...loadConfig(), fixtures: true },
  assets: loadAssets(out),
});
const response: Response = await handle(new Request(`http://localhost/g/${FIXTURE_PUBLIC_ID}/es`));
const home = gzipSync(Buffer.from(await response.text())).length / 1024;
const total = script + style + home;
const benefitsResponse: Response = await handle(
  new Request(`http://localhost/g/${FIXTURE_PUBLIC_ID}/es/benefits`),
);
const benefits = gzipSync(Buffer.from(await benefitsResponse.text())).length / 1024;
const benefitsTotal = script + style + benefits;
// Spec 030: the fixture's food business takes bookings.
const BOOKING_BUSINESS = "00000000-0000-4000-8000-0000000000b1";
const businessResponse: Response = await handle(
  new Request(`http://localhost/g/${FIXTURE_PUBLIC_ID}/es/benefits/${BOOKING_BUSINESS}`),
);
const business = gzipSync(Buffer.from(await businessResponse.text())).length / 1024;
const businessTotal = script + style + business;
const bookingResponse: Response = await handle(
  new Request(`http://localhost/g/${FIXTURE_PUBLIC_ID}/es/benefits/${BOOKING_BUSINESS}/book`),
);
const booking = gzipSync(Buffer.from(await bookingResponse.text())).length / 1024;
const bookingTotal = script + style + booking;

console.warn("Guest guide size (gzip KB)");
// eslint-disable-next-line no-console -- a build report
console.table([
  { file: "guide.js", gzipKb: script.toFixed(1), budgetKb: SCRIPT_BUDGET_KB },
  { file: "guide.css", gzipKb: style.toFixed(1), budgetKb: "-" },
  { file: "home.html", gzipKb: home.toFixed(1), budgetKb: "-" },
  { file: "total", gzipKb: total.toFixed(1), budgetKb: PAGE_BUDGET_KB },
  { file: "benefits.html", gzipKb: benefits.toFixed(1), budgetKb: "-" },
  { file: "benefits total", gzipKb: benefitsTotal.toFixed(1), budgetKb: PAGE_BUDGET_KB },
  { file: "business.html", gzipKb: business.toFixed(1), budgetKb: "-" },
  { file: "business total", gzipKb: businessTotal.toFixed(1), budgetKb: PAGE_BUDGET_KB },
  { file: "book.html", gzipKb: booking.toFixed(1), budgetKb: "-" },
  { file: "book total", gzipKb: bookingTotal.toFixed(1), budgetKb: PAGE_BUDGET_KB },
  { file: "chat.js + chat.css", gzipKb: chat.toFixed(1), budgetKb: CHAT_BUDGET_KB },
]);
if (response.status !== 200) throw new Error(`Fixture home answered ${response.status}`);
if (benefitsResponse.status !== 200) {
  throw new Error(`Fixture Benefits answered ${benefitsResponse.status}`);
}
for (const [name, answer] of [
  ["business page", businessResponse],
  ["booking page", bookingResponse],
] as const) {
  if (answer.status !== 200) throw new Error(`Fixture ${name} answered ${answer.status}`);
}
if (
  script > SCRIPT_BUDGET_KB ||
  total > PAGE_BUDGET_KB ||
  benefitsTotal > PAGE_BUDGET_KB ||
  businessTotal > PAGE_BUDGET_KB ||
  bookingTotal > PAGE_BUDGET_KB ||
  chat > CHAT_BUDGET_KB
) {
  console.error("Guest guide over its size budget");
  process.exit(1);
}
