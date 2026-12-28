import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { devices, expect, test, webkit } from "@playwright/test";

/**
 * Spec 044 Part E (FR-E01): the «Cómo llegar» map on iPhone. Safari loaded an address set on the
 * sheet's empty frame with the page's `no-referrer` policy, and Google's embed refused the request
 * with no referrer; Chromium sends the frame's own policy, so only WebKit shows it. The guide here
 * is its own server with the fixture guide and a test key; Google is stubbed, nothing leaves the
 * machine. The request must carry the guide's origin when the sheet opens and when the page comes
 * back online.
 */
const FIXTURE = "demoguidedemoguidedemoguid";
const EMBED = "https://www.google.com/maps/embed/**";
const SERVER = new URL("../../apps/guide/dist/server.js", import.meta.url);

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

let guide: ChildProcess | null = null;
let origin = "";

test.beforeAll(async () => {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  guide = spawn("node", [fileURLToPath(SERVER)], {
    env: {
      ...process.env,
      GUIDE_PORT: String(port),
      GUIDE_HOST: "127.0.0.1",
      GUIDE_URL: origin,
      GUIDE_FIXTURES: "true",
      GOOGLE_MAPS_API_KEY: "e2e-maps-test-key",
    },
    stdio: "ignore",
  });
  await expect
    .poll(
      async () => {
        try {
          return (await fetch(`${origin}/g/${FIXTURE}/es`)).status;
        } catch {
          return 0;
        }
      },
      { timeout: 30_000 },
    )
    .toBe(200);
});

test.afterAll(() => {
  guide?.kill();
});

test("spec 044 E: the map in «Cómo llegar» sends the guide's origin in WebKit", async () => {
  const browser = await webkit.launch();
  const context = await browser.newContext({ ...devices["iPhone 13"], locale: "es-CR" });
  const page = await context.newPage();
  const referrers: string[] = [];
  await context.route(EMBED, async (route) => {
    referrers.push((await route.request().allHeaders())["referer"] ?? "");
    await route.fulfill({ contentType: "text/html", body: "<!doctype html><title>map</title>" });
  });

  await page.goto(`${origin}/g/${FIXTURE}/es`);
  // The frame waits in the closed sheet (spec 036b AC-SEC-004).
  const frame = page.locator("#arrival-directions iframe");
  await expect(frame).toHaveAttribute("data-src", /maps\/embed/);
  await expect(frame).not.toHaveAttribute("src", /./);
  expect(referrers).toEqual([]);

  await page.locator('a[data-sheet="arrival-directions"]').click();
  await expect(page.locator("#arrival-directions")).toBeVisible();
  await expect.poll(() => referrers).toEqual([`${origin}/`]);
  await expect(frame).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");

  // Offline the frame lets go of its address; back online it loads again, with the origin.
  await context.setOffline(true);
  await expect(frame).not.toHaveAttribute("src", /./);
  await context.setOffline(false);
  await expect.poll(() => referrers).toEqual([`${origin}/`, `${origin}/`]);
  await browser.close();
});
