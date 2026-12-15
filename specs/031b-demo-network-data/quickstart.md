# Quickstart: Demo network data and a complete test house (031b, D1)

## Local

```bash
pnpm --filter @guidesk/api exec vitest run -c vitest.integration.config.ts test/integration/demo-seed.test.ts test/integration/demo-exclusions.test.ts
```

```bash
pnpm --filter @guidesk/worker exec vitest run -c vitest.integration.config.ts test/integration/demo-jobs.test.ts
```

Expected: the seed makes the network once, the history per workspace, and every exclusion test
passes with demo and real data side by side.

## Staging checks (after merge and deploy)

Run by the coordinator in the admin portal, with the founder's account. Expect the passkey at the
admin door, and a step-up when «Crear» in «Cuenta de demostración» makes the workspace, since that
writes access.

1. «Cuentas» → make a demo workspace for the founder's account. Expected: it finishes within 10
   seconds and lists three houses.
2. Wait about two minutes for the photos. Open each demo house's guest link (current stay).
   Expected: covers, block covers, image items, extras photos; the Benefits card shows a `DEM-`
   code; the list shows only demo businesses: the three near the house in every radius up to
   100 km, all six country-wide; «Reservar por WhatsApp» is disabled with the «Demo» note.
3. A real house's current stay on staging. Expected: no demo business in any radius.
4. The demo workspace's «Ganancias». Expected: waiting, scheduled, rolling over and paid, and one
   paid payout.
5. Analítica, 90 days. Expected: «Red de comercios» numbers.
6. The provider panel, a demo business. Expected: purchases with «DEMO» invoice photos, bookings
   in several states, statements paid, sent and overdue.
7. Admin «Cobros» and «Pagos». Expected: totals without demo; «Incluir demo» shows demo rows
   labelled «Demo».
8. «Casa Demo Completa». Expected: pin, cover, Wi-Fi, keybox, the shared block published in es and en,
   a current stay link that shows the keybox code, answered and unanswered questions. The portal
   copies no ended stay's link, so the ended view is checked by `demo-seed.test.ts` (research R10).
9. Make a second demo workspace. Expected: still six demo businesses.

## Staging results (T034, 8ba64fd, 2026-12-15 00:30–01:10 UTC)

Run by the coordinator on «Demo · Guidesk 2», made for the account that owns «Demo · Guidesk».

1. Pass. Three houses with stays and a request each. The first two tries closed the step-up as
   cancelled; the third worked. Cause, found later: the password manager draws its passkey
   picker into the page, under the modal dialog's inert page (tasks.md, follow-ups; fixed in
   #111).
2. Fail on photos, pass otherwise. No photo rendered (covers, items, business galleries): the
   CSPs allowed only the media bucket's global host, and the SDK signs on the regional one. Fixed
   in #110; the coordinator rechecks photos after it deploys. Passed: a `DEM-` code on the
   Benefits card, only demo businesses in every radius (three up to 100 km, six country-wide;
   the text above was corrected), and «Reservar por WhatsApp» disabled with the note. Points read
   0 on all three current stays (follow-up).
3. Pass on a recheck later that night. First not checkable: the founder's account had no house
   in a non-demo workspace, and the original «Demo · Guidesk» (made by the 014/027 command) has
   `workspace.demo = true`, so Casa Prueba La Fortuna's guests see only the six demo businesses
   (the coordinator took it to the founder for the R2 redo on 17 Dec). The founder then made «Casa
   Prueba Real · La Fortuna» in the account's non-demo workspace (guide v1 published, a manual stay
   15–20 Dec): its Benefits list shows only «Prueba · Soda El Volcán» (140 m, 10% off) at 10 km
   and at «Whole country», with no demo business (FR-010). Its stay link opens as a guest with
   «Your stay», and the soda's page lists booking without asking for a stay link. Getting that
   link took a step-up, which failed on passkey and email code (tasks.md, follow-ups).
4. Pass. «Ganancias»: «Comercio aún no paga», «Por pagar el 29 ene», «Pasa al próximo pago»,
   «Pagado el 30 nov», and «Pagado en 2026 ₡7 125 · 1 pago».
5. Pass. 90 days: 20 purchases, ₡402 500 in sales, ₡40 250 saved, ₡20 125 earned, top businesses.
6. Pass; invoice photos not viewed (same CSP gap). Statements with `DEM-` codes and «Factura ›»,
   bookings in several states. NIT: the sent November statement, past its 10 Dec due date,
   still reads «Por pagar · vence el 10 dic», because the overdue job skips demo rows (follow-up).
7. Pass. Tiles ₡0 without demo; «Incluir demo» shows «Demo» rows; the 30 November payout batch,
   one payment of ₡7 125, labelled Demo.
8. Pass except the cover (CSP): the keybox code on the stay link, Wi-Fi, address, Maps, Waze and
   Uber, the shared block in es and en, 19 pending questions across the three houses.
9. Skipped: no third demo workspace on the founder's account; `demo-seed.test.ts` covers the reuse.

Photo recheck after #110 deploys (the coordinator): the guest guide's covers, items and business
galleries, the portal's property cards, and the provider panel's invoice photos. Then open a guide
page with photos a second time, once the service worker controls it, in Chrome and in Safari on an
iPhone, and confirm that the photos load. The worker re-fetches photos as images, so `img-src`
should apply; if Safari blocks them anyway, add the media origins to the guide's `connect-src`
(the audit of #110).

Recheck on d901841 (#110 deployed, 2026-12-15, the coordinator, Chrome): the guide's and sw.js's
`img-src` and the portal's list both bucket hosts. Casa Prueba La Fortuna's property link,
`/benefits?r=country`, with the service worker unregistered: 6 of 6 photos. The next load, under
the worker: 0 of 6, each `/api/v1/guest/media/network/<id>/small` failing with `net::ERR_FAILED`
and nothing in the console. The worker's `fetch()` follows the redirect to the regional host, and
the worker's own policy (sent with /sw.js) allowed `connect-src 'self'` only, so every returning
guest and every installed guide lost its photos. Fixed in the guide's `connect-src` (#112); the coordinator rechecks Chrome and Safari on an iPhone after it deploys. Portal photos load
(the admin business page, 3 of 3, regional host; the portal's worker has no fetch handler).

Recheck on 376280a (#112 deployed, 2026-12-15, the coordinator, Chrome): /sw.js sent both bucket
hosts in `connect-src`, but the guide still showed 0 of 6 photos under the worker. The browser
already had a worker, and #112 changed only the /sw.js header, not its bytes, so no update was
installed and the old worker kept `connect-src 'self'`. Fixed by stamping /sw.js with its own policy
and moving the worker's VERSION to v3. The e2e test `guest-sw-media.spec.ts` (a fresh install
through the real cross-origin redirect) fails on d901841 and passes from 376280a on. WebKit was not
run locally (its browser build is not installed); the coordinator rechecks Chrome and Safari on an
iPhone after the fix deploys.

Recheck on 0fbaa8e (#114 deployed, 2026-12-15, the coordinator, Chrome with the pre-#112 worker
still installed): /sw.js starts with `// policy d241d8465a4580fd`. The first visit to Casa Prueba
Real · La Fortuna /benefits?r=country installed the v3 worker; on the reload the page showed 6 of 6
photos under it. **Photos pass.** After the founder approved the download, Playwright WebKit (27.2)
ran `guest-sw-media.spec.ts`: it passes on d901841 and on 0fbaa8e, so the bug was Chromium's (it
applies the worker's `connect-src` to the redirected fetch). Safari on a real iPhone was not
checked (the simulator has no network); that check is optional for the founder.

Left on staging: «Demo · Guidesk 2» (intended); three stay links opened once; the provider panel's
selected business is Volcán y Río Aventura; the portal workspace is back on «Demo · Guidesk».

## Paid evals

None: D1 touches no eval trigger path (research R12).
