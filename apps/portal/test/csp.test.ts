import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, isMapFramePath, isPickerPath, originsOf } from "../lib/csp";
import {
  BOOKING_LINK_ROUTE,
  CODE_ROUTES,
  permissionsPolicy,
  PICKER_ROUTES,
  PURCHASE_ROUTE,
} from "../lib/permissions";

/** Feature 016 (research R5): the portal allows photos from the stage's media origins. */
describe("portal content security policy", () => {
  it("adds the media bucket's global and regional hosts to images and media (031b T034)", () => {
    // As infra/storage.ts `bucketOrigins` sets MEDIA_ORIGINS. The SDK signs on the regional host:
    // with the global host alone, staging showed no photo.
    const origins = originsOf(
      "https://media-bucket.s3.amazonaws.com https://media-bucket.s3.us-east-1.amazonaws.com",
    );
    const csp = contentSecurityPolicy("n", false, true, origins);
    const both =
      "https://media-bucket.s3.amazonaws.com https://media-bucket.s3.us-east-1.amazonaws.com";
    expect(csp).toContain(`img-src 'self' data: blob: ${both};`);
    expect(csp).toContain(`media-src 'self' blob: ${both};`);
  });

  it("keeps images same-origin without a media origin", () => {
    expect(contentSecurityPolicy("n", false)).toContain("img-src 'self' data: blob:;");
  });

  it.each([
    ["https://bucket.s3.amazonaws.com/path", ["https://bucket.s3.amazonaws.com"]],
    ["http://insecure.example.com", []],
    ["not a url", []],
    [undefined, []],
  ])("reads %s as %j", (value, expected) => {
    expect(originsOf(value)).toEqual(expected);
  });
});

describe("uploads in the portal CSP (feature 020, G-01)", () => {
  it("lets the browser post files to the uploads bucket origins, and nothing else", () => {
    const origins = originsOf(
      "https://up-bucket.s3.amazonaws.com https://up-bucket.s3.us-east-1.amazonaws.com javascript:alert(1) http://insecure.example.com",
    );
    expect(origins).toEqual([
      "https://up-bucket.s3.amazonaws.com",
      "https://up-bucket.s3.us-east-1.amazonaws.com",
    ]);
    const csp = contentSecurityPolicy("n", false, true, [], origins);
    expect(csp).toContain(
      "connect-src 'self' https://up-bucket.s3.amazonaws.com https://up-bucket.s3.us-east-1.amazonaws.com;",
    );
    expect(contentSecurityPolicy("n", false, true)).toContain("connect-src 'self';");
    expect(originsOf(undefined)).toEqual([]);
  });
});

describe("pin picker CSP (spec 026, research R10)", () => {
  it("adds the Maps hosts, fonts, frame and blob workers on the picker routes only", () => {
    const csp = contentSecurityPolicy("n", false, true, [], [], true);
    expect(csp).toContain(
      "script-src 'self' 'nonce-n' 'strict-dynamic' https://maps.googleapis.com https://maps.gstatic.com;",
    );
    expect(csp).toContain(
      "img-src 'self' data: blob: https://maps.googleapis.com https://maps.gstatic.com;",
    );
    expect(csp).toContain(
      "connect-src 'self' https://maps.googleapis.com https://maps.gstatic.com;",
    );
    expect(csp).toContain("style-src 'self' 'nonce-n' https://fonts.googleapis.com;");
    expect(csp).toContain("font-src 'self' https://fonts.gstatic.com;");
    expect(csp).toContain("frame-src https://www.google.com;");
    expect(csp).toContain("worker-src 'self' blob:;");
    expect(csp).not.toContain("'unsafe-eval'");
    const plain = contentSecurityPolicy("n", false);
    expect(plain).not.toMatch(/googleapis|gstatic|www\.google\.com|frame-src/);
    expect(plain).toContain("worker-src 'self';");
  });

  it.each([
    ["/es/properties/0b5f/details", true],
    ["/en/properties/0b5f/details/", true],
    ["/es/properties/new/blank", true],
    ["/properties/new/blank", true],
    ["/es/properties/0b5f", false],
    ["/es/properties/0b5f/guide", false],
    ["/es/properties/new/listing", false],
    ["/es/properties/0b5f/details/extra", false],
    ["/es/admin/businesses/new", true],
    ["/en/admin/businesses/0b5f", true],
    ["/es/admin/businesses", false],
    ["/es/admin/souvenirs", false],
    ["/es/admin/accounts", false],
    ["/es/admin/businesses/0b5f/extra", false],
  ])("treats %s as a picker path: %s", (path, expected) => {
    expect(isPickerPath(path)).toBe(expected);
  });
});

describe("Permissions-Policy (spec 026)", () => {
  it("allows geolocation on the picker routes only", () => {
    expect(permissionsPolicy()).toContain("geolocation=()");
    expect(permissionsPolicy()).toContain("microphone=()");
    expect(permissionsPolicy({ geolocation: true })).toContain("geolocation=(self)");
    expect(permissionsPolicy({ geolocation: true })).toContain("microphone=()");
    expect(permissionsPolicy({ microphone: true })).toContain("geolocation=()");
    expect(PICKER_ROUTES).toEqual([
      "/:locale/properties/:propertyId/details",
      "/:locale/properties/new/blank",
      "/:locale/admin/businesses/:businessId",
    ]);
  });

  it("allows geolocation on the validation page, where the purchase is registered (spec 029 C18, spec 039)", () => {
    // One segment after the code: the page itself, not «Canjear puntos» under it.
    expect(PURCHASE_ROUTE).toBe("/:locale/provider/validate/:code");
    expect(PICKER_ROUTES).not.toContain(PURCHASE_ROUTE);
  });

  it("covers the result, purchase and redeem pages with the no-referrer rule (spec 029 B-06)", () => {
    // `:step*` is zero or more segments: the result page itself and the pages under it.
    expect(CODE_ROUTES).toBe("/:locale/provider/validate/:code/:step*");
    expect(BOOKING_LINK_ROUTE).toBe("/:locale/provider/bookings/link/:token");
  });
});

describe("the map in the guide preview (spec 032c R3, ADR-0011)", () => {
  it("allows the Maps Embed frame and no Maps script on the preview route", () => {
    const csp = contentSecurityPolicy("n", false, true, [], [], false, true);
    expect(csp).toContain("frame-src https://www.google.com");
    expect(csp).not.toContain("maps.googleapis.com");
    expect(csp).not.toContain("fonts.googleapis.com");
    expect(contentSecurityPolicy("n", false)).not.toContain("frame-src");
  });

  it.each([
    ["/es/properties/p1/guide/preview", true],
    ["/en/properties/p1/guide/preview/", true],
    ["/properties/p1/guide/preview", true],
    ["/es/properties/p1/guide", false],
    ["/es/properties/p1/guide/preview/extra", false],
    ["/es/properties/p1/details", false],
    ["/es/guest-ui.css", false],
    // Spec 047 FR-A06: the Admin guide view shows the same guest page.
    ["/es/admin/accounts/w1/properties/p1/guide", true],
    ["/en/admin/accounts/w1/properties/p1/guide/", true],
    ["/es/admin/accounts/w1/properties/p1", false],
    ["/es/admin/accounts/w1/properties/p1/guide/extra", false],
    ["/es/admin/accounts", false],
  ])("treats %s as the preview route: %s", (path, expected) => {
    expect(isMapFramePath(path)).toBe(expected);
  });
});
