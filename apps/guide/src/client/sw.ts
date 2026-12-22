import { guideOf, markOffline, offlineAction, storableMedia, strategyFor } from "./sw-rules.js";

/**
 * The guest guide's service worker (feature 004 US5, research R9): pages a stay session already
 * viewed and their images stay readable offline; API responses and locked values are never stored
 * (SEC-04), and a house's saved pages go once the device sees the house alone (spec 040 FR-H06).
 */
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  request: Request;
  respondWith(response: Promise<Response> | Response): void;
}
interface WorkerScope {
  location: Location;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
}

const scope = globalThis as unknown as WorkerScope;
// Bump to drop every cache of the previous worker (activate); spec 025 bumped it so no cached
// Explore page outlives the removal, 031b T034 so guides installed under the old policy drop
// their worker's caches too (the policy stamp in /sw.js ships the new worker), and V1-08 so the
// /icons/ files, cached first under the same names, come back in the selva colors. Spec 036b
// bumped it once more: icons now have hashed names and the old ones go to the network, so no
// saved copy of an old icon is left.
const VERSION = "v5";
const PAGES = `guidesk-pages-${VERSION}`;
const STATIC = `guidesk-static-${VERSION}`;
const MEDIA = `guidesk-media-${VERSION}`;
const SAVED_AT = "x-guidesk-saved-at";
const PAGE_TIMEOUT_MS = 4000;

scope.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((cache) => cache.add("/offline")));
  void scope.skipWaiting();
});

scope.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => ![PAGES, STATIC, MEDIA].includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => scope.clients.claim()),
  );
});

async function forget(publicId: string): Promise<void> {
  for (const name of [PAGES, MEDIA]) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (guideOf(new URL(request.url).pathname) === publicId) await cache.delete(request);
    }
  }
}

async function offlineFallback(): Promise<Response> {
  return (await caches.match("/offline")) ?? new Response("Offline", { status: 503 });
}

async function page(request: Request): Promise<Response> {
  const cache = await caches.open(PAGES);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), PAGE_TIMEOUT_MS),
      ),
    ]);
    const action = offlineAction(
      response.status,
      response.type,
      response.headers.get("x-guidesk-offline"),
    );
    if (action === "keep") {
      const headers = new Headers(response.headers);
      headers.set(SAVED_AT, new Date().toISOString());
      await cache.put(
        request,
        new Response(await response.clone().blob(), { status: 200, headers }),
      );
    } else if (action === "forget") {
      const publicId = guideOf(new URL(request.url).pathname);
      if (publicId) await forget(publicId);
    }
    return response;
  } catch {
    const saved = await cache.match(request);
    if (!saved) return offlineFallback();
    const html = markOffline(
      await saved.text(),
      saved.headers.get(SAVED_AT) ?? new Date().toISOString(),
    );
    return new Response(html, { status: 200, headers: saved.headers });
  }
}

async function cacheFirst(name: string, request: Request, media: boolean): Promise<Response> {
  const cache = await caches.open(name);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  const keep = media ? storableMedia(response.status, response.type) : response.status === 200;
  if (keep) await cache.put(request, response.clone());
  return response;
}

scope.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const strategy = strategyFor(url, request.mode, request.method, scope.location.origin);
  switch (strategy) {
    case "page":
      event.respondWith(page(request));
      return;
    case "static":
      event.respondWith(cacheFirst(STATIC, request, false));
      return;
    case "media":
      event.respondWith(cacheFirst(MEDIA, request, true));
      return;
    case "navigate-other":
      event.respondWith(fetch(request).catch(offlineFallback));
      return;
    default:
      return;
  }
});
