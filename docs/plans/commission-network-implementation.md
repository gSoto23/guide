# Commission Network: Implementation Plan

**Status:** draft, 2026-12-08. Every product and UI question is decided: the 39 pages are approved, and C1–C25 and Q1–Q20 are answered in the UI plan.

**Inputs:**
- the product definition, "Guidesk: definición del producto" (Claude Docs, Spanish);
- the pages doc (39 pages with mockups, approved on 2026-12-08);
- the UI plan, [commission-network-ui-integration.md](commission-network-ui-integration.md);
- the [constitution](../../.specify/memory/constitution.md).

**Who does what:**
- an implementer session builds the specs in the order below;
- an auditor session reviews every pull request;
- a coordinator session works with the founder.

The UI plan says how each page looks and which components it uses. This plan covers four things:
- the order in which everything gets built;
- how data, APIs, security, scale and performance are handled;
- how quality is enforced;
- how the work runs without the founder watching.

## Contents

1. [What this plan delivers](#1-what-this-plan-delivers)
2. [Rules every spec follows](#2-rules-every-spec-follows)
3. [Phase 0: foundations](#3-phase-0-foundations)
4. [Build sequence](#4-build-sequence)
5. [The specs](#5-the-specs)
6. [Data model](#6-data-model)
7. [Security model](#7-security-model)
8. [Testing and the audit](#8-testing-and-the-audit)
9. [Environments and release](#9-environments-and-release)
10. [Autonomy protocol](#10-autonomy-protocol)
11. [Founder gates](#11-founder-gates)
12. [Risks](#12-risks)
13. [Definition of done](#13-definition-of-done)

## 1. What this plan delivers

The product in the definition:
- **Guidesk Benefits:**
  - one code per stay, valid in every network business;
  - a provider panel to validate the code, register purchases (amount, invoice photo, required location, an offline queue) and redeem points;
  - guest points redeemed for souvenirs;
  - WhatsApp bookings at businesses that take them.
- **Money:**
  - monthly statements and collection from businesses;
  - host earnings and payouts (IBAN or SINPE Móvil, 45 business days, only from what the business paid);
  - plans per property (Free, Pro, Business) with reply caps and top-ups.
- **Surfaces:**
  - the guest guide v2 (G1–G9);
  - the host portal v2 (H1–H14);
  - the provider panel (P1–P6);
  - the admin portal (A1–A7);
  - the public pages (W1–W3).
- **Removals:** the host copilot, Explore (Viator and Civitatis), the conversation inbox, extras payments with their 10/7/5 % fees, PMS integrations, property duplicate, and the «Contenido compartido» menu (sharing becomes a per-block choice, Q3).

**Out of scope:**
- production deploys (they wait for the founder);
- Uber with a commission («Pedir Uber» is a link);
- native apps, and installing the provider panel (Q13);
- final legal texts (OQ-35);
- real electronic invoices and real plan charges (they wait for the legal entity, OQ-01, and a gateway account; until then the code paths use the simulated adapters described in §5).

## 2. Rules every spec follows

### 2.1 Spec first

Each step in §4 is one Spec Kit feature (constitution I):
- The phases run in order: specify → clarify → plan → tasks → analyze → implement.
- Each feature gets its own branch `NNN-short-name`, small Conventional Commits, and one pull request.
- Clarifications take the recommended option and are recorded in the spec. Choices that change the product go to the founder (§10).
- Every `plan.md` passes the Constitution Check. It has a **Security considerations** section, a performance budget, and a Complexity Tracking entry for anything beyond the simplest design.

### 2.2 No unused code

The founder's rule: the repo holds no code that nothing uses.

- **A spec that replaces something deletes it in the same pull request.** That covers:
  - source files, exports and types;
  - unit, integration and e2e tests, fixtures and mocks;
  - i18n keys and namespaces;
  - routes, redirects that have expired, and entries in `bundle-budget.json` and the Lighthouse configs;
  - env vars, SST secrets and infra resources;
  - workspace dependencies;
  - mentions in docs.
- **The schema history stays.** Applied migrations are never edited or deleted. A new migration drops the old tables, columns, enums and policies.
- **Flags are temporary.** Feature flags exist only while a feature is incomplete on `main`. The spec that finishes the feature removes the flag and the old path.
- **CI enforces it.** The unused-code gate (knip, added in Phase 0) runs on every pull request and must pass. An ignore entry needs a written reason in the config. The auditor rejects ignores without one.
- **Nothing speculative.** A spec builds what its pages need now (constitution VII). There are no "for later" helpers, unused props, or generic layers with one caller.

### 2.3 Security

Every spec follows constitution VI and the auditor's checklist (`docs/audit/standards.md`, mapped to OWASP ASVS 5.0 level 2):
- **Database:** RLS on every new table, checked by `pnpm lint:rls`, with tests that prove another workspace or business cannot read or write it.
- **Authorization:** one authorization matrix per role (§7.1), tested at the API.
- **Input:** validation at every API boundary with the shared contracts.
- **Restricted data:** payout details and access codes use field-level encryption through `packages/vault`. They never reach logs, LLM prompts or analytics.
- **Uploads:** presigned, limited by type and size, checked by magic bytes, stored privately, and read through short-lived signed URLs.
- **Rate limits:** on code validation, sign-in, the join form, and the missing-purchase report.
- **Idempotency:** every write a phone can repeat is idempotent, such as purchase registration from the offline queue.
- **Admin audit log:** every staff write records who, what, when and the before/after values.
- **Secrets:** only in SST secrets, never in the repo, logs or chat.

### 2.4 Scalability

The pilot is small: 10–15 businesses and about 100 properties in La Fortuna. The design must still hold at 50 zones without a rewrite.

- **Money:**
  - amounts are integers in colones, and percentages are integers in basis points;
  - each purchase keeps a snapshot of the offer's percentages, so a later edit never changes the past;
  - balances come from ledger entries, not from mutable totals.
- **Indexes:** every new index is declared in the spec's `data-model.md` next to the query it serves.
- **Pagination:** lists use cursor pagination, and no endpoint returns an unbounded list.
- **Background work:** month close, statements, reminders, exports and emails run as pg-boss jobs in `apps/worker`. Each job is idempotent per key (business and period, for example), with retries and a dead-letter queue.
- **Queries:** hot endpoints have integration tests that fail on N+1 queries.
- **Images:** the browser resizes invoice photos to a long edge of 1,600 px and at most 500 KB before upload (UI plan §8.2), and the server checks the result.

### 2.5 Performance

The UI plan §8.2 budgets apply to every spec:
- portal JS ≤ 175 KB gzip per route;
- guide script ≤ 15 KB and page ≤ 150 KB;
- Lighthouse LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms and accessibility ≥ 0.95, with the LCP painted as text.
- **Signed-in pages (spec 041's follow-up, done in spec 042):** the portal's Lighthouse job runs
  with no API, so `/es/home`, `/es/properties`, `/es/properties/new` and a house's guide editor
  are measured by their own job, `performance-signed-in`, signed in against a seeded API
  ([performance §6.2](../architecture/performance.md#62-the-signed-in-check-and-propiedades-exception)).
  The pages now draw their first data on the server. Inicio, «Agregar propiedad» and the guide
  editor must arrive with their heading in the server's HTML and pass first contentful paint, CLS
  and accessibility signed in. The portal's job still checks the four pages' TBT without the API.
  - **Open:** those three pages' simulated LCP is a warning, under the founder's waiver of
    2026-12-22. A heading painted even 1 µs after the first paint is estimated from everything
    before it: 2.6–3.7 s locally, and over 2.5 s on the scripts alone. With DevTools throttling the
    pages are at 1.85, 1.84 and 2.04 s (local medians). It ends when the work that cuts the host
    pages' scripts lands.
  - **Open:** Propiedades is at 3.1–3.2 s in Lighthouse's simulation and 1.9–2.3 s with DevTools
    throttling (on CI: 3.20 s and 2.16–2.17 s, medians). Its LCP stays unchecked, under the founder's waiver in spec 041's Complexity
    Tracking, until the founder decides. The target is not lowered; any change to it or to the
    method is the founder's decision. §13's definition of done waits on that decision.
  - **Open:** signed in, on CI's runner, the four pages block for 201–1271 ms per run, with or
    without the server read, so TBT is only a warning in the signed-in job, under the founder's waiver of 2026-12-22
    (spec 042's Complexity Tracking). It ends when the separate work that cuts the host pages'
    scripts brings them under 200 ms on CI's runner.

API targets, measured at p95 in staging with the `perf/` scripts:
- code validation ≤ 300 ms;
- purchase registration ≤ 500 ms, not counting the photo upload;
- guide pages as today.

### 2.6 Accessibility and languages

- Every surface meets WCAG 2.2 AA (constitution), as the UI plan §8.2 lists.
- Every text exists in Spanish and English.
- The theme is light only (spec 024).

### 2.7 Observability

- Structured logs carry the request id, traces and error tracking, as today (constitution VIII).
- New business events: code validated, purchase registered (with its arrival delay when queued), points earned and redeemed, booking created and answered, statement sent and paid, payout made.

### 2.8 Review and merge

A pull request that changes code merges only when all of these hold (a docs-only pull request, such as a plan or the presentation, needs only CI):
- CI is green;
- the auditor replied `APPROVED <sha>` for the last commit;
- the spec's tasks are all checked;
- the staging deploy that follows is green.

**Validation time** (the founder, 2026-12-14: «Sí, aplícalos todos»; from #106's merge on). These change how the checks run, not the rule above:
- **One full run, CI's.** Before a push, the implementer runs only the fast gates (format, lint, typecheck, unit tests, build, bundle size) and the integration and e2e specs for the areas the change touches. CI is the full run, so the whole API, worker and e2e suites are not rerun locally. A change to layout or text runs its specs with `scripts/e2e-linux.sh`, in CI's Linux browser and fonts, and a new regex passes the `regexp/no-super-linear-*` lint rules, which match CodeQL's polynomial check.
- **Docs before review.** Tasks are ticked and docs logged before the pull request goes to the auditor. If the only commits after an `APPROVED <sha>` head change docs (every file listed by `git diff --name-only <sha>..HEAD` is under `docs/` or is a `specs/**/*.md`), no new approval is needed: the pull request merges on the new head with `--match-head-commit` once CI is green. Any code file means a new approval.
- **One review pass.** The auditor sends all findings in one pass. NITs don't block; they go to a follow-up list in the spec's `tasks.md`.

## 3. Phase 0: foundations

Phase 0 writes no product code. It lines up the documents and the gates the specs depend on.

| Step | Output | Done by | Gate |
|---|---|---|---|
| 0.1 | Merge the UI plan (PR #56) and this plan | Coordinator | — (the founder said on 2026-12-08 to start now; partners' comments come in as changes) |
| 0.2 | **Constitution 2.0.0** (MAJOR): see below | Implementer, through `/speckit-constitution` | — |
| 0.3 | **Product docs rewritten in English:** `docs/product/` vision, business model, personas, PRD and roadmap; `docs/glossary.md`; `docs/open-questions.md` (close what was decided, add what is new) | Implementer | — |
| 0.4 | **Architecture docs:** `docs/architecture/overview.md`, `security.md` (new data classes, §7.3) and `performance.md` (new routes and API targets) | Implementer | — |
| 0.5 | **ADRs:** 0011 Google Maps as a recorded third-party exception; 0012 the commission ledger and statements; 0013 the provider panel as a browser page with an offline queue (IndexedDB, no service worker); 0014 the benefits code (format, entropy, rate limits); 0015 removing copilot, Explore and the inbox (it supersedes the parts of ADR-0005 they used); an update to ADR-0007 (Tilopay moves from extras payments to plan billing) | Implementer | — |
| 0.6 | **Quality gates:** the auditor's pull request with `docs/audit/standards.md`, the baseline audit, the knip gate, the removal of code that is unused today, an e2e job in CI, and path filters on the paid eval jobs (§8) | Auditor | — |

**Constitution 2.0.0 changes:**
- **Principle II, Platform Compliance by Design, is redefined.** On 2026-12-08 the founder decided that Guidesk no longer follows Airbnb's policies, because it only reads iCal calendars. The `PC-xx` constraints in `docs/research/platform-policies.md` stop being product requirements, and their risk to the host's listing stays recorded as a risk. Two rules are kept:
  - Guidesk integrates with platforms only through official channels (iCal today), with no scraping or credential sharing.
  - The guide stays optional, and access to the property never depends on a purchase, a registration or a third-party app.
- **The disclosure rule is removed.** The rule said any financial benefit the host or Guidesk gets from a recommended service is disclosed to the guest. The founder removed it on 2026-12-08, so Benefits shows no commission line.
- **Principle VIII:** replace "traceable from the host's inbox" with "traceable from the unanswered-questions view and the admin logs".
- **Additional Constraints** gains the list of recorded third-party exceptions:
  - Google Maps: the Embed iframe in the guide, and the Maps JavaScript API on the picker routes only (Q20);
  - WhatsApp as `wa.me` links;
  - Uber as a deep link;
  - the WhatsApp and Uber logos as SVGs we host.

## 4. Build sequence

The order follows the UI plan §8.1, which the founder approved with the pages. Spec numbers are given at `/speckit-specify` time, so the numbers below are provisional.

| Order | Spec | Pages | Depends on | External gate |
|---|---|---|---|---|
| 1 | **025 Simplification** (n1) | Removals (UI plan §6) | Phase 0 | — (the founder allowed dropping the removed features' data in staging) |
| 2 | **026 Guide v2** (n2) | G1, G2, G3, G7 (host requests), G8; house data in H5; H4 template columns | 025 | Google Maps project and keys (§11). Until they exist, the map falls back to the «Cómo llegar» links, and the fallback stays only as the no-key path the spec defines |
| 3 | **027 Admin base** (n5a) | A2, A3, A7 | 026 (map picker) | — |
| 4 | **028 Benefits: code and points** (n3) | G4, G5, G6; the code in H5 and H8 | 026, 027 | — |
| 5 | **029 Provider panel** (n4) | P1–P5 | 028 | — |
| 6 | **030 WhatsApp bookings** (n11) | G9, the booking rows of G7, P6, the A2 booking fields, the A4 audit line | 029 | — |
| 7 | **031 Earnings and payouts** (n6) | H12, A5, A6 | 029 | The accounting advisor's review of the statement and payout flow. Real electronic invoices wait for OQ-01; until then statements carry a simulated invoice reference |
| H1 | **031 hardening** (from the review of PR #97 on 2026-12-11) | A6 and the money emails and alerts (no new pages) | 031, its staging check T039 | — (its own PR right after 031, before 032; S2 and S3 first. Must merge before Guidesk pays real money, which also waits for the advisor's review and OQ-01) |
| D1 | **Demo network data** (moved out of 031 T036 on 2026-12-10) | Demo data for G4–G9, H12, P1–P6, A2–A6 in the demo workspace | 031 | — (merged as #109 on 2026-12-14; V1 takes its screenshots from the demo workspace on staging) |
| 8 | **032 Host portal v2** (n7; may split into a and b) | H2–H7, H9, H10, H13, H14, the final host menu | 026, 028, 031 | — |
| 9 | **033 Admin, the rest** (n5b; split a/b on 2026-12-15) | A1, A4 | 029, 030, 031 | — (033a: A1, A4 and «Levantar pausa», built in specs/033-admin-rest; 033b: staff corrections after the 30-minute window and reversals of redemptions, built in specs/033b-staff-corrections; the founder confirmed the five 033 recommendations on 2026-12-15) |
| 10 | **034 Plans and billing** (n8) | The plan and card parts of H3 and H14; A7 volume pricing | 032 | OQ-01 and a gateway account (OQ-13, OQ-37). Until then the existing simulated payments adapter charges nothing |
| V1 | **Visual review** (added by the founder on 2026-12-10) | All pages of the pages doc, on phone and desktop | 032, D1, the media CSP fix (#110) | — (next after #110, before 033, by the founder's order of 2026-12-14; 033's pages get the same check when 033 merges; the founder reviews the screenshot set) |
| V2 | **UX V2** (the UX/UI review of 2026-12-15, approved by the founder that day) | The ten shared fix packages over the host portal, admin, guide and public pages | 034a | — (V2a, packages 1–5, in specs/035-ux-v2a; then V2b, packages 6–10; then 034b. The B6 copy change (#127) comes first) |
| P1 | **iCal export** (n9) | H8 «Calendarios iCal» | 025 | — |
| P2 | **Printed material** (n10) | H11 | 026, 028 | — |
| P3 | **Public pages** | W1, W2, W3 | 025; W1 screenshots after 028 | W3 needs the lawyer (OQ-35) before launch, not before merge |

**Phases.** The auditor audits `main` as a whole at the end of each phase:
- Phase 1 is 025.
- Phase 2 is 026.
- Phase 3 is 027–030.
- Phase 4 is 031, then its staging check (T039) and H1, in that order (the coordinator's order of
  2026-12-11). D1 merges wherever it fits before V1; on 2026-12-14 the founder put it next, after
  #106 and a small tooling pull request (a lint rule for super-linear regexes, and the
  layout-sensitive e2e specs run in CI's Linux image and fonts), before 033.
- Phase 5 is 032, D1, the media CSP fix (#110), the visual review V1, then 033. On 2026-12-14
  the founder moved V1 before 033, right after #110, so that photos render in its screenshots.
  033 starts only once V1 has merged; its pages (A1, A4) get V1's check when it merges.
- Phase 6 is 034a, the B6 copy change, V2a, V2b, then 034b (the founder's order of 2026-12-15).

**Parallel track.** P1–P3 can run while a main-line spec waits on a gate. They run in their own worktree and only when their files do not overlap the main-line spec in progress. At most two writers work at once (§10).

## 5. The specs

Each entry lists what the spec must cover beyond the pages, which the UI plan already maps. The spec's own `plan.md` holds the detail.

### 025 Simplification (n1)

- **Delete** each removed feature end to end, following the §2.2 checklist:
  - copilot, Explore (Viator and Civitatis), the conversation inbox;
  - extras checkout, payments and platform fees;
  - PMS integrations, property duplicate, and the shared-content page.
  §5.1 lists what belongs to each.
- **Data:** one migration drops the removed tables, columns, enums and RLS policies. The founder allowed it to run in staging, where the data is synthetic.
- **Kept, not removed:**
  - the unanswered-questions flow, which moves to H9 in 032;
  - the extras catalog and requests without payment (G7 and H10);
  - the payments adapter, which plan billing reuses in 034;
  - shared blocks, which become a per-block choice in 032.
- **Redirects** for removed routes, listed in the UI plan §6. Each one has an end date and is removed when it expires.
- **Done when:**
  - knip, lint, typecheck and tests are green;
  - the bundle budget entries of the removed routes are gone;
  - the deleted code is no longer in the repo;
  - staging runs without the removed features.

### 026 Guide v2 (n2)

- **House data (H5 «Editar datos de la casa»):**
  - access method with its codes: keybox, gate code, keys in person, reception. Codes reuse `restricted_value` (kinds `door`, `gate`, `lockbox` exist today), stay encrypted, and show only with the stay link;
  - the check-in note (Q14);
  - the written address: provincia, cantón and distrito from static lists, otras señas, and a postal code filled from the distrito (Q16);
  - the map pin.
  The H4 Excel template gains the access and address columns.
- **Guide:**
  - the G1 check-in card;
  - «Cómo llegar» with the written address, Copiar, Google Maps, Waze and «Pedir Uber»;
  - the G2 block video as a host upload only (Q9);
  - the G3 chat sheet;
  - extras requests by WhatsApp or email with statuses (G7);
  - G8 outside the stay.
- **Google Maps (UI plan §5.4):**
  - the Embed iframe in G1, loaded lazily;
  - `MapPicker` in H4 and H5 with the Maps JavaScript API, loaded when the picker opens;
  - a CSP variant only on the picker routes, first without `'unsafe-eval'` (Q20);
  - `geolocation=(self)` only on the routes that need it.
- **WhatsApp button:** one `WhatsAppButton`, with white label and logo on `#008069` and `#075E54` when pressed (Q19).
- **H10:** approve or reject a request with a reason, so the G7 statuses are real.

### 027 Admin base (n5a)

- A staff role and an admin route group, with passkey sign-in and the admin audit log (§2.3).
- **Businesses (A2):**
  - category, zone, address with its pin, hours, photos and social links;
  - booking settings;
  - status: activo → avisado → fuera de la red;
  - provider accesses by email with a role, Dueño or Caja.
- **Offers:** the guest discount, the Guidesk commission and the host commission, set per business and per offer. Versioned, so purchases keep a snapshot.
- **Souvenir catalog (A3):** the price in points, and the cost Guidesk pays the shop.
- **Accounts (A7):** reply top-ups, demo accounts, and the AI-help cap (30 a month per property, proposed).
- **Zones:** La Fortuna first. The guide hides Benefits where a zone has no active business (Q12).

### 028 Benefits: code and points (n3)

- **Codes:**
  - one code per stay, created when the stay is created or imported;
  - valid on the stay dates, and the host can extend it up to 30 days;
  - shown in G4 with an inline-SVG QR rendered by the server;
  - the property link shows the active stay's code during that stay; the stay link alone carries access codes.
  Format and entropy follow ADR-0014: a zone prefix plus random characters, enough to make guessing useless behind the rate limits in §7.2.
- **Points:**
  - 1 point per ₡1,000 of a registered purchase, rounded down;
  - kept in a points ledger per code, with no colón value;
  - redeemed only at souvenir shops.
- **Guide pages:**
  - G4 Benefits, with categories, the distance from the house and the zone check (Q12);
  - G5 business detail, with the Embed map;
  - G6 my points, with «¿Falta una compra?» (Q8) reaching A4.

### 029 Provider panel (n4)

- **Shell:** a browser page with no install and no scanner (C17, Q13). Passwordless sign-in for the accesses the admin creates. Owner and Cashier permissions follow §7.1; Caja sees Estado, and past months are owner-only (Q7).
- **Validation (P2):**
  - the phone's camera opens `/v/{code}`, or the cashier types the short code;
  - the result shows valid until, the zone and the offer, never the guest's name;
  - it is rate-limited and logged as a `code_validation`.
- **Purchase (P3):**
  - the total before the discount, the invoice photo, and the required location (C18), with no location meaning no purchase;
  - idempotent per validation;
  - correctable for 30 minutes, then through the Guidesk team.
- **Offline queue (Q11, ADR-0013):**
  - IndexedDB, at most 20 purchases or 10 MB;
  - sent on load, on the `online` event and every 30 s while the panel is open; iOS has no background sync;
  - the server keeps the device time and the received time;
  - validation itself needs a connection.
- **Redeem (P4):** points against the shop's catalog, debited from the points ledger, with the cost credited to the shop's statement.
- **Statement (P5):** the month's purchases, commission, redemptions netted and total. Payment instructions: before the 10th, by transfer or SINPE Móvil.

### 030 WhatsApp bookings (n11)

- **G9 booking form:** only on dates while the code is valid. It opens a prefilled `wa.me` message with the booking data, the code and a `/r/{token}` link, and no guest name.
- **P6:** confirm, propose another time, or decline. Unanswered by the booking time means «Sin confirmar». Past confirmed bookings ask «Vinieron: registrar» or «No llegaron».
- **G7:** «Mis pedidos y reservas» shows the status.
- **A2:** booking settings. **A4:** confirmed bookings without a purchase.
- The `/r/{token}` link is unguessable, and acting on it requires the business's signed-in access.

### 031 Earnings and payouts (n6)

- **Month close:** a worker job on day 1 in `America/Costa_Rica`, idempotent per business and month. It produces the statement:
  - commission minus souvenir redemptions;
  - a negative total means Guidesk owes the shop.
- **Collections (A5):**
  - the statement email with a simulated invoice reference until OQ-01;
  - mark paid;
  - reminders on the 11th and the 15th, then a call task.
- **Host earnings ledger:**
  - each purchase credits the host's share;
  - a share becomes payable 45 Costa Rica business days after the purchase, and only once the business's statement is paid;
  - amounts under ₡5,000 roll over.
  Business days skip weekends and national holidays. The holiday list lives in `packages/domain`, with a yearly update task.
- **Payout details (H12):** IBAN or SINPE Móvil, encrypted, masked on screen. Every change is emailed to the account owner.
- **Payouts (A6):** export the list for the bank, mark paid, and the host sees the payment in Ganancias. «Pedir datos» goes to hosts without payout details.

### D1 Demo network data

*Replaced by spec 039 (2026-12-21): staging holds test data only, so the demo mark, the demo kind
rules and every demo filter are gone, and every house sees one network. The demo command became
a seed for three existing accounts (host, business, staff), and a separate reset empties a test
stage but one staff account. What follows is the history.*

Moved out of 031 (T036) on 2026-12-10: the demo workspace had no network data from 028–030 either, so one follow-up seeds all of it. The 014 demo command (`apps/api/src/demo/seed.ts`) gains businesses, a zone, codes, purchases, bookings, statements, earnings in each status and a paid payout.

- **Marked demo.** Demo businesses, zones, codes, purchases, statements and payouts carry a demo mark. They stay out of A5 and A6 totals and lists by default, out of the payout run and the bank CSV, out of reminder emails and out of the pilot report. Where staff see them, a clear «Demo» label shows.
- **A fictional zone,** far from La Fortuna and any real pilot zone, so a guest on a real stay never sees a demo business in the radius list.
- **No real phone numbers.** A demo business never produces a `wa.me` link. Chosen: seeded bookings show in P6 and G7, while the demo businesses' «Reservar por WhatsApp» button is disabled with a «Demo» note and the API refuses a new booking for them. Their WhatsApp number stays empty.
- **Synthetic only.** Synthetic names and photos, no paid or partner API calls, refused on production, a security event per run, like the 014 command.
- **Idempotent on staging.** Running the command again doesn't duplicate the demo network.
- **A complete test house** (the founder, 2026-12-14), so each staging check runs in one pass. In the demo workspace it has a pin, a cover photo, Wi-Fi, a synthetic keybox or door code, a published shared block in Spanish and English, a current stay link and an ended one, and a question history. The same rules apply: marked demo, synthetic only, no real phone numbers.

*D1 as built (2026-12-14, spec 031b): migration 0063 adds a `demo` mark, copied by triggers, on businesses, zones, codes, validations, purchases, bookings, statements, earnings and payouts, and keeps demo and real kinds apart (a demo stay's code validates only at a demo business, and a zone matches businesses and houses of its own kind). The network is made once and found by later runs: one demo zone, six businesses with offers, owner access for the demo account, souvenirs, and no WhatsApp number. Each demo workspace gets about four months of purchases with drawn «DEMO» invoice photos, bookings in each state, statements paid, sent and overdue, and one paid payout. The worker's close, reminders, money emails and booking tick skip demo rows; A5, A6, the bank list and the pilot report leave them out, and «Incluir demo» shows them labelled. «Casa Demo Completa» is the third house: keybox, Wi-Fi in the house data, «Parqueo y transporte» shared with Casa Brisa, and current and ended stay links. Its 45 photos, from Unsplash and approved by the founder, go through the host upload path. A workspace purge with a booking tied to a validation failed before (any workspace); that key is now checked at commit.*

### H1 031 hardening

The review of PR #97 (2026-12-11) blocked on six items fixed in that PR, and left these for a
follow-up that must merge before Guidesk pays real money:
- **S2.** The bank list uses the payout details frozen at the export: the payout stores the
  details' `changed_at`, and a download leaves out and flags rows whose details changed or whose
  workspace is gone.
- **S3.** Statement and reminder emails can't be lost: sent in the job's transaction through the
  outbox, or stamped `emailed_at` and resent while it is null.
- **S4.** The FR-010 and FR-040 operations alerts reach someone: `reportAlert` on a close's last
  retry and on a missing holiday list, and a reader for the money dead-letter queue.
- **S5.** The bank list batches its key lookups and decrypts with bounded concurrency; the
  collections tick reads the owners once.
- **S7, the rest.** The payout policies for another workspace, an invitado and a cashier; the
  earnings trigger through the app role's cancel and correct path; a concurrent mark-paid test.
- **NITs 2 and 6–14** of the review (`review-031-ec943a2.md` in the coordinator's notes).

### 032 Host portal v2 (n7)

The host's daily screens as the UI plan maps them:
- H2 inicio, H3 properties, H5 property tabs;
- H6 builder, with the per-block «Compartir con otras propiedades» choice (Q3) and the «Más» menu (Q4);
- H7 preview with a test chat that has its own small cap (Q10);
- H9 unanswered questions, H10 extras, H13 analytics, H14 settings.

Cuenta absorbs the workspace name and logo (Q6). The `/shared-content` redirect goes when this spec lands. It may split into 032a (shell, H2, H3, H5, H9, H10) and 032b (H4, H6, H7, H13, H14).

*Split on 2026-12-11 (founder's answer to question 1 of the spec): 032a builds the final host menu, H2 Inicio, H3 Propiedades, H5 a house's tabs (with its own extras contact in «Ajustes», question 6), H9 Preguntas and H10 Extras, and removes `/requests` (redirected to Extras) and the analytics list of unanswered questions (Analítica links to Preguntas). 032b keeps H4, H6, H7, H13 and H14. H3 shows the workspace plan and the month's replies until 034 brings per-property plans (question 2).*

*032b as built (2026-12-13): H4 adds a house by hand or with the CSV template (now with the Wi-Fi network, its password and the house rules); H6 is the two-pane builder with per-block sharing, «Ayuda con IA» (interview, «Leer el anuncio», draft, «Leer un manual») and «Más»; H7 shows the three guest views and the test chat (30 a day per account). The uploads page, the add-from-listing page and the `/shared-content` redirect are gone; old uploads and listing addresses redirect to the builder and the hub. H13 and H14 move to a 032c (the spec's proposed answer to question 1, waiting for the founder).*

### 033 Admin, the rest (n5b)

- **A1 resumen.**
- **A4 audit:**
  - warnings for heavy code use (more than 5 purchases a day, more than 15 in a validity, or 2 at the same business within 10 minutes), closed with «Marcar revisado» and a note;
  - invoice review against the photo, amount and location, with «Pedir aclaración»;
  - the «Llegó tarde» flag for queued purchases;
  - missing-purchase reports;
  - confirmed bookings without a purchase.
- **Split (2026-12-15):**
  - **033a** ([specs/033-admin-rest](../../specs/033-admin-rest/spec.md)): A1 «Resumen»; A4 «Compras y auditoría» with «Avisos», «Facturas por revisar», «¿Falta una compra?» and «Todas las compras»; «Levantar pausa» for a business paused by unknown codes, replacing the SQL in [the provider panel runbook](../operations/provider-panel.md); seven admin destinations, three in the phone bar and four under «Más».
  - **033b** ([specs/033b-staff-corrections](../../specs/033b-staff-corrections/spec.md)), built 2026-12-15: staff corrections and cancellations of a purchase after the business's 30-minute window, and staff reversals of a redemption, each with a passkey confirmation, a reason, an admin log entry, an email to the business's owners and the matching statement adjustments («Corrección» lines; «Canje revertido por Guidesk» lines with no amount).
  - The founder confirmed on 2026-12-15 the five recommendations 033a was built on: every purchase starts «por revisar», flagged ones first; «En el comercio» is within 150 m after the phone's accuracy; «Pedir aclaración» writes to the business's active owners; «Comercios que no registran» is 3 or more validations without a purchase in 24 hours, or a finished booking without one, in the month; and the 033a/033b split. G6 «Mis puntos» gets no «Enviado»/«Revisado» list of reports for now (revisited only if guests ask).

### 034 Plans and billing (n8)

- **Plans per property:** Free (USD 0, up to 2 properties), Pro (USD 5) and Business (USD 10).
- **Reply caps:** Free 50 a month per workspace; Pro 100 and Business 200 per property. Top-ups are granted in A7.
- **Card billing:** monthly, through the payments adapter, with Tilopay as the gateway (founder, 2026-12-15). It stays simulated until OQ-01 and the founder's Tilopay account and sandbox exist. A7 sets volume pricing.
- **Split (2026-12-15):**
  - **034a** ([specs/034-plans-billing](../../specs/034-plans-billing/spec.md)), built 2026-12-15: a plan on each house (`property.plan`), at most 2 active Free houses per account enforced in the database, the houses past them on the account's extra-house plan (none by default, set by staff); the reply cap from the mix (50 with a Free house or none, plus 100 per Pro and 200 per Business) unless staff set one; volume prices per account; seat limits removed; H3, H14, A7 and the public plans grid with the prices. No card and no charge yet.
  - **034b** ([specs/034b-card-billing](../../specs/034b-card-billing/spec.md)), built 2026-12-15: the owner's card, saved on the gateway's page; the owner picks each house's plan; one charge a month for the days of each plan, with a receipt; a declined month tried again after 3 and 7 days, then 50 replies until it is paid or waived; the card, the charges, «Reintentar» and «Condonar» in A7, and the first month to charge in A5. Nothing is charged until staff set that month. It runs on the simulated gateway (refused in production, SEC-21). The Tilopay adapter follows its public documentation and is unconfirmed: it waits on OQ-01, the founder's Tilopay account and the [checklist](../../specs/034b-card-billing/tilopay-checklist.md). Top-up prices wait on OQ-12.

### V1 Visual review

The founder added it on 2026-12-10. Each spec checks its own pages; this pass checks all of them together, once they all exist.

- **When:** after D1 and the media CSP fix (#110) merge and deploy, before 033 (the founder's order of 2026-12-14; it was after 033 before). 033's pages (A1, A4), and P2's and P3's if they have not merged by then, get the same check when they merge. The Phase 5 audit closes after 033.
- **First step, palette check** (founder, 2026-12-14: «Si es necesario evaluemos la paleta de colores»), done before the screenshot set:
  - the AA contrast of every token pair in use;
  - the accent and the status tones (UI plan §5.3) against the 023 Apple/iOS baseline;
  - how the palette reads on the demo pages at phone and desktop widths;
  - output: the current palette and one or two alternatives on a private page, each with a recommendation.

  The founder decides before any V1 fix starts, because a token change touches every page. The palette stays light only (no dark mode, spec 024) and keeps brand direction A «Bienvenida», unless the founder chooses otherwise.

  **Founder decision, 2026-12-14: palette D «Selva»** («un cambio desicidimos que sea selva»). The same day it superseded B «Grafito» (near-black buttons), which had superseded option 3, the iOS neutrals with terracota buttons, after the founder reopened the palette («no siento que se vea como una aplicacion moderna estilo apple»); option 2 had been chosen and replaced before option 3.
  - The iOS grouped gray page (`#F2F2F7`) with white cards and near-black text (`#1C1C1E`).
  - Selva green (`#0B7A62`, white on it 5.28:1) for the filled button (one per screen), the selected chip and segment, the active tab and the guide's code card; `#095F4C` pressed.
  - The darker green `#0B6E58` for links, offers and tinted text, and the soft green `#E3F3EE` for icon tiles and selected entries; terracota stays only in the logo and the illustrations.
  - The status pills become one set in the tones of UI plan §5.3, and every family that is off today is fixed.
  - Light only; every text pair keeps AA (design system §2.1, `docs/brand/build/tokens.py`).

  It ships as two V1 pull requests, the status pills and then the tokens, each with before and after screenshots at 390 and 1280 px. The check, the options and the findings are in `docs/audit/visual-review.md`.
- **What:** every page of the live pages doc, with the demo workspace (taken locally from the same seed, since staging would need signing in to real accounts), at phone (390 px) and desktop (1280 px) widths, as each role: guest, host, business (Dueño and Caja) and staff. States that matter are included: empty, loading, error and the offline queue.
- **Compared against:**
  - the approved mockup, for structure: sections, order, navigation and actions (UI plan §3);
  - the design baseline: the 023 tokens and components, the 017 desktop layer (UI plan §1) and the 25 treatments decided in UI plan §7.1;
  - the other pages: the same component looks the same everywhere, status pills use the tones of UI plan §5.3, one filled primary pill per screen, consistent headers, spacing and empty states;
  - visible accessibility: contrast, the focus ring, and text at 200 % zoom;
  - the order and display of information (added by the founder on 2026-12-14): whether what shows without scrolling, at 390 and at 1280 px, lets the user understand what the page is for and how to use it, with the main task or information above the fold and explanations not pushing the actions down. Each page gets a short note and, where it helps, an «Orden propuesto». A proposal that departs from the approved mockup is a *founder decision*, not a *fix*. G4 Benefits gets a proposal first, by the founder's direction: the code, then the filters (distance and category), then the businesses, with «Cómo funciona» and «Tus puntos» compact or below the list. The current V1 changes (#113, the pills, the tokens) finish first; the founder then reviews every page with the screenshot set and these notes, and structural changes are built only after that review.
- **Output:**
  - a screenshot set, phone and desktop side by side, as a private page for the founder and the partners;
  - `docs/audit/visual-review.md`, with each finding classed as *fix* (the build differs from the mockup or the style), *founder decision* (a new conflict between them) or *accepted*.
- **Fixes:** small pull requests under the normal merge rule. Anything that changes a page's structure goes to the founder first.
- **Done when:** the founder has reviewed the screenshot set, and every finding is fixed, decided or accepted.
- **Cost:** no paid model calls; the screenshots come from Playwright against a local build with the demo seed.

### V2 UX

The founder approved it on 2026-12-15, after a UX/UI review of staging on desktop (1440 and 1280
px) and phone (390 and 320 px) found 71 issues (desktop D-01…D-22, phone M-01…M-22, guide and
public G-01…G-19 and P-01…P-08). Most come from ten shared causes, each fixed once in a component
or the shared styles.

- **V2a** (specs/035-ux-v2a): 1 button hierarchy; 2 filters, selects and segmented controls, with
  one «Incluir demo» rule; 3 page header and navigation; 4 stat tiles, one money format, earnings
  progress, the analytics chart; 5 dense lists and tables, grouped questions, list-detail panes.
  Also the reply month in Costa Rica time and a 390-px pass over the admin pages.
- **V2b**: 6 calendar; 7 long forms, the settings index and the guide editor; 8 the guide's own
  desktop layout; 9 copy and no-stay cases («Beneficios», «correo»); 10 public pages and
  accessibility details; the distance slider.
- **Out of V2:** G-18 (the Wi-Fi password on the property link is the host's setting) and P-04
  (legal pages, for the lawyer under OQ-35).
- **Checks:** the coordinator checks staging at 390 and 1440 px against the findings after each
  merge.

### Parallel track

- **iCal export:** a per-workspace export feed of stays created in Guidesk, behind an unguessable token.
- **Printed material:** the table tent with the QR, the TV image and the loose QR as a PDF, rendered by the server without third-party fonts.
- **Public pages:**
  - W1, with «Ver una guía de ejemplo» on the demo account;
  - W2, with the «Quiero sumarme» form, rate-limited and reaching the Guidesk team;
  - W3, privacy and terms updated for the network (Q17) and still drafts for the lawyer.

### 5.1 What the removals touch

Inventory taken on 2026-12-08 from `main` (all paths from the repo root). 025's `plan.md` confirms it and adds whatever it finds.

| Feature | API | DB | Portal and guide | Worker and packages | Tests, env, infra, budgets |
|---|---|---|---|---|---|
| Copilot | `apps/api/src/inbox/inbox.controller.ts` (copilot routes), `inbox.service.ts` | `copilot_run`; `agent_trace.copilot_run_id` and its check (migrations 0028–0029); the retention cleanup in `apps/worker/src/jobs/retention.ts` | `(app)/inbox/copilot`, `components/inbox/copilot-view.tsx`; the mention in `components/public/home-sections.tsx` | `jobs/copilot-draft.ts`; `packages/domain/src/agent/copilot.ts`; the copilot parts of `packages/contracts/src/inbox.ts` and `packages/integrations/src/llm/agent/schemas.ts` | API, worker, DB, contract and e2e tests (`inbox-us3`); `evals/agent/cases/copilot.json`; i18n `copilot`; budget `/es/inbox/copilot` |
| Explore | `apps/api/src/explore/*`, `guest/explore.service.ts`, the explore routes in `guest.controller.ts`; references in guest-guide, opens, analytics and demo | Seven tables in `schema/explore.ts` (migrations 0030–0031) | `properties/[id]/explore`, `settings/explore`, `components/explore/*`; guide `/explore` routes, `pages/explore-pages.tsx`, the «Cerca» tab, the image origins in the guide CSP | `explore-refresh.ts` (cron), `explore-pointer.ts`, the chat pointer in `assistant-pipeline.ts`; `packages/integrations/src/experiences/*` and `catalog/experiences.json`; `packages/contracts/src/explore.ts`; `packages/domain/src/explore/` | Tests in every layer (`explore-us1..3`), `apps/api/test/fixtures/explore-catalog.json`; env `EXPERIENCES_MODE`, `CIVITATIS_AFFILIATE_ID`, `VIATOR_API_*`, `EXPLORE_CATALOG_FILE`, `EXPERIENCE_IMAGE_ORIGINS` and their `infra/config.ts` copies; SST secret `ViatorApiKey` (`infra/secrets.ts`, `infra/runtime-secrets.ts`, `infra/services.ts`, `infra/guide.ts`); i18n `explore` (portal and guest); two portal budget routes and `/es/explore` in `lighthouserc.guide.json` |
| Conversation inbox | `apps/api/src/inbox/*`, `apps/api/src/conversations/*` | `conversation_presence`, `assistant_suggestion_dismissal`, `conversation.done_*` and `taken_over_*` (0028–0029), `agent_draft` (0023) | `/inbox`, `/properties/[id]/conversations[/…]`, `components/inbox/*`, `components/conversations/*` | `quiet-digest.ts` | API, worker, DB and e2e tests (`inbox-us1,2,4,5,6`); `evals/agent/cases/conversations.json`; i18n `inbox`, `conversations`, `conversationGuest`; three budget routes |
| Extras payments and fees | `apps/api/src/payments/*` (payouts, onboarding, refunds, webhook, simulated provider), the checkout route in `guest.controller.ts`, the payment parts of `guest/extras.service.ts`, `extras/service-requests.service.ts` and `calendar.service.ts` | `payout_account`, `payment_order`, `payment_refund`, `payment_event` (0036); `workspace.platform_fee_bps` | `settings/payouts`, `components/payments/*` (used by `requests-screen.tsx` and `stay-view.tsx`); the payment parts of the guide's `pages/extras-pages.tsx` and `client/guide.ts` | `payment-notify.ts`; the fee values in `packages/domain/src/payments/index.ts`; `--fee-percent` in `packages/db/src/plans/admin.ts` and `cli/plan.ts`; `apps/portal/lib/public/plans.ts`; `packages/emails/src/payments/` | Tests in every layer (`payments-us1`, `us3`); i18n `payments`, `requests.payment`, guest `extras.payment`; budget `/es/settings/payouts`. **Kept for 034:** `packages/integrations/src/payments/{port,factory,simulated.adapter}.ts`, reshaped there for plan billing. Until then, anything the remaining code does not use goes, per §2.2 |
| PMS | `apps/api/src/pms/*`; the PMS parts of `imports`, `integrations.module.ts`, `listing-content`, `properties.service.ts`, `stays.service.ts` | `pms_connection` (0016–0017); the `pms` values of `import_run.kind`, `stay.source`, `guest_details_source` and the property source | `properties/new/pms`, `settings/integrations`, `components/properties/pms-*`, `components/integrations-settings.tsx` | `pms-import`, `pms-refresh`, `pms-calls`, `pms-common` and the PMS cron; `packages/integrations/src/pms/**` and its fixtures; `packages/contracts/src/pms.ts` | Tests (`properties-us4-pms` and others); env `PMS_MODE`, `PMS_BEDS24`, `PMS_HOSTEX`, `GUIDESK_PMS_*`; i18n `properties.pms`, `properties.providers`, `settings.integrations`; two budget routes |
| Duplicate property | `duplicate-draft` in `properties.controller.ts`, the duplicate parts of `properties.service.ts` | `property.duplicated_from_id`, the property source `duplicate` (not `stay.duplicate_of_id`, which marks duplicate calendar stays and stays) | `properties/new/duplicate`, `components/properties/duplicate-property.tsx` | `media-copy.ts` (only duplicates use it) | Tests (`properties-us6-lifecycle` parts); i18n `properties.duplicate`; one budget route |
| Shared-content page | The `/shared-content` UI only. `apps/api/src/shared-blocks/*`, `shared_block`, `guide_shared_link` and `shared-block-publish.ts` stay: 032 maps them onto the per-block choice (Q3) | — | The two `shared-content` routes, `components/shared-content/*`, the menu entries in `components/shell/destinations.ts`, `/es/shared-content` in `lighthouserc.json` | — | The page's tests and e2e (`guide-us7-shared` parts); i18n `sharedContent` once 032 replaces it |

**What 025 keeps and re-points:**
- **Web push stays.** `apps/api/src/push/*`, `push_subscription`, the VAPID secrets, `notification-push.ts` and `notify.ts` carry the H9 alerts for new unanswered questions.
- **Unanswered questions stay.** `AnalyticsService.unanswered` reads `agent_trace` with reason `not_confident`. The portal list (`components/analytics/unanswered-list.tsx`) links to the conversation routes being removed, so 025 points it at an interim detail view, which H9 (032) replaces.
- **The n1 items in the presentation** are also in 025:
  - remove «Respondo yo» and per-topic autonomy;
  - rename the `agent` role's label to «Invitado» (the role value can stay);
  - drop explore, payments and the shared-content page from the demo seed (`apps/api/src/demo/*`).
- **The SST secret `ViatorApiKey`** is removed from staging with `sst secret remove`, which prints nothing.

## 6. Data model

Entities the specs add, with the rules that matter. Each spec's `data-model.md` holds the columns, constraints, indexes and RLS policies.

| Entity | Key rules |
|---|---|
| `zone` | Name and slug. A property and a business each belong to one zone |
| `business` | Category, zone, written address (provincia, cantón, distrito, otras señas, postal code), latitude and longitude, hours, photos, social links, status (`active`, `warned`, `out`), booking settings (enabled, WhatsApp number, fields asked) |
| `business_offer` | Guest discount, Guidesk commission and host commission in basis points, conditions, `valid_from` and `valid_to`. Never edited in place once used: a change creates a new version |
| `business_access` | Email, role (`owner`, `cashier`), status. Created by staff only |
| `benefit_code` | One per stay (unique `stay_id`), code (unique), `valid_from`, `valid_until` (extensions up to 30 days after the stay), status |
| `code_validation` | Code, business, access, time, result (`valid`, `expired`, `unknown`). It feeds «validados sin registrar», the rate limits and the audit |
| `purchase` | One per validation (unique), offer snapshot, total in colones, invoice photo key, latitude, longitude and accuracy, `device_time`, `received_at`, registered by, `corrected_at` (30-minute window), status |
| `points_entry` | Ledger per code: plus from a purchase, minus from a redemption. The balance is the sum, and it never goes below zero |
| `souvenir` | Shop, name, photo, price in points, cost to Guidesk in colones, active |
| `redemption` | Code, shop, items, points, cost. It credits the shop's statement |
| `booking` | Code, business, date, time, people, note, token, status (`pending`, `confirmed`, `proposed`, `declined`, `unconfirmed`, `came`, `no_show`), proposed time |
| `missing_purchase_report` | Code, business, date, approximate amount, note, status |
| `business_statement` | Business, month, commission, redemptions, total, invoice reference, status (`open`, `sent`, `paid`, `overdue`), paid at. Unique per business and month |
| `host_earning` | Purchase, host workspace, property, share in colones, `payable_after` (45 business days), statement, payout |
| `payout` | Batch, host workspace, amount, status, paid at |
| `payout_details` | IBAN or SINPE Móvil number, field-encrypted, last change |
| `audit_warning` | Rule, code, business, status, reviewer, note |
| `admin_action` | Staff member, action, target, before and after, time |
| House data | Access method and codes (encrypted), check-in note, written address, latitude and longitude |
| Shared block | The per-block «Compartir con otras propiedades» flag (Q3), mapped from today's shared content |

**Money rules:**
- **Commission math:** commissions are computed per purchase from the snapshot and rounded half up to the colón. Statements add the rounded lines, so totals always match the lines.
- **Points:** `floor(total / 1000)`.

## 7. Security model

### 7.1 Who can do what

| Role | Reads | Writes |
|---|---|---|
| Guest with the stay link | Their stay's guide, access codes, Benefits code, points, requests and bookings | Extras requests, bookings, missing-purchase reports |
| Guest with the property link | The guide without access codes. The Benefits code only during an active stay | Nothing that needs a stay |
| Host admin | Their workspace: properties, stays, guide, questions, extras, analytics, earnings, payout details, plans | All of the above |
| Host invitado | The workspace without earnings, payout details or access codes | Guides, stays, extras approvals |
| Provider owner | Their business: validations, purchases, bookings, statements (every month) | Validate, register, correct within 30 minutes, redeem, answer bookings |
| Provider cashier | The same, with the current month's statement only (Q7) | The same |
| Guidesk staff | Everything needed to run the network | Businesses, offers, accesses, souvenirs, statements, payouts, top-ups, audits. Every write is logged |

A business never sees the guest's name or the guide link. It sees the guest's WhatsApp number only when the guest writes to it.

### 7.2 Threats and controls

| Threat | Control |
|---|---|
| Guessing benefit codes | Enough entropy (ADR-0014); validation only for signed-in accesses; rate limits per access and per business; a lockout and an audit warning after repeated unknown codes |
| Fabricated purchases | Invoice photo and required location on each one; the A4 heavy-use rules; invoice review. A business that fakes purchases pays commission on them, so the incentive is low; the audit covers collusion |
| Replayed offline purchases | One purchase per validation (unique key); the queue sends the validation id; a repeat returns the stored purchase |
| Upload abuse | Presigned URLs with a type and size limit; magic-byte check; private bucket; EXIF stripped; signed reads for staff only |
| Payout detail theft or change | Field encryption; masked display; recent sign-in required to change them; an email to the owner on every change; staff cannot read the full value, except at export, which is logged |
| Account takeover of staff | Passkeys; short sessions; admin audit log |
| Cross-tenant access (IDOR) | RLS on every table plus API checks; tests for each role and tenant |
| The map exception widening the CSP | Per-route policy only; `'unsafe-eval'` only if proven needed; hosts narrowed from staging reports; CSP reports watched |
| Booking link misuse | Unguessable token; acting needs the business's access |
| Location spoofing | Accepted as a risk; the audit compares the purchase location with the business pin |

### 7.3 New data classes

These go into `docs/architecture/security.md` with their retention:
- invoice photos;
- purchase locations;
- payout details (restricted);
- the guest's WhatsApp number as seen by a business (not stored by Guidesk);
- points history.

## 8. Testing and the audit

- **Tests come before code** (constitution V):
  - unit tests for the domain math (commissions, points, business days, rounding);
  - integration tests for every endpoint with RLS on, every role and the N+1 checks;
  - Playwright e2e for every page, with axe;
  - the offline queue scenarios of UI plan §8.2;
  - contract tests for adapters.
- **Evals:** they run when a spec changes prompts or agent settings, with recorded fixtures by default. Runs that call a paid model share a budget of USD 20 for the whole integration (the founder, 2026-12-08). The implementer logs each run's cost in the spec and notifies the founder before the total passes USD 15.
- **The auditor:**
  - reviews every pull request against `docs/audit/standards.md`, the spec and the constitution, and runs the gates on the branch;
  - marks findings BLOCKING, SHOULD or NIT. BLOCKING findings are fixed before merge, and SHOULD findings are fixed in the same spec or turned into tasks;
  - writes `docs/audit/phase-N.md` at the end of each phase.
- **CI on every pull request:** lint, typecheck, unit and integration tests, the budgets, Lighthouse, CodeQL, knip and the dependency audit.
  - Today no workflow runs the 59 Playwright e2e specs. Phase 0.6 adds an e2e job that runs on every pull request, with Postgres, Mailpit and the built apps.
  - The three eval jobs call the paid Claude API on every pull request whenever `ANTHROPIC_API_KEY` is set. Phase 0.6 limits them to pull requests that change prompts, agent code or eval cases, using path filters, and makes `EVAL_LLM=fake` the default elsewhere. That keeps the USD 20 budget for real changes.

## 9. Environments and release

- **Local:** docker-compose, and never the founder's Postgres on port 5432.
- **Staging:** deploys automatically from `main`. After each merge the implementer runs a staging smoke test with synthetic data.
- **Migrations:** forward-only. The founder allowed destructive ones in staging for removed features; anything else that drops data still asks first.
- **Demo workspace:** the command from spec 014 grows with each phase (businesses, offers, codes, purchases, points, bookings and statements), so the product can be demoed end to end. Since spec 039 it is the seed command, with no demo mark.
  - **Follow-up (found in the 026 staging check, 2026-12-09):** the seed stores each demo guide as 100 % complete (`completeness: 100` in `apps/api/src/demo/seed.ts`, since spec 014), but the score computed from the seeded content is lower: the Casa Brisa editor shows 64 %. The property list shows the stored value until the next draft change recomputes it. 026 did not cause it: the score (`packages/domain/src/guides/completeness.ts`) has not changed since spec 003, it does not read the access method, and its one house-data input, whether the property has an address, is set for Casa Brisa. The seed should store the computed score, and seed enough content to reach a realistic one; 032 may also want the seed to fill the new house fields. *Done in spec 039: the seed stores the score the guide screen computes (Casa Brisa 66, Loft Escazú 49, Casa Prueba Completa 100).*
- **Production:** stays off until the founder says so. These block its launch:
  - **The portal's own reads of the API and the WAF (spec 042, from the auditor's review).** The
    portal's function reads the API through `PORTAL_URL` on every visit to Inicio, Propiedades,
    «Agregar propiedad» and the guide editor: two calls each, on in-app navigations too. The host
    layout also reads `/me` on the first load of every other host page, one call each.
    `lib/admin-door.ts` already does the same on the admin pages. Production's CloudFront WAF would
    count all of them under the function's few addresses, so a busy hour could block every host at
    once. Before launch: an exception in the WAF for those reads, or another path to the API,
    checked on a production-like stack. Staging has no WAF, so staging cannot show it.
- **The presentation:** gets a new version at the end of each phase.

## 10. Autonomy protocol

**Sessions:**
- the **coordinator** talks to the founder, merges and keeps this plan and the presentation current;
- the **implementer** builds the specs in §4 order;
- the **auditor** reviews.

**The loop for each spec:**
1. Run the Spec Kit phases on branch `NNN-name`, committing after each phase and each user story. Locally, run only the fast gates and the specs for the areas changed (§2.8).
2. Tick the tasks and log the docs, then push and open the pull request.
3. Wait for CI to go green, then send the branch to the auditor.
4. The auditor sends all findings in one pass. Fix BLOCKING findings until the auditor replies `APPROVED <sha>`; NITs go to the follow-up list in `tasks.md`.
5. Merge (after an approval, docs-only commits need no new one; §2.8), and wait for the staging deploy to go green.
6. Run the staging smoke test.
7. Send a push notification («Spec 0NN fusionada; sigue 0MM»).
8. Start the next spec in §4.

**Stop and ask the founder only for:**
- a product choice with no reasonable default;
- credentials or secrets;
- a paid API call outside the agreed budget (USD 20 for evals);
- dismissing a security finding;
- anything destructive outside the repo, or in production;
- a CI failure that cannot be fixed.
While one spec waits, work continues on any spec whose dependencies are met.

**Parallel work:**
- At most two writers at once, each in its own worktree, with no overlapping files.
- `pnpm-lock.yaml` changes go one pull request at a time.

**Notifications:**
- when a phase is done, a spec merges, or something blocks;
- never for routine progress.
- The coordinator writes to the founder only at milestones: a pull request opened or merged, a staging result, or a decision (2026-12-14).

## 11. Founder gates

| Gate | Needed by | Status |
|---|---|---|
| `gh` signed in on the Mac (`gh auth login`), so sessions can open and merge pull requests and read CI | The whole loop | Pending |
| Start now or after the partners' review | 0.1 | Decided 2026-12-08: start now |
| Merge autonomy: merge each approved pull request to `main` (which deploys staging), including migrations that drop removed features' data in staging | 0.1, 025 | Decided 2026-12-08: yes |
| Disclosure line in Benefits | 0.2 | Decided 2026-12-08: the rule is removed |
| Budget for paid eval runs | Specs that change prompts | Decided 2026-12-08: USD 20 in total |
| Google Cloud project with billing and a budget alert, the Maps Embed and Maps JavaScript APIs, and two restricted keys stored as SST secrets for staging | 026 | Staging done 2026-12-14: one key restricted to the staging portal and guide hosts and to the Embed and JavaScript APIs, with a daily quota and a budget alert; the H5 picker and G1 «Cómo llegar» map passed on staging. Production waits for a second key |
| The accounting advisor's review of statements, collections and payouts | 031 | Pending |
| OQ-01 legal entity and an electronic-invoicing provider | Real invoices in 031; 034 | Open |
| Gateway account (OQ-13, OQ-37) | 034 | Open |
| Lawyer's review of W3 (OQ-35) | Launch, not merge | Open |
| The Mac stays on, plugged in, with the Claude app open and Remote Control on | The whole loop | — |

## 12. Risks

| Risk | Mitigation |
|---|---|
| The scope is large for one implementer | Strict order; parallel track while gates wait; specs split when a plan gets too big |
| Electronic invoicing in Costa Rica needs the legal entity and a provider | Statements ship with a simulated reference; the adapter is the only change later |
| Google Maps cost grows | Embed has no listed charge; the pickers load only when opened (10,000 free loads a month); a budget alert in Google Cloud |
| iOS sends queued purchases only with the panel open | P3 says so on screen; A4 flags late arrivals |
| Purchase fraud or collusion | §7.2 controls and the A4 audit |
| Dropping data in staging | Synthetic data only; the founder allowed it for removed features |
| No commission disclosure to guests | The founder's decision; the lawyer's review (OQ-35) is where a legal requirement would show up |
| Long autonomous runs stall | Push notifications on blockers; the parallel track keeps work moving |

## 13. Definition of done

- All 39 pages are built as the pages doc and the UI plan describe, in Spanish and English.
- Every removed feature is gone, with nothing left behind, and knip is clean.
- Every budget and Lighthouse threshold passes, and axe reports no violations.
- The auditor's phase reports are merged with no open BLOCKING findings.
- The demo workspace shows the whole network end to end in staging.
- The product docs, the architecture docs, the ADRs and the presentation match what was built.

---

*Change log:*
- 2026-12-08: first version, written once every C and Q question was decided.
- 2026-12-08, later: §5.1 filled from an inventory of `main`; §8 notes that CI runs no e2e today and that the eval jobs call the paid API on every pull request.
- 2026-12-08, later: the founder said to start now, allowed merges to `main` (staging) including the drops of removed features' data, removed the commission disclosure rule, and set a USD 20 budget for paid eval runs.
- 2026-12-09: §9 notes a demo seed follow-up: the stored guide completeness does not match the computed one.
- 2026-12-22: §2.5 adds the follow-up for the LCP of the signed-in portal pages (spec 041).
- 2026-12-22, later: §2.5 records spec 042's signed-in check; §9 adds the portal's API reads and
  the WAF as an item that blocks the production launch.
