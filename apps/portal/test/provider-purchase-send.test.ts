import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api";
import { sendPurchase, type PurchaseDraft } from "../lib/provider/purchase";
import { isRefusal, keptReason } from "../lib/provider/queue";

/**
 * Spec 029 FR-024: the form keeps a purchase on the phone only when nothing answered or the session
 * ended. A server error, the API's or the storage's, is an answer: the form says so instead of
 * «Guardada en el teléfono». Found on staging, where a 500 on every purchase was kept on the phone.
 */
const draft: PurchaseDraft = {
  businessId: "b0000000-0000-4000-8000-000000000001",
  validationId: "v0000000-0000-4000-8000-000000000001",
  sendId: "s0000000-0000-4000-8000-000000000001",
  totalCrc: 12_000,
  photo: new Blob([new Uint8Array(1024)], { type: "image/jpeg" }),
  latitude: 9.93,
  longitude: -84.08,
  accuracyM: 15,
  deviceTime: "2026-12-10T17:12:00.000Z",
};

const created = {
  photoId: "p0000000-0000-4000-8000-000000000001",
  upload: {
    url: "https://uploads.example.test/",
    fields: { key: "uploads/b/p" },
    expiresAt: "2026-12-10T17:22:00.000Z",
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** Answers the presigned form, then the storage and the purchase as given. */
function serve(storage: () => Promise<Response>, purchase: () => Promise<Response>) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("/invoice-photos")) return json(created, 201);
    if (url === created.upload.url) return storage();
    return purchase();
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function failureOf(): Promise<ApiError> {
  const error = await sendPurchase(draft).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a purchase without a photo (spec 039 FR-030)", () => {
  it("is sent alone, with no upload and no photo id", async () => {
    const fetch = serve(
      async () => new Response(null, { status: 204 }),
      async () => json({ purchaseId: "x" }, 201),
    );
    await sendPurchase({ ...draft, photo: null });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toMatch(/\/purchases$/);
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("photoId");
  });
});

describe("a purchase send that fails (FR-024)", () => {
  it("is kept as offline only when nothing answers", async () => {
    serve(
      () => Promise.reject(new TypeError("Failed to fetch")),
      async () => json({}),
    );
    const noUpload = await failureOf();
    expect(noUpload.problem).toMatchObject({ status: 0, code: "network" });
    expect(keptReason(noUpload)).toBe("offline");

    serve(
      async () => new Response(null, { status: 204 }),
      () => Promise.reject(new TypeError("Failed to fetch")),
    );
    expect(keptReason(await failureOf())).toBe("offline");
  });

  it("is a server error when the API answers 500, which the form shows", async () => {
    serve(
      async () => new Response(null, { status: 204 }),
      async () => json({ code: "internal_error" }, 500),
    );
    const error = await failureOf();
    expect(error.problem.status).toBe(500);
    expect(keptReason(error)).toBeNull();
    expect(isRefusal(error)).toBe(false);
  });

  it("is a server error when the storage refuses the photo", async () => {
    const fetch = serve(
      async () => new Response("<Error><Code>AccessDenied</Code></Error>", { status: 403 }),
      async () => json({}),
    );
    const error = await failureOf();
    expect(error.problem).toMatchObject({ status: 502, code: "upload_failed" });
    expect(keptReason(error)).toBeNull();
    // Not the API's refusal either, so a purchase already kept is tried again later.
    expect(isRefusal(error)).toBe(false);
    // No purchase is sent without its photo.
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("is kept as signed out when the session ended, so the amount and photo aren't lost", async () => {
    serve(
      async () => new Response(null, { status: 204 }),
      async () => json({ code: "unauthenticated" }, 401),
    );
    const error = await failureOf();
    expect(keptReason(error)).toBe("signed_out");
    // The queue keeps it too, and sends it once the person signs in again.
    expect(isRefusal(error)).toBe(false);
  });

  it("is never kept for another answer or an error that isn't the API's", () => {
    expect(keptReason(new TypeError("a bug"))).toBeNull();
    expect(keptReason(new ApiError({ status: 429, code: "rate_limited" }))).toBeNull();
    expect(keptReason(new ApiError({ status: 403, code: "forbidden" }))).toBeNull();
  });
});
