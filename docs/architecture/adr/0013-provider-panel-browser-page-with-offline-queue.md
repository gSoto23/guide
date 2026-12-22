# 0013. Provider panel as a browser page with an offline purchase queue

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Founder
- **Related:** [UI integration plan §4.1, C17, C18, Q11, Q13](../../plans/commission-network-ui-integration.md) ·
  [ADR-0006](0006-web-first-pwa-no-native-apps.md) · [ADR-0012](0012-commission-ledger-and-statements.md) ·
  [ADR-0014](0014-benefits-code-format-and-rate-limits.md) · [Security SEC-23, SEC-24, SEC-25](../security.md#4-controls)

## Context and problem statement

Network businesses (restaurants, souvenir shops, tour desks) use the provider panel at the cash
desk, usually on a phone with one hand. The panel validates a guest's Benefits code (P2), registers
the purchase with its amount, invoice photo and location (P3), redeems points (P4), shows the
month's statement (P5) and answers WhatsApp bookings (P6).

Three facts shape how it is delivered:

- **The merchant scans with the phone's own camera (C17).** The guest's QR encodes `/v/{code}`,
  and the camera opens it in the phone's browser. On iOS, a link opened from the camera goes to
  Safari, not to an installed web app, and the two keep separate storage and sign-ins.
- **Signal at cash desks is unreliable.** The founder wants a purchase made without signal to be
  kept and sent later (Q11).
- **iOS Safari has no Background Sync**, so a service worker cannot send queued work while the
  page is closed.

## Decision drivers

- Camera links and the panel must share one sign-in.
- No install and no app store («sin instalar nada»).
- No purchase may be counted twice, whatever the network does.
- The portal budgets (175 KB per route, text LCP) and no third-party code.
- Honest behavior on iOS: say what happens, and do not promise background sending.

## Considered options

1. **An installable PWA** with a service worker and Background Sync.
2. **A native app.**
3. **A browser page with an IndexedDB purchase queue, sent while the panel is open, and no service
   worker.**
4. **A browser page, online only** (no queue).

## Decision outcome

Chosen option: **(3)**. It follows ADR-0006's web-first choice, with one narrowing: the provider
panel is not installable (Q13).

Where the panel lives (route groups in `apps/portal`, as the UI plan sketches, or an app of its
own) is decided in the spec 029 plan. Nothing below depends on it.

### The page

- **A browser page, not installable.** «Ponla en la pantalla de inicio» (P1) adds a shortcut that
  opens Validar in the browser, so the shortcut and camera links share one sign-in.
- **No in-app scanner.** No camera access, no `BarcodeDetector`, no QR decoder (C17). P2 explains
  how to scan with the phone's camera and keeps a field for the typed short code.
- **Sign-in:** passwordless (Google, passkey or email code), only for business accesses that staff
  created in A2. `/v/{code}` and `/r/{token}` keep their return URL through sign-in.
- **No service worker.** The panel registers none and keeps no offline pages. (If it stays on the
  portal origin, the portal's push worker caches nothing.)

### What needs the network

- **Opening the panel and validating a code always need a connection.** The code's validity is
  judged online, at the validation, which the server records as a `code_validation` with its own
  id ([ADR-0014](0014-benefits-code-format-and-rate-limits.md)).
- **Only the register step can queue:** P3, and «Vinieron: registrar» in P6. The usual case is a
  signal that drops after the validation, before or while the purchase is sent.

### The offline queue

- **What is kept**, captured when the merchant taps «Registrar compra»: the validation id, the code,
  the amount, the invoice photo if the cashier took one (optional since spec 039, 2026-12-21), the
  device time and the location. The location is still required (C18); the phone's GPS works
  without data.
- **Photo size.** The browser downscales the photo before it is stored or sent: a long edge of
  1,600 px and at most 500 KB, with no library.
- **Where.** IndexedDB, in one store of the panel keyed by the validation id, so a validation holds
  at most one pending purchase. The queue belongs to one phone, one browser and one business.
- **Limits.** At most 20 pending purchases or 10 MB per phone. At the limit, «Registrar compra»
  says «Hay 20 compras por enviar: conéctate para enviarlas» and keeps no more.
- **When it sends.** While the panel is open: when a page loads, on the browser's `online` event,
  and every 30 seconds while something waits. One purchase at a time, oldest first. A sent
  purchase leaves IndexedDB as soon as the server confirms it.
- **What the merchant sees.** «Guardada en el teléfono · Se envía sola al volver la conexión con el
  panel abierto», a banner on every tab («2 compras por enviar», «Enviar ahora»), and the
  «Por enviar» list in Compras.

### Idempotency and checks on the server

- **The idempotency key is the validation id.** A purchase is unique per validation. A repeat send
  for the same validation returns the stored purchase, so a retry after a lost answer is safe.
- **Registered from another phone:** if another phone already registered that validation, the
  queued purchase is refused, and its row says «Ya se registró desde otro teléfono» with
  «Descartar».
- The server accepts a queued purchase only from a signed-in access of the business that made the
  validation.
- **Both times are stored:** the device time (when it was made) and the received time (when it
  arrived). The guest's points and the 30-minute correction window start at the received time.
  The statement month follows the time it was made, clamped between the validation time and the
  received time ([ADR-0012](0012-commission-ledger-and-statements.md)).
- **Audit flags** (A4) ask for a review and block nothing:
  - «Llegó tarde» when it arrived more than 2 hours after it was made;
  - a device time before the validation, or after the arrival.

### What can be lost

A purchase still in the queue is lost if the phone is reset, the browser data is cleared, or
Safari deletes the site's storage after seven days without a visit. Signing out with purchases
waiting warns and offers to send them first. The validation stays on the server, so Compras still
lists it as «Validado sin registrar», and the merchant can register it again online. A4 already
sees validations without a purchase.

### Consequences

- Good: camera links, the home-screen shortcut and the panel share one sign-in on iOS and Android.
- Good: a purchase is never counted twice; the validation id makes every retry safe.
- Good: no service worker to version, debug or clear on cash-desk phones.
- Bad: queued purchases send only while the panel is open, especially on iOS. P3 says so, and A4
  flags late arrivals.
- Bad: queued purchases live on the business's phone until sent, outside Guidesk's control. The
  privacy page says so (Q17).
- Bad: no validation without a connection.

### Confirmation

E2e specs cover: the signal dropping after a validation; sending on load, on `online` and on the
30-second timer; a repeat send for the same validation id; a full queue; a purchase refused because
another phone registered it; and signing out with purchases waiting. An integration test proves a
second registration for one validation returns the first purchase. The bundle check confirms the
panel's routes carry no scanner or QR decoder.

Revisit this ADR if iOS gains Background Sync, or if late arrivals show up often in A4.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| Installable PWA with Background Sync | Sends in the background on Android | iOS camera links open in Safari with separate storage and sign-in; no Background Sync on iOS; a service worker to maintain |
| Native app | Background work, camera control | App stores, two platforms, a scanner to build; against ADR-0006 and «sin instalar nada» |
| Browser page with an IndexedDB queue | One sign-in with camera links; no install; small own code | Sends only while open; queued data can be lost with the phone |
| Browser page, online only | Simplest | Purchases lost when the signal drops; the founder asked for a queue (Q11) |

---

*Change log:*
- 2026-12-08: first version, for the commission network.
