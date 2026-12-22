# Performance Architecture

> **Status:** Draft v0.2 · **Owner:** Founder · **Last updated:** 2026-12-22 ·
> **Related:** [PRD](../product/prd.md) · [Architecture overview](overview.md) · [Security](security.md) · [ADR-0004 stack](adr/0004-typescript-monorepo-stack.md) · [ADR-0005 agent](adr/0005-llm-provider-and-agent-design.md) · [ADR-0006 PWAs](adr/0006-web-first-pwa-no-native-apps.md) · [ADR-0010 guide](adr/0010-guest-guide-server-rendered-without-client-framework.md) · [ADR-0011 Google Maps](adr/0011-google-maps-recorded-third-party-exception.md) · [ADR-0013 provider panel](adr/0013-provider-panel-browser-page-with-offline-queue.md)

Guests open the guide on mid-range phones over mobile networks across the Americas, often while
standing at the door. Hosts work from their phones. Businesses validate codes and register
purchases at the cash desk, on a phone, often with a weak signal and a queue of customers. This
document sets the performance targets, the design choices that meet them, and how they are
verified.

The commission network removes the copilot, Explore, the inbox, extras payments and PMS
integrations in spec 025 ([ADR-0015](adr/0015-remove-copilot-explore-and-inbox.md)); their budgets
leave with them (§6.1).

## 1. Targets

| Area | Metric | Target |
|---|---|---|
| Guest guide | Largest Contentful Paint (LCP) | ≤ 2.5 s at p75, mid-range mobile on 4G; the LCP element is text painted in the first paint |
| Guest guide | Interaction to Next Paint (INP) | ≤ 200 ms at p75 |
| Guest guide | Cumulative Layout Shift (CLS) | ≤ 0.1 at p75 |
| Guest guide | Time to First Byte (TTFB) | ≤ 800 ms at p75 (served from the CDN) |
| Guest guide | Usability floor on slow 3G | The check-in card, Wi-Fi network name, and house rules readable within 5 s |
| Guest guide | Page script | ≤ 15 KB gzip; the chat loads on demand, ≤ 30 KB gzip for its script and styles |
| Guest guide | Page total | ≤ 150 KB gzip for script, styles, and a rendered home page (`size:check`) |
| Guest guide | Initial page weight with above-the-fold images | ≤ 500 KB, excluding lazy-loaded media and the map frame |
| Host portal, provider panel, admin portal | LCP and INP | ≤ 2.5 s and ≤ 200 ms at p75 on mobile |
| Host portal, provider panel, admin portal | Initial JavaScript | ≤ 175 KB gzip per route (`bundle:check`); editor routes 130 KB. Raised from 150 KB on 2026-11-23 because React and Next.js alone take about 133 KB |
| Every app in Lighthouse CI | Lab thresholds, median of 3 runs | LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, accessibility ≥ 0.95. Four signed-in portal pages are not checked for LCP until a signed-in run exists (§6.2) |
| API (excluding LLM calls) | Latency | p95 ≤ 300 ms, p99 ≤ 1 s |
| API | Code validation (P2) | p95 ≤ 300 ms |
| API | Purchase registration (P3), without the photo upload | p95 ≤ 500 ms |
| Provider panel | Invoice photo before upload | Resized in the browser to a long edge of 1,600 px and ≤ 500 KB |
| Agent | First token / full reply | ≤ 3 s / ≤ 10 s at p90 (NFR-01) |
| Agent | Holding reply or emergency card when the policy decides before generating (cap reached, mandatory escalation) | ≤ 2 s at p90 |
| Notifications | Unanswered-question and emergency alerts sent after the decision | ≤ 60 s at p95 |
| Imports | Spreadsheet validation (H4 template, CSV) | 500 rows in ≤ 30 s |
| Availability | Guide and chat | 99.5% monthly (NFR-02) |

The constitution's floor is that the guide stays usable on slow 3G; the targets above are
measured on 4G. API targets are measured at p95 in staging with the `perf/` scripts.

## 2. Guest guide delivery

- **Static first.** Published guide pages are rendered per language and cached by the CDN for 60
  seconds (`s-maxage=60`), and served stale for a day if the origin fails (`stale-if-error`), so
  most guide traffic never reaches the API or the database and the guide stays available when the
  API is down (NFR-02). No `stale-while-revalidate`: browsers apply it too and would show an
  unpublished guide once more (spec 004 research R9).
- **Dynamic only where needed.** These parts are dynamic:
  - the chat;
  - restricted sections, which are never cached ([SEC-04](security.md#4-controls));
  - stay-specific content: the guest's points, extras requests and bookings.

  The business list and business pages (G4, G5) are cacheable like guide pages. Spec 028 decides
  whether the active stay's Benefits code is part of the cached page or fetched.
- **Lean JavaScript.** Pages are rendered on the server with React and never hydrated
  ([ADR-0010](adr/0010-guest-guide-server-rendered-without-client-framework.md)); one small script
  (budget 15 KB gzip) adds Show code, the forms, sheets, and offline reading. The chat widget loads
  when the guest taps it, not in the initial bundle. Benefits adds no script: the QR is an inline
  SVG rendered by the server, and category chips and filters are links.
- **Media:**
  - Images are processed on upload into AVIF and WebP variants at several sizes.
  - Images below the fold are lazy-loaded.
  - Explicit dimensions prevent layout shift.
  - Videos show a poster and stream only on tap. Block videos are host uploads only (Q9).
  - Tiles, photos, maps and QR codes never become the LCP element.
- **Fonts:** a system font stack, or one self-hosted, subset variable font with
  `font-display: swap`.
- **Offline (PWA).** The service worker saves guide pages network-first and images cache-first as
  the guest views them, and marks saved copies with their time. Restricted values and every
  personal guest response are never stored (OQ-28, decided in spec 004: no offline codes). The
  Benefits code and its QR may be saved, because the code opens no door.
- **Third parties.** No third-party scripts on the guide. The one recorded exception is the Google
  Maps Embed iframe on G1 «Cómo llegar» and G5 ([ADR-0011](adr/0011-google-maps-recorded-third-party-exception.md)):
  - built on the server, so it adds no script and does not count toward `size:check`;
  - `loading="lazy"`, below the fold on phones, with a placeholder of its final size (CLS);
  - if the desktop Lighthouse run goes over budget, the frame waits for the page's `load` event.

  WhatsApp, Uber, Google Maps and Waze are links; their logos are inline SVGs we host. Analytics
  are first-party and lightweight.

## 3. Agent latency

- **Delivery.** The chat polls for the reply (every 1.5 seconds while one is pending, every 5
  seconds otherwise) instead of streaming, because a reply is shown only after its checks pass
  (spec 005).
- **Prompt cache pre-warm.** When the guest focuses the chat input, the API sends a
  `max_tokens: 0` request with the same model, effort, and prefix as real traffic. The property
  context is then cached before the first question arrives.
  - At most once per conversation per 5 minutes.
  - Skipped when the cache is likely warm.
- **Speculative generation (to validate).** Generate the reply in parallel with
  classification.
  - The reply is held until the policy engine decides; the guest never sees it earlier.
  - When the policy hands off, the reply is discarded.
  - Adopt it only if evals show no regression and the extra token cost is acceptable.
- **Effort:** `low` for chat (ADR-0005).
- **Timeouts and fallbacks:**
  - Classification times out at 5 s and generation at 20 s. On timeout, the guest gets the holding
    reply with the booking channel, and the question goes to the host's unanswered list.
  - The SDK retries 429 and 5xx errors with backoff.
  - A circuit breaker switches to degraded mode during provider incidents.

## 4. Backend and database

- **Single region.** API, worker, and PostgreSQL live in the same US East region, close to both
  the US and Latin America. The CDN covers the distance to guests. Consider a second region only
  if real-user data shows API latency problems.
- **Connection pooling.** The provider's pooler (or PgBouncer) serves the API, because serverless
  functions open many connections. pg-boss uses its own small pool.
- **Indexes.** Composite indexes lead with `workspace_id` or `business_id` (and `property_id`
  where relevant). Every new index is declared in the spec's `data-model.md` next to the query it
  serves, and every plan reviews the query plans of its hot paths.
- **Hot network paths.**
  - Code validation is one indexed lookup on the normalized code, plus the rate-limit counters,
    in one transaction.
  - Purchase registration is one insert keyed by the validation ID (unique), the points and host
    earnings entries, and the presigned upload URL. The photo goes straight to storage, outside
    the measured request.
  - Balances (points per code, payable earnings per host) are sums over indexed ledger entries
    ([ADR-0012](adr/0012-commission-ledger-and-statements.md)). A cached balance needs metrics
    first.
- **RLS that stays fast.** Policies compare indexed columns with the session's workspace or
  business setting, evaluated once per statement, not once per row. No per-row function calls in
  policies.
- **Growth tables.** Chat messages, agent traces, the audit logs, analytics events, code
  validations, purchases and ledger entries are partitioned by time or archived by retention jobs
  ([security §1.1](security.md#11-network-data)).
- **Queries.**
  - No N+1 queries. Hot endpoints (code validation, purchase registration, statements, the guide
    pages, the host's lists) have integration tests that fail on N+1 queries.
  - Lists use cursor pagination; no endpoint returns an unbounded list.
- **No Redis in the MVP.** The CDN, PostgreSQL, and small in-process caches are enough. Rate
  limits, including the code-validation limits, live in PostgreSQL (`rate_limit_bucket`). A cache
  datastore needs an ADR backed by metrics (constitution, Principle VII).
- **Background work.** Imports, translations, document extraction, notifications, month close,
  statements, reminders, payout exports and emails run in the worker with pg-boss and concurrency
  limits.
  - Each job is idempotent per key (for example `statement-close:{businessId}:{YYYY-MM}`).
  - Jobs retry with backoff, then go to a dead-letter queue that raises an operations alert.

## 5. Capacity and load testing

- **Design target:** the pilot is small (10 to 15 businesses and about 100 properties in La
  Fortuna), and the design must hold at 50 zones without a rewrite: about 5,000 properties and
  50,000 guest conversations per month (NFR-09).
- **Back-of-the-envelope load:**
  - Chat: at about 15 messages per conversation, about 750,000 messages per month, or 0.3 per
    second on average. Check-in afternoons (15:00–18:00 local time) concentrate traffic; with a
    10× peak factor, about 3 messages per second.
  - Network: at 4 stays per property per month and about 3 purchases per stay, 5,000 properties
    make about 60,000 purchases a month, or about 2,000 a day. With a 10× dinner-time peak, that is
    still well under one purchase per second, and code validations are of the same order.
  - That is small for the backend. **The binding constraints are the LLM provider's rate limits
    and cost**, so check the Anthropic rate-limit tier before the pilot.
- **Load tests (`perf/k6`):**
  - The guide, chat, imports, code validation and purchase registration, with the LLM mocked at a
    realistic latency distribution.
  - They run before the public launch and before each phase exit, and measure the API targets in
    §1 at p95 in staging. Results are recorded in the repository.

## 6. Monitoring

- **Real-user monitoring:** Core Web Vitals by country, device class, and connection type,
  collected with the `web-vitals` library.
- **Lighthouse CI** runs on every pull request and every push to `main` with the thresholds in §1
  (`lighthouserc.json` for the portal, `lighthouserc.guide.json` for the guide). It loads each
  page three times with Lighthouse's simulated mobile throttling and checks each budget against
  the median of the three runs, so one noisy run on a shared CI machine does not decide the
  result. A regression fails the pull request. One exception is recorded in §6.2.
- **A bundle-size check** runs in CI for the portal (`bundle:check`) and the guide
  (`pnpm --filter @guidesk/guide size:check`).
- **SLO dashboards and alerts** (error-budget burn) cover:
  - guide availability;
  - agent latency;
  - API latency, with code validation and purchase registration on their own;
  - notification delay;
  - worker jobs in the dead-letter queue.
- **Agent traces** record latency per stage: classify, decide, generate, and checks.
- **Business events** carry their timing: code validated, purchase registered (with its arrival
  delay when it was queued), statement sent and paid, payout made.

### 6.1 Budget files

Each spec keeps `apps/portal/bundle-budget.json`, `lighthouserc.json` and `lighthouserc.guide.json`
in step with its routes, in the same pull request.

- **Removed** with their features (specs 025 and 032): `/es/inbox`, `/es/inbox/copilot`, the
  property `conversations` routes, the per-property `assistant` route, the property `explore`
  route, `/es/settings/explore`, `/es/settings/payouts`, `/es/properties/new/pms`,
  `/es/properties/new/duplicate`, `/es/settings/integrations`, the two `/es/shared-content` routes,
  `/es/settings/workspace`, `/es/properties/new/listing`, the guide `uploads` sub-page, the
  per-property `analytics` route, `/share/poster`, and the guide's `/explore` URL. Routes with a
  successor redirect (for example `/requests` to `/extras`).
- **Added** with their pages, at the paths their specs set (the UI plan §8.2 lists the proposed
  ones): the host's home, questions, extras and earnings routes, the house-data route, the
  provider panel's routes, and each admin route; Lighthouse adds the host home, the provider
  sign-in and Validar, and the guide's `/benefits` and business pages.

### 6.2 Exception: four signed-in pages are not checked for LCP

The founder approved this exception on 2026-12-22, through the coordinator. Asked «¿Publico
ahora con la excepción temporal de velocidad para esas cuatro páginas, o prefieres arreglar primero
la velocidad?», the founder answered «Sí, publica». The founder had been told four things:
- the exception is temporary;
- it covers only Inicio, Propiedades, Nueva propiedad and the guide editor;
- those pages take 3.0–3.5 s signed in, on `main` too;
- the 2.5 s target does not change, and the next work is to measure them signed in and make them
  faster.

The portal's Lighthouse job runs only the portal, with no API, so `/api/v1/me` fails on every
signed-in page. Four of the eleven URLs in `lighthouserc.json` have nothing on screen but the shell
until the account loads:
- `/es/home`;
- `/es/properties`;
- `/es/properties/new`;
- a house's `/guide`.

Before spec 041 these pages stayed on their skeleton for good. What the job measured as their LCP
was the shell's first paint, about 1.2 s; the element was a label in the bottom tab bar. No page
content ever arrived. Spec 041 FR-015 shows a failed account load with a retry, and that message is
now the largest element, at about 3.0–3.5 s.

On those four pages the job checks CLS, TBT and accessibility, but not LCP. The other seven pages
keep every check. `lighthouserc.json` does this with two `assertMatrix` patterns that match
opposite sets of URLs. A URL added to the list gets every check unless it is added to the
signed-in pattern.

**The 2.5 s target in §1 still applies to these pages, and they miss it in the lab.** Measured
locally on 2026-12-22, signed in, with the API and one house (Lighthouse 13.6, its default mobile
emulation, median of 3 runs):

| Page | `main` at b96fbdcf | Spec 041 |
|---|---|---|
| `/es/home` | 3.44 s | 3.28 s |
| `/es/properties` | 3.43 s | 3.46 s |
| `/es/properties/new` | 3.26 s | 3.05 s |
| A house's `/guide` | 3.35 s | 3.38 s |

Their largest text appears only after the account and the page's data load, so Lighthouse's
simulation counts every script that loaded before it (§9). The follow-up is in the implementation
plan, §2.5:
- a Lighthouse run in CI, signed in against a seeded API, with LCP checked against the §1 target;
- the work that brings these pages under 2.5 s.

Until then, nothing in CI checks these four pages' LCP.

## 7. Resilience and degraded modes

| Failure | Behavior |
|---|---|
| LLM provider down or slow | The guide works. The chat sends the holding reply with the booking channel, and the question goes to the host's unanswered list. The circuit breaker limits retries. |
| API or database down | The published guide is still served from the CDN. The chat says the guest can write to the host on the booking platform; restricted sections show a retry message. |
| No signal at the cash desk | Validation cannot run, and P2 shows a network error with a retry. A purchase after an online validation waits in the offline queue and sends when the panel is open and online (ADR-0013). |
| Google Maps blocked, offline, or no key | The map placeholder stays with the written address; Google Maps, Waze and «Pedir Uber» links still work; pickers fall back to «Pegar enlace», «Usar mi ubicación» and coordinates (ADR-0011). |
| A worker job keeps failing | It retries with backoff, then lands in the dead-letter queue with an alert. Month close and reminders are idempotent, so a rerun is safe. |
| Email provider down | Push notifications continue. Emails are queued and retried. |

A second path to Claude through another cloud (Amazon Bedrock or Google Cloud) will be evaluated
later. Adopting it requires an ADR.

## 8. Provider panel, admin portal and map pickers

- **Provider panel** ([ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md)):
  - the portal budgets apply: ≤ 175 KB gzip per route and a text LCP;
  - no scanner and no QR decoder (C17), so no camera code in any route;
  - the offline queue is our own small code over IndexedDB, with no library and no service
    worker; it sends one purchase at a time, oldest first;
  - the invoice photo is downscaled in the browser before it is stored or sent, with no library.
- **Admin portal:** the same budgets; it is desktop first, and its tables use cursor pagination.
- **Map pickers** (H4, H5, A2): the Maps JavaScript API is Google's script, loaded only when a
  picker opens, outside the route's first load. The bundle check keeps measuring the first load,
  and the pickers are not on the Lighthouse URL list. Our picker code is a small lazy chunk.
- **Static lists:** the provincia, cantón and distrito list loads only on the routes with address
  fields (H5, A2).

## 9. Performance in the workflow

- Every plan with UI or a hot path declares its performance budget, based on §1, and its
  acceptance tests check it (constitution, Additional Constraints).
- Lighthouse CI, the bundle-size checks, the N+1 tests and the load tests are the gates.
- Keep the largest element above the fold as text that the server renders, so it is in the first
  paint. Lighthouse's simulated LCP then counts only the HTML and the CSS. When the largest element
  is an image, or is text that appears only after the account loads, the simulation also counts
  every script that loaded before it: about 1.4 s more on the portal. For this reason the
  signed-in shell draws the logo inline instead of as an `<img>`, and the blank property form
  renders its heading on the server.

---

*Change log:*
- 2026-12-08: updated for the commission network.
- 2026-12-22: §6.2 records that four signed-in portal pages are not checked for LCP until a
  signed-in Lighthouse run exists, with their measured numbers (spec 041).
