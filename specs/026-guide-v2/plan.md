# Implementation Plan: Guide v2 (check-in card, house data, map, requests by WhatsApp)

**Branch**: `026-guide-v2` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/026-guide-v2/spec.md`

## Summary

The guest guide's home becomes the arrival screen:
- the check-in card (times, access method rows, the host's note);
- Wi-Fi;
- «Cómo llegar»: the Costa Rica address with Copiar, a lazy Google Maps Embed frame at the pin,
  and Google Maps, Waze and «Pedir Uber» links built on the server;
- block tiles and an install card;
- a tab bar of Inicio, Extras and Chat.

Access codes are revealed only on the stay link, through today's reveal flow (session, window,
verification, rate limit, log), which now also accepts the codes the house data designates.

**Host side:**
- A new «Editar datos de la casa» page (`/properties/{id}/details`) edits:
  - times and Wi-Fi;
  - the access method with its codes (locked values);
  - a check-in note of up to 200 characters that warns on a saved code;
  - the address: provincia, cantón and distrito from a static official list, otras señas and the
    postal code;
  - the pin, with a Maps JavaScript picker that has «Pegar enlace» and «Usar mi ubicación»
    shortcuts and works without a key;
  - an optional nearest health center.
- «Empezar desde cero» gets the same address fields and picker.
- The CSV template gains the access and address columns, with codes encrypted in import rows.

**Other parts:**
- **Extras requests** keep their stored statuses but read as Pendiente, Aprobado and Rechazado
  (with reason). They:
  - record the channel used (WhatsApp or email);
  - are saved before the server-built `wa.me` or `mailto:` link opens;
  - use workspace request channels set on a «Cómo te llegan los pedidos» card.
- **Block pages** gain steps, documents, a video caption and poster, and a link to the chat.
- **The chat hand-off** names the stay's booking channel (from its calendar feed) with an «Abrir
  Airbnb/Booking.com/Vrbo» button, or the host's contact for direct stays.
- **The emergency page** adds the address, the health center (with a distance labeled as straight
  line) and the host's urgent contact.
- **Google Maps** is the recorded exception of ADR-0011:
  - one key per stage, passed as plain env to the guide and the portal;
  - `frame-src https://www.google.com` only on the guide home when it draws the map;
  - a CSP variant and `geolocation=(self)` only on the two picker routes;
  - a no-key path everywhere.
- **Also folded in** (auditor condition): 'pms' leaves the domain's `GUIDE_ITEM_SOURCES`, PMS
  sentences leave `restricted-values.ts`, and the evals/guide knip ignore entry is removed.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (monorepo: pnpm 12 + Turborepo)

**Primary Dependencies**:
- NestJS 12 (API);
- Next.js 16 + next-intl (portal);
- the guide's server renderer (React server rendering with plain browser scripts, ADR-0010);
- pg-boss 12 (worker);
- Drizzle ORM and drizzle-kit;
- Vitest and Playwright;
- Google Maps Embed API (iframe) and Maps JavaScript API (script loaded on demand), ADR-0011.

**Storage**: PostgreSQL 16 with forced row-level security (one new tenant table); S3 for media
(adds PDF documents)

**Testing**: Vitest unit and integration tests (Testcontainers PostgreSQL), Playwright e2e with
axe, the guide and agent eval suites (paid, once in CI, research R15), the RLS lint, knip, the
guide size check, the portal bundle check, Lighthouse CI

**Target Platform**: AWS (SST), staging only. The Maps key is set by the founder (no-key path
until then).

**Project Type**: Web application monorepo (apps `api`, `guide`, `portal`, `worker`, `sandbox`;
packages)

**Performance Goals**:
- The guide keeps guide.js ≤ 15 KB, the page ≤ 150 KB and chat ≤ 30 KB. The map is a lazy iframe
  with no script and is never the LCP element.
- Portal routes stay ≤ 175 KB first-load JS: the picker script and the address list load on
  demand, outside the first load.

**Constraints**:
- No new npm dependency: plus-code encoding and link parsing are written in-house.
- Applied migrations are never edited.
- Codes never reach the property link, prompts, logs, prefilled messages or import rows in plain
  text.
- The Maps key is public by design, protected by referrer and API restrictions.

**Scale/Scope**:
- 7 user stories;
- 2 migrations (0043 generated, 0044 RLS and trigger; 0042 is the SCL-B-20 fix);
- 1 new table (`workspace_contact`);
- 2 new item kinds (`step`, `document`);
- 1 static data file (494 distritos);
- about 150 files touched.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications (session 2026-12-08); no open `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | Calendars stay iCal. The booking channel is read from the stay's feed, not from the platforms. Guest links to Airbnb, Booking.com and Vrbo are plain links to their own sites. Codes still reach guests through the host's usual messages, so access never depends on the guide | [x] |
| III. Guest Trust and Human-in-the-Loop | Chat answers only from the guide; the hand-off names the channel and the question still reaches the host's unanswered view; emergency card first; reply logging unchanged | [x] |
| IV. Channel-Agnostic Core | Maps, Uber, WhatsApp and the platforms are links built by pure functions in `packages/domain`. The picker's map is the one portal component that talks to Google, behind a loader that degrades to the no-key path | [x] |
| V. Test-First and Eval-Driven | Tests listed before each story's code; the agent and guide eval suites run on the real model once in CI (research R15) | [x] |
| VI. Security and Privacy | SEC-06 locked values for codes (step-up, «Invitado» covered, reveal gate widened only to the designated codes); SEC-11 per-route CSP and Permissions-Policy; RLS on `workspace_contact`; codes encrypted in import rows and blank in error files; link reading safe from server-side request forgery; no new money flow | [x] |
| VII. Simplicity | Google Maps is covered by ADR-0011 (accepted); no new dependency; the replaced query-only map links and the Apple Maps link are deleted; knip green with the evals/guide ignore removed | [x] |
| VIII. Observability | New endpoints traced like their neighbors; reveals of card codes logged as `restricted_value.guest_revealed`; link-reading outcomes counted without the URL; the request's channel stored on the request | [x] |
| IX. International | Every new text in Spanish (casual and formal where the guide has both) and English; distances in km with the locale's decimal mark; times in the property's zone | [x] |
| Performance | Budget below; the guide map is a lazy iframe; the picker loads on demand | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Guest guide home (with map placeholder) | guide.js / page weight / chat | ≤ 15 KB / ≤ 150 KB / ≤ 30 KB gzip | `apps/guide/scripts/check-size.ts` in CI |
| Guest guide home | LCP, CLS, TBT, a11y | ≤ 2.5 s, ≤ 0.1, ≤ 200 ms, ≥ 0.95 | Lighthouse CI (guide config) |
| Portal `/properties/[id]/details` and `/properties/new/blank` | First-load JS | ≤ 175 KB (picker and address list outside the first load) | `bundle-budget.json` check |
| Every other portal route | First-load JS | ≤ 175 KB and not more than 2 KB above `main` | `bundle-budget.json` check |
| `POST /maps/link` («Pegar enlace») | p95 | ≤ 3.5 s (3 s timeout on the one allowed redirect) | Integration test with a fake resolver |

## Project Structure

### Documentation (this feature)

```text
specs/026-guide-v2/
├── spec.md
├── plan.md               # This file
├── research.md           # Decisions R1–R16
├── data-model.md         # Columns, table, item kinds, statuses, static list
├── contracts/
│   ├── api.md            # New and changed endpoints (portal and guest)
│   └── guide-surfaces.md # Guide pages, headers and link formats
├── quickstart.md         # Local and staging verification
├── checklists/requirements.md
└── tasks.md              # /speckit-tasks
```

### Source Code (repository root)

```text
apps/
├── api/src/
│   ├── properties/       # house data read/write, CR address, card code designation
│   ├── maps/             # POST /maps/link («Pegar enlace»), link reading with SSRF guard
│   ├── workspace-contact/ # GET/PUT /workspaces/:ws/contact (request channels, urgent phone)
│   ├── guest/            # GuestGuide v2 fields, session channel, reveal gate, request channel
│   ├── extras/           # approve/reject wording, reason required, channel in lists
│   ├── imports/          # CSV columns, encrypted codes, error file
│   └── guides/           # step and document items, publish snapshot
├── guide/src/
│   ├── pages/            # home v2, section v2, emergency v2, extras v2
│   ├── components/       # CheckInCard, AccessMethodRow, WifiCell, AddressCard, MapView,
│   │                     # MapPills, BlockTile, InstallCard, WhatsAppButton, HealthCenterCard
│   ├── client/           # copy, install, request sheet, hand-off card
│   └── headers.ts        # frame-src only on pages with a map
├── portal/
│   ├── app/[locale]/(app)/properties/[propertyId]/details/   # «Editar datos de la casa»
│   ├── components/properties/  # HouseDataForm, AccessMethodField, AddressFields, MapPicker
│   ├── components/requests/    # Aprobar / Rechazar, ChannelSettingsCard
│   ├── components/guide/       # step and document items in the block editor
│   ├── lib/csp.ts, proxy.ts    # picker CSP variant
│   └── next.config.ts          # geolocation=(self) on picker routes
├── sandbox/src/file-processor/ # PDF documents for guests (type and size check)
└── worker/src/jobs/            # csv import codes; service-request tick wording
packages/
├── contracts/   # guest.ts, properties.ts, extras.ts, workspaces.ts, maps.ts, guides.ts
├── db/          # schema + migrations 0043 and 0044
├── domain/      # properties/cr-divisions.ts (+ subpath export), properties/address.ts,
│                # maps/links.ts (Google, Waze, Uber, plus codes), maps/read-link.ts,
│                # extras/messages.ts, guides template kinds, agent/replies.ts channel hand-off
├── i18n/        # portal and guest catalogs (es, en)
└── ui/          # icons (lock, copy, pin, step, document)
infra/           # GoogleMapsApiKey secret → guide and portal env
evals/guide/     # unexport helpers, drop the knip ignore (auditor condition)
e2e/             # guide-v2, house-data, requests-whatsapp specs
docs/architecture/adr/0011-…  # record the 'unsafe-eval' outcome and the narrowed hosts
```

**Structure Decision**: The existing monorepo layout. New domain logic lives in `packages/domain`
(pure link builders, address printing, the static list), which the API and portal import. The
guide renderer keeps getting display-ready data from the API.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Third-party frame and script (Google Maps) | Founder decision C16/Q18: a drawn map | Recorded in ADR-0011; the no-key path is the fallback, not a substitute |
| Per-route CSP variant in the portal | The Maps JavaScript API needs Google hosts | A global widening would expose every route; the variant applies to two routes |
| Block PDFs keep their metadata (audit S7, F-01) | Stripping Info/XMP and the EXIF of embedded images means rewriting the PDF, which needs a PDF writer library this plan does not list | Active content is refused instead (scripts, launch actions, attached files); hosts upload house manuals they wrote, and only guests with the guide link can open them. Revisit if a PDF writer enters a later plan. The founder signed this exception in writing on 2026-12-09: «Aceptar la excepción (Recomendado)» |

## Security considerations

See the spec's Security Considerations. In the plan:
- **Reveal gate** (research R2): a field is revealable when the published snapshot references it,
  or when it is one of the property's designated card codes (`gate_code_field_id`,
  `lockbox_code_field_id`, `wifi_password_field_id`). The rest of the reveal flow is unchanged.
  Integration tests check that:
  - an undesignated, unreferenced field is still refused;
  - a designated field is refused outside the window and without a stay session.
- **Property-link sweep** (AC-SEC-001): an API integration test and an e2e test fetch, for a
  property with codes, the home, sections, emergency, extras, `GET guides/:publicId`, the session
  and the extras list, and assert that no code value appears.
- **Note and step warnings** (FR-019): the server compares the note and step text with the
  property's decrypted codes in memory and returns a warning flag, never the code. The portal
  shows the warning.
- **Link reading** (AC-SEC-002, research R9):
  - `https` URLs on an allow-list of hosts only;
  - one manual redirect, read from the `Location` header, for `maps.app.goo.gl` and
    `goo.gl/maps` only;
  - a 3-second timeout, no body read, no other host followed;
  - tests use a fake resolver and private-address URLs.
- **CSP** (AC-SEC-003, AC-SEC-004):
  - `apps/portal/test/csp.test.ts` asserts the variant only on the two picker routes;
  - a guide headers test asserts `frame-src` only on the home with a pin and a key, and the iframe's
    `referrerpolicy="strict-origin-when-cross-origin"` (research R6).
- **Import** (AC-SEC-005): codes are encrypted per row (as `calendar_url_ciphertext` is), blanked
  in `row_values`, and never in logs or the error file. A worker integration test reads the import
  rows and the error file.
- **Prefilled messages**: built on the server from the request's fields and the house name. No
  message contains the stay token, and tests assert it.
- **Block PDFs** (audit S7, 2026-12-09): the sandbox refuses a block PDF with document or page
  scripts, an action run on open (other than going to a page), attached files, rich media or form
  fields that run scripts, as `active_content`. pdfjs reads the parsed document, so escaped names
  and compressed objects count; a byte scan catches launch actions pdfjs only shows as links.
- **CSV codes** (audit S3, S4, 2026-12-09): codes are saved in their own transaction after the
  house commits; a failure leaves the house without them and marks the column `code_not_saved`.
  Retention marks a CSV run stuck in `running` for a day as failed, so its codes are cleared.
- **No note oracle** (audit B1, 2026-12-09): the guest gets the prefilled link back, so whether
  the note was replaced must not depend on a value the guest can't see. The note is compared only
  with the values that session may reveal right now: the designated card codes and the fields the
  published guide references, and only inside the stay window and after a required verification.
  Otherwise it goes as typed. Tests assert that:
  - inside the window, a note holding the lockbox code is replaced by «(nota con un código, no
    incluida)»;
  - a note holding the alarm code (never shown to a guest) stays as typed;
  - before the window, a note holding the lockbox code stays as typed.

## Follow-ups

- **Official WhatsApp glyph** (was T089; founder decision 2026-12-09, «Fusionar la 026 con solo texto (Recomendado)»):
  done on 2026-12-10, after the founder downloaded Meta's brand pack and accepted its terms
  themself («Lo descargo yo»).
  - `packages/ui` holds the white digital glyph unchanged (`assets/whatsapp/`) and draws it as
    `WhatsAppGlyph`, beside the label on every WhatsApp button: Extras, the emergency card and the
    chat's hand-off.
  - The two rules: the white variant is official and unchanged on our `#008069`, so no logo color
    changes; Meta's page does not address a glyph beside a call to action, so the glyph stays a
    separate element with clear space, never a merged mark, and that reading is recorded as a risk
    in ADR-0011.
  - The SVG holds only two paths and a fill (a test checks it and compares the drawn paths with
    the file); white on `#008069` is about 4.9:1, AA.
  - Publishing it in the public repository: the founder chose to keep the file unchanged
    («Dejar el archivo tal cual», 2026-12-10), after the auditor's licensing question on #91.
    ADR-0011 records it.
- **Checks with the staging Maps key** (from T093): when the founder sets the `GoogleMapsApiKey`
  secret on staging, redeploy and check the map frame on the guide home, whether the picker on
  «Editar datos de la casa» works without `'unsafe-eval'` (amend ADR-0011 if not), and run
  Lighthouse once on the staging home with the frame (LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms).
- **Auditor NITs from the review of 5d35510** (optional): close the 374–375 px gap between the
  tile media queries with range syntax, and update the brand-shell e2e test title, which still
  says "320 and 360 px".
