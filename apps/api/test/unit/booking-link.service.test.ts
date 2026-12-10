import { describe, expect, it } from "vitest";
import { BookingLinkService } from "../../src/bookings/link.service.js";
import type { ApiConfig } from "../../src/config/config.js";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const service = (secret: string) =>
  new BookingLinkService({
    BETTER_AUTH_SECRET: secret,
    PORTAL_URL: "https://portal.example",
  } as ApiConfig);

/** Spec 030 research D1 and D2: the link in the WhatsApp message and how it is read back. */
describe("BookingLinkService", () => {
  it("puts a 43-character token under the portal's /r/ and reads it back", () => {
    const links = service("s".repeat(40));
    const url = links.urlFor(ID);
    expect(url).toMatch(/^https:\/\/portal\.example\/r\/[A-Za-z0-9_-]{43}$/);
    expect(links.bookingIdOf(url.split("/r/")[1] as string)).toBe(ID);
    // The same secret rebuilds the same link (a repeat submit, research D11).
    expect(service("s".repeat(40)).urlFor(ID)).toBe(url);
  });

  it("refuses a token made with another secret, and a malformed one", () => {
    const token = service("s".repeat(40)).urlFor(ID).split("/r/")[1] as string;
    expect(service("t".repeat(40)).bookingIdOf(token)).toBeNull();
    expect(service("s".repeat(40)).bookingIdOf("../../etc")).toBeNull();
  });
});
