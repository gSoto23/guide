import { expect, test } from "@playwright/test";
import { addStay, crDay, guestDay, LOCKBOX, publishGuide, signIn, uniqueEmail } from "../helpers/guest";

/**
 * Feature 004 US2 (quickstart scenario 2, T035): the owner copies a stay link; the guest's
 * browser swaps the token for a session and a clean address, sees the stay card, and shows the
 * code inside the window; a future stay shows when codes unlock; revoking ends the unlock at
 * once; the owner's reveal history lists the guest reveal. All data is fictional.
 */
test("quickstart 2: stay link", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, uniqueEmail("guest-us2"));
  const guide = await publishGuide(page);
  await addStay(page, guide, 0);
  await addStay(page, guide, 7);

  await page.goto(`/es/properties/${guide.propertyId}/share`);
  await expect(page.getByRole("heading", { name: "Reservas" })).toBeVisible();
  await page.getByRole("button", { name: "Copiar enlace de estadía" }).first().click();
  const stayLink = (await page.locator(".stay-row .share-url code").first().textContent()) ?? "";
  expect(stayLink).toMatch(/\/s\/[A-Za-z0-9_-]{43}$/);
  await page.getByRole("button", { name: "Copiar enlace de estadía" }).first().click();
  const futureLink = (await page.locator(".stay-row .share-url code").nth(1).textContent()) ?? "";

  const guestContext = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
  const guest = await guestContext.newPage();
  await guest.goto(stayLink);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/en$/);
  expect(guest.url()).not.toContain("/s/");
  // Spec 040 item 17: the stay's days sit in the Check-in row, «Dec 21, 15:00 → Dec 24, 11:00»,
  // with the year on a day that isn't this year's (spec 045 FR-B01): the stay is today plus 3 nights.
  // Each end keeps its words together with no-break spaces, hence `\s`.
  const rowDay = (date: string) =>
    guestDay(date, "en-US", { day: "numeric", month: "short" }).replace(/\s/g, "\\s");
  const time = "(,\\s\\d{2}:\\d{2})?";
  await expect(guest.locator("details.arrival [data-checkin-summary]")).toHaveText(
    new RegExp(`^${rowDay(crDay(0))}${time}\\s→\\s${rowDay(crDay(3))}${time}$`),
  );
  await guest.getByRole("link", { name: "Welcome and check-in" }).click();
  const arrival = guest.url();
  await guest.getByRole("button", { name: "Show code" }).first().click();
  await expect(guest.locator(".locked-value").first()).toHaveText(LOCKBOX);
  await expect(guest.getByText("Your host can see when the code was viewed.").first()).toBeVisible();
  expect(await guest.locator(".locked-value").first().getAttribute("aria-label")).toBe(
    `Code: ${LOCKBOX.split("").join(" ")}`,
  );
  // The token page replaced itself in the history: going back never returns to it.
  await guest.goBack();
  await guest.goBack();
  expect(guest.url()).not.toContain("/s/");
  // Spec 042 FR-011: a link may ask for the guide's language, as the public home's example does.
  // An unknown value acts like none (this browser is in English); the link wins only when it's
  // opened, so a language the guest picked stays theirs afterwards.
  await guest.goto(`${stayLink}?lang=fr`);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/en$/);
  const house = guest.url().replace(/\/en$/, "");
  // The guide's own language menu: its Spanish entry saves the guest's choice and opens it.
  await guest.locator("a[data-switch-locale='es']").evaluate((link) => (link as HTMLElement).click());
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await guest.goto(`${stayLink}?lang=en`);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/en$/);
  await guest.goto(house);
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/es$/);
  await guest.goto(arrival);

  const futureContext = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
  const future = await futureContext.newPage();
  await future.goto(futureLink);
  await expect(future).toHaveURL(/\/en$/);
  await future.getByRole("link", { name: "Welcome and check-in" }).click();
  await expect(future.getByText(/^Available from /).first()).toBeVisible();
  await futureContext.close();

  // Spec 035: «Revocar» lives in the stay's «…» menu.
  await page.locator(".stay-row").first().getByRole("button", { name: /^Más acciones/ }).click();
  await page.getByRole("menuitem", { name: "Revocar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revocar" }).click();
  await expect(page.getByText("Revocado").first()).toBeVisible();
  // Spec 040 FR-H05: the guide goes back to the house, saying the link was turned off.
  await guest.reload();
  await expect(guest).toHaveURL(/\/g\/[a-z2-7]{26}\/en$/);
  await expect(
    guest.getByText("This link is no longer active. Ask your host for a new one."),
  ).toBeVisible();
  await expect(guest.getByRole("link", { name: "Welcome and check-in" })).toHaveCount(0);
  await expect(guest.getByRole("button", { name: "Show code" })).toHaveCount(0);

  await page.goto(`/es/properties/${guide.propertyId}/guide/locked-fields`);
  await expect(page.getByText(/Un huésped vio «Caja de llaves» con su enlace de estadía/)).toBeVisible();
  await guestContext.close();
});
