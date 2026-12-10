---

description: "Task list for spec 026 Guide v2"
---

# Tasks: Guide v2

**Input**: Design documents from `/specs/026-guide-v2/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/guide-surfaces.md](contracts/guide-surfaces.md), [quickstart.md](quickstart.md)

**Tests**: Constitution V and the plan ask for tests first. Each story lists its tests before its
code; they fail until the story's code lands. The guide and agent eval suites (and extraction,
through `restricted-values.ts`) run once on the real model in CI when the PR opens (research R15).

**Organization**: Tasks are grouped by user story. Phase 2 holds the schema, contracts, domain
helpers and infra that several stories share. Each story leaves `pnpm lint`, `pnpm typecheck` and
`pnpm test` green and is committed on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US7)
- Paths are from the repository root; `(app)` = `apps/portal/app/[locale]/(app)`; `i18n` =
  `packages/i18n/messages/{es,en}.json`; `guest-i18n` = `packages/i18n/messages/guest.{es,en}.json`

---

## Phase 1: Setup

**Purpose**: Start from main with the 025 closeout and the SCL-B-20 fix, and record baselines.

- [X] T001 Merge `origin/main` into the 026 branch once PR #69 (migration 0042) is merged, so the new migrations number from 0043; resolve conflicts in `packages/db/migrations/meta/_journal.json` if any
- [X] T002 Run the gates (`pnpm knip --treat-config-hints-as-errors`, lint, typecheck, `turbo run test --force`, `format:check`) on the merged branch and note the baseline in the PR description draft (scratchpad, not the repo)
- [X] T003 [P] Record the guide sizes (`pnpm --filter @guidesk/guide size:check`) and the portal first-load JS of `/properties/[propertyId]`, `/properties/new/blank` and `/requests` from `apps/portal/bundle-budget.json` as the SC-005 baseline (PR description draft)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, shared contracts, pure domain helpers, the Maps key wiring and the auditor's
cleanup condition.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Schema

- [X] T004 Add the house data columns to `packages/db/src/schema/properties.ts` (generated with T006 and T008 into one migration, `0043_guide_v2`): `access_method` text null, one of `keybox`, `gate`, `gate_keybox`, `in_person`, `reception`; `check_in_note` text null, 1–200 characters; `wifi_network` text null, 1–64; `district_code` char(5) null, digits; `latitude`/`longitude` double precision null, "Both or neither; −90..90 and −180..180"; `health_center_name` 1–80, `health_center_phone` 8–15 digits, `health_center_hours` 1–80, `health_center_latitude`/`health_center_longitude` both or neither, in range; `gate_code_field_id`, `lockbox_code_field_id`, `wifi_password_field_id` uuid FK `restricted_value(id)` ON DELETE SET NULL; CHECK that `district_code` set implies `country = 'CR'`
- [X] T005 Write in the custom migration `0044_guide_v2_rls.sql` a trigger function (SECURITY DEFINER, `SET search_path = pg_catalog, public`, qualified names) that rejects a designated field id whose `restricted_value` belongs to another property or has the wrong kind (`gate_code`, `lockbox_code`, `wifi_password`)
- [X] T006 Add `packages/db/src/schema/tenancy.ts` table `workspace_contact` (id uuid PK; `workspace_id` unique FK `workspace` ON DELETE CASCADE; `whatsapp_number` text null, 8–15 digits; `whatsapp_enabled` boolean default false, "Can be true only with a number"; `email` text null, "≤ 254 characters, contains `@`"; `email_enabled` boolean default false, "Can be true only with an email"; `urgent_phone` text null, 8–15 digits; `version` integer default 1; `updated_by` FK `user` ON DELETE SET NULL; `created_at`, `updated_at`) and `service_request.channel` text null (`whatsapp`, `email`) in `packages/db/src/schema/extras.ts`
- [X] T007 Write the `workspace_contact` part of `packages/db/migrations/0044_guide_v2_rls.sql` after the 0027 pattern: ENABLE and FORCE RLS, `workspace_contact_system` FOR ALL TO CURRENT_USER, a member read policy for the current workspace, insert and update policies through `app_can_manage_assistant` (owner or admin of an active workspace), SELECT and INSERT grants and UPDATE on the editable columns; the RLS lint (`packages/db/src/rls-check.ts`) stays green
- [X] T008 Update the CHECKs in `packages/db/src/schema/guides.ts` (`guide_item.kind` adds `step`, `document`; `guide_item_media`: "`kind IN ('image','video','document') ⇒ media_id NOT NULL; kind = 'step' ⇒ media optional; others ⇒ null`"; `media_object.kind` adds `document`) and `packages/db/src/schema/imports.ts` (`import_item.gate_code_ciphertext`, `lockbox_code_ciphertext` bytea null, using the row's `data_key_id`, left out of the column SELECT grant like `calendar_url_ciphertext`); generate `0043_guide_v2` with drizzle-kit
- [X] T009 Write `packages/db/test/integration/guide-v2-schema.test.ts`: the property CHECKs (both-or-neither pins, ranges, note length, CR district), the designation trigger (other property, wrong kind), `ON DELETE SET NULL`, the channel CHECK, the new item and media kinds; and `packages/db/test/integration/workspace-contact-rls.test.ts` after `agent-settings-rls.test.ts` (member reads, agent cannot write, owner writes through the function, another workspace sees nothing)

### Contracts and lists

- [X] T010 [P] Update `packages/contracts/src/values.ts` (`GUIDE_ITEM_KIND_VALUES` adds `step`, `document`; `MEDIA_KIND_VALUES` adds `document`) and the matching lists in `packages/db/src/schema/guides.ts` and `packages/domain/src/guides/template.ts`; the new lists live next to their contracts to keep `values.ts` small (`ACCESS_METHOD_VALUES` in `properties.ts`, `BOOKING_CHANNEL_VALUES` in `guest.ts`, `SERVICE_REQUEST_CHANNEL_VALUES` in `extras.ts`)
- [X] T011 [P] Add `HouseData`, `houseDataPutSchema` and the optional `address.districtCode`/`pin` of `createPropertySchema` to `packages/contracts/src/properties.ts` per contracts/api.md
- [X] T012 [P] Add the v2 fields to `GuestGuide` in `packages/contracts/src/guest.ts` (`checkIn`, `wifi`, `address`, `map` with `plusCode`, `healthCenter`, `contact`, `blocks`) and `channel` to the guest session type, per contracts/api.md
- [X] T013 [P] Update `packages/contracts/src/extras.ts`: `channel` on the guest request body and on list items, `channelUrl` in the create response and list items, the decline body's `reasonText` required when `reasonCode` is `other` (the code was already required; `stay` stays a system-only reason, already in the type)
- [X] T014 [P] Add `workspaceContactSchema` to `packages/contracts/src/workspaces.ts` and a new `packages/contracts/src/maps.ts` (`mapLinkRequestSchema` text ≤ 2000, `MapLinkResult`), exported from `packages/contracts/src/index.ts`

### Domain helpers (pure, tested)

- [X] T015 [P] Check the address list in `packages/domain/data/cr-divisions.csv` (from the CR districts research: 7 provincias, 84 cantones, 494 distritos, IGN layer of 2026-04-10) and add `packages/domain/scripts/generate-cr-divisions.ts`, the generated `packages/domain/src/properties/cr-divisions.ts` (`CR_PROVINCES`, `findCrDistrict`, `matchCrDistrict` accent- and case-insensitive), the subpath export `@guidesk/domain/cr-divisions` in `packages/domain/package.json`, the IGN attribution in `NOTICE.md`, and a `cr:generate` script; the test of T016 fails when the generated file differs from the CSV
- [X] T016 [P] Write `packages/domain/test/properties/cr-divisions.test.ts`: the counts, unique codes, every distrito inside its cantón and provincia, postal code = code, name matching
- [X] T017 [P] Add `packages/domain/src/properties/address.ts` (`printAddress` in Costa Rica order «otras señas; distrito, cantón, provincia, código postal», `copyLine` in the migration form's order, today's join for other countries) with `packages/domain/test/properties/address.test.ts`
- [X] T018 [P] Add `packages/domain/src/maps/plus-code.ts` (`encodePlusCode(lat, lng)`, 10 digits) with tests against the Open Location Code reference vectors in `packages/domain/test/maps/plus-code.test.ts`
- [X] T019 [P] Add `packages/domain/src/maps/links.ts` (`googleMapsUrl`, `wazeUrl`, `uberUrl`, `whatsAppUrl`, `mailtoUrl`, `straightLineKm` with haversine and the rounding of research R17) with `packages/domain/test/maps/links.test.ts`, asserting the formats of research R7 and that no link holds anything but its inputs
- [X] T020 [P] Add `packages/domain/src/maps/read-link.ts` (pure text reading of research R9: coordinates, Google `!3d!4d`, `q=`/`query=`, `@lat,lng`, Waze `ll=`/`latlng=`; `isShortMapLink` for `maps.app.goo.gl` and `goo.gl/maps` only) with `packages/domain/test/maps/read-link.test.ts`
- [X] T021 [P] Add `packages/domain/src/properties/phone.ts` (`normalizePhone`: `+506 8888 8888`, `8888-8888` as Costa Rica, other countries with `+`; digits only, 8–15) with tests
- [X] T022 [P] Add `packages/domain/src/properties/house-data.ts`: required codes per method ("`keybox` → `lockbox_code_field_id`; `gate` → `gate_code_field_id`; `gate_keybox` → both; `in_person` and `reception` → none"), `missingCodes`, and `textHasCode(text, codes)` for the note and step warning, with tests

### Auditor condition (spec 025 leftovers)

- [X] T023 Remove `pms` from `GUIDE_ITEM_SOURCES` in `packages/domain/src/guides/template.ts`, the PMS sentences in the comments of `packages/domain/src/properties/restricted-values.ts`, unexport `Placement` in `evals/guide/src/cases.ts` (`DraftingCase`, `InterviewCase` and `TranslationCase` stay exported: `score.ts` imports them) and `keyWords`, `overlap`, `SuiteScore`, `InterviewSuiteScore`, `TranslationSuiteScore` in `evals/guide/src/score.ts`, and delete the `evals/guide` `ignoreIssues` entry in `knip.jsonc`; knip stays green

### Maps key wiring

- [X] T024 Add the `GoogleMapsApiKey` secret to `infra/secrets.ts`, pass its value as plain env `GOOGLE_MAPS_API_KEY` to the guide (`infra/guide.ts`) and the portal (`infra/web.ts`), read it in `apps/guide/src/config.ts` and the portal's server config treating empty or `unset` as no key, and document the founder's step (referrer restrictions to the stage hosts; Maps Embed and Maps JavaScript APIs only) in `docs/operations/aws.md`

**Checkpoint**: migrations apply, db integration tests pass, domain tests pass, knip green.

---

## Phase 3: User Story 1 - The guest arrives with everything on the first screen (Priority: P1) 🎯 MVP

**Goal**: The guide home shows the check-in card, Wi-Fi, «Cómo llegar» with map and links, block
tiles, the install card and the new tab bar; codes reveal only on the stay link.

**Independent Test**: Open a fixture guide on the property link and on a stay link inside the
window (quickstart scenarios 5, 6, 12).

### Tests for User Story 1 (write first, they fail) ⚠️

- [X] T025 [P] [US1] Write `apps/api/test/integration/guest-guide-v2.test.ts`: `checkIn` rows and `fieldId` only for set codes, `wifi`, `address.printed`/`copyLine`, `map` (`plusCode` with a pin, Google and Waze search links without one, `uberUrl` only with a pin), `blocks` with tile photos; the AC-SEC-001 sweep (GET `guides/:publicId`, extras list, session, for a property with codes: no code value in any body)
- [X] T026 [P] [US1] Extend `apps/api/test/integration/guest-reveals.test.ts`: a designated card code reveals inside the window with a verified session and logs `restricted_value.guest_revealed`; an undesignated, unreferenced field is still `404 unavailable`; a designated field is refused without a session and outside the window
- [X] T027 [P] [US1] Extend `apps/guide/test/pages.test.tsx` and `apps/guide/test/headers.test.ts`: home order of FR-001, card rows and «El código se ve con tu enlace de estadía», no iframe without a key or pin, iframe attributes with both, pills and no Apple Maps link, block tiles ≥ 44 px links, tab bar Inicio/Extras/Chat; `frame-src https://www.google.com` only on the home with a pin and a key
- [X] T028 [P] [US1] (after US2, whose house data endpoint it uses) Write `e2e/specs/guide-v2.spec.ts`: property link shows placeholders and no code in the HTML; stay link inside the window reveals the card code after verification; Copiar on the address; no console error and no frame on the no-key path (FR-027); at 390 × 844 px the card, Wi-Fi and address start within the first two screens (SC-001); axe on the home

### Implementation for User Story 1

- [X] T029 [US1] Build the v2 fields in `apps/api/src/guest/guest-guide.service.ts` (check-in rows from `access_method` and the designated fields, Wi-Fi from `wifi_network` and the public password, `printAddress`, `map` links and plus code, block tiles from each section's first image; `contact` and `healthCenter` null until US3/US6) and replace the address join there with `printAddress`
- [X] T030 [US1] Replace the address joins in `apps/api/src/guides/guide-view.service.ts`, `apps/api/src/share/stay-messages.service.ts` and `apps/worker/src/jobs/assistant-pipeline.ts` with `printAddress`
- [X] T031 [US1] Widen the gate in `apps/api/src/guest/reveals.service.ts`: a field is revealable when the published snapshot references it or it is one of the property's `gate_code_field_id`, `lockbox_code_field_id`, `wifi_password_field_id`; the rest of the flow is unchanged
- [X] T032 [US1] Add `apps/guide/src/components/home.tsx` (`CheckInCard`, `WifiCell`, `AddressCard` with the map box and `MapPills`, `BlockTile`, `InstallCard`), export `LockedField` from `apps/guide/src/components/content.tsx`, rebuild `HomePage` in `apps/guide/src/pages/guide-pages.tsx` in the FR-001 order, and delete `MapRows`, `mapLinks` (Apple, Google, Waze query links), the quick actions, the section rows and the Wi-Fi and directions sheets they replace (the sheet script and styles stay for the extras sheet of US3)
- [X] T033 [US1] Build the Embed URL from `guide.map.plusCode` and the guide's key in the guide renderer, add `frame-src https://www.google.com` per response only when the home draws the frame (`apps/guide/src/headers.ts`, `apps/guide/src/handler.tsx`)
- [X] T034 [US1] Update `apps/guide/src/components/layout.tsx` (tab bar Inicio, Extras when visible, Chat; no Beneficios slot) and `apps/guide/src/client/guide.ts` (Copiar buttons announcing «Copiado» through a live region (SC-006), install card with `beforeinstallprompt` and the iOS sheet, hide in standalone; reveal on the card's rows reuses the existing flow)
- [X] T035 [US1] Style the new home in `apps/guide/styles/guide.css` (card, map box 16:9 with reserved size, pills, tiles, install card) and add the guest texts to guest-i18n (es casual and formal, en)
- [X] T036 [US1] Run `pnpm --filter @guidesk/guide size:check` and keep guide.js ≤ 15 KB, the page ≤ 150 KB, chat ≤ 30 KB; update the guide fixtures in `apps/guide/src/fixtures` with house data

**Checkpoint**: US1 tests green; the property link holds no code.

---

## Phase 4: User Story 2 - The host enters the house data once (Priority: P1)

**Goal**: «Editar datos de la casa» edits times, Wi-Fi, access method and codes, the note, the
address, the pin and the health center; «A mano» gets the address fields and picker.

**Independent Test**: Quickstart scenarios 1–4, 12 (portal CSP).

### Tests for User Story 2 (write first, they fail) ⚠️

- [X] T037 [P] [US2] Write `apps/api/test/integration/house-data.test.ts`: GET hides code values; PUT with codes needs step-up and MFA; the «Invitado» role gets 403 on PUT and sees no reveal; codes become `restricted_value` rows (`source=host`, section `arrival`) and the designations point to them; a null code deletes and clears the designation; `noteHasCode` warning without echo; `422 unknown_district`; `409 version_conflict`; `city`, `region` and the default postal code written from `district_code`; field errors
- [X] T038 [P] [US2] Write `apps/api/test/integration/maps-link.test.ts`: each format of research R9; a short link resolved through one manual redirect by an injected fake resolver; unknown hosts, `http`, private addresses and other redirect targets answer `422 link_not_understood` with no request; the 3 s timeout; 30 a minute per user
- [X] T039 [P] [US2] Extend `apps/portal/test/csp.test.ts` (picker variant only on `/properties/[id]/details` and `/properties/new/blank`, hosts of research R10, no `'unsafe-eval'`) and add a Permissions-Policy test for `geolocation=(self)` on those two routes only
- [X] T040 [P] [US2] Write `apps/portal/test/house-data.test.ts` for the form helpers in `apps/portal/lib/house-data.ts` (linked lists, postal code fill and edit, preview line, note counter, error summary order, body building that omits untouched codes)
- [X] T041 [P] [US2] Write `e2e/specs/house-data.spec.ts`: fill the form with Llavero + Portón, codes, note with a code (warning), Wi-Fi, address, pin by «Pegar enlace» with coordinates; overview shows «Acceso: … · •••• Ver», «2 códigos guardados» and the printed address; «Invitado» sees read-only; axe

### Implementation for User Story 2

- [X] T042 [US2] Add `apps/api/src/house/` (`house.service.ts`, `house.controller.ts`, `house.module.ts`; its own module, since it uses both the properties and the locked-fields modules) with the `GET`/`PUT /workspaces/:ws/properties/:id/house` routes (capabilities per contracts/api.md; code writes through `apps/api/src/locked-fields/locked-fields.service.ts`; optimistic version on `updated_at`; district → city, region, postal code)
- [X] T043 [US2] Accept `districtCode` and `pin` on property creation, and `districtCode` on the facts update, in `apps/api/src/properties/properties.service.ts` and map the new columns in `apps/api/src/properties/property-mapper.ts`
- [X] T044 [US2] Add `apps/api/src/maps/` (`maps.module.ts`, `maps.controller.ts` with `POST /maps/link`, `link-resolver.ts` with the injectable one-redirect resolver), register it in `apps/api/src/app.module.ts`, and count outcomes without the URL
- [X] T045 [US2] Add the picker CSP variant to `apps/portal/lib/csp.ts` and select it by path in `apps/portal/proxy.ts`; add `geolocation=(self)` for the two routes in `apps/portal/next.config.ts`
- [X] T046 [US2] Add `apps/portal/lib/google-maps.ts` (nonced on-demand loader, minimal local types, no-key detection) and `apps/portal/components/properties/map-picker.tsx` (tap or click places the pin, draggable marker, «Pegar enlace», «Usar mi ubicación», coordinates as text, shortcuts without the map)
- [X] T047 [US2] Add `apps/portal/components/properties/address-fields.tsx` (provincia, cantón, distrito loaded on demand from `@guidesk/domain/cr-divisions`, otras señas, postal code, preview line) and `apps/portal/components/properties/access-method-field.tsx` (five methods, code fields per method through step-up, covered after saving)
- [X] T048 [US2] Add `apps/portal/components/properties/house-data-form.tsx` and the page `(app)/properties/[propertyId]/details/page.tsx` (times, Wi-Fi, access, note with counter and code warning, address, pin, optional health center with a pin or a pasted link; error summary at the top; read-only for «Invitado»)
- [X] T049 [US2] Update `apps/portal/components/properties/property-facts.tsx` (times, Wi-Fi, «Acceso: {method} · •••• Ver», address and pin status, missing codes, «Editar datos de la casa ›» as a plain `<a>`) and use the address fields and picker in `apps/portal/components/properties/blank-property.tsx` and `core-facts-form.tsx` for Costa Rica
- [X] T050 [US2] Add the portal texts to i18n, the details route to `apps/portal/bundle-budget.json`, and run `pnpm --filter @guidesk/portal bundle:check` (both picker routes ≤ 175 KB with the picker and list outside the first load)

**Checkpoint**: US2 tests green; no portal route other than the two picker routes changes its CSP.

---

## Phase 5: User Story 3 - Extras requests go to the host by WhatsApp or email (Priority: P2)

**Goal**: The guest picks an enabled channel; the request is saved as Pendiente and the prefilled
message opens; the host approves or rejects with a reason.

**Independent Test**: Quickstart scenarios 7 and 8.

### Tests for User Story 3 (write first, they fail) ⚠️

- [X] T051 [P] [US3] Write `apps/api/test/integration/workspace-contact.test.ts`: GET defaults, PUT by owner and admin, 403 for agent, `422 validation_failed` with `invalid_phone`, an email format message and `channel_without_value`, `409 version_conflict`, other workspace isolation
- [X] T052 [P] [US3] Extend `apps/api/test/integration/extras.test.ts`: `channel` must be enabled (`422 channel_unavailable`); the response's `channelUrl` (wa.me or mailto) names the house, extra, date, time and note, holds no code and no stay token, and replaces a note containing a stored code with «(nota con un código, no incluida)»; the request is `waiting` in the host list before any channel opens; decline without a reason is `422 validation_failed` (`fields.reasonCode`, or `fields.reasonText` with `other`); list items carry `channel`, `channelUrl` and the decline `reason`
- [X] T053 [P] [US3] Write `packages/domain/test/extras/messages.test.ts` for the prefilled texts (es and en, WhatsApp and email subject and body)
- [X] T054 [P] [US3] Extend `apps/guide/test/extras.test.tsx`: catalog line «El pago se coordina directo con tu host. Guidesk no cobra los extras», «Pedir» links to the extra's page, channel buttons for enabled channels only, «Tu anfitrión aún no activó los pedidos», status chips Pendiente/Aprobado/Rechazado with reason
- [X] T055 [P] [US3] Write `e2e/specs/requests-whatsapp.spec.ts`: host enables WhatsApp; guest in a stay asks, sees Pendiente, the navigation targets `wa.me`; host rejects with a reason, guest sees Rechazado and the reason; axe

### Implementation for User Story 3

- [X] T056 [US3] Add `apps/api/src/workspace-contact/` (module, controller `GET`/`PUT /workspaces/:ws/contact` with `workspace.settings` and optimistic version, service that inserts or updates the row under RLS with the version check) and register it
- [X] T057 [US3] Add `packages/domain/src/extras/messages.ts` (prefilled WhatsApp text and email subject and body from the request fields and house name; code-bearing note replaced) and use it in `apps/api/src/guest/extras.service.ts` (channel check, store `channel`, return `channelUrl`, list fields)
- [X] T058 [US3] Require the reason on decline (the `serviceRequestAnswerSchema` refine in `packages/contracts/src/extras.ts`) and return `channel` in `apps/api/src/extras/service-requests.service.ts`
- [X] T059 [US3] Fill `contact` (enabled WhatsApp and email, urgent phone) in `apps/api/src/guest/guest-guide.service.ts`
- [X] T060 [US3] Update `apps/guide/src/pages/extras-pages.tsx` (catalog line, «Pedir» link to the extra page, channel buttons, no-channel state, status chips with reason, reopen links) and add the `WhatsAppButton` to `apps/guide/src/components/content.tsx` (white on `#008069`, `#075E54` pressed, ≥ 44 px, label only until the glyph is in the repo)
- [X] T061 [US3] Update `apps/guide/src/client/guide.ts` (sheet on phones and dialog on desktop over the extra's page, POST then navigate to `channelUrl` only after the save) and `apps/guide/src/client/requests.ts` (chips, reason, reopen)
- [X] T062 [US3] Update `apps/portal/components/requests/requests-screen.tsx` («Aprobar», «Rechazar» with a required reason, channel and status columns) and add `apps/portal/components/requests/channel-settings-card.tsx` («Cómo te llegan los pedidos»: WhatsApp number and switch, email and switch, urgent phone defaulting to WhatsApp)
- [X] T063 [US3] Update the status wording in `packages/emails/src/extras/notices.ts`, `apps/worker/src/jobs/notification-push.ts` and guest-i18n/i18n (Pendiente, Aprobado, Rechazado), and seed a workspace contact and request channels in the demo seed (`apps/api/src/demo/seed.ts`)

**Checkpoint**: US3 tests green.

---

## Phase 6: User Story 4 - Block pages show photos, steps, video and documents (Priority: P2)

**Goal**: Hosts add steps and PDF documents; videos show a poster and caption; the block page ends
with the chat link.

**Independent Test**: A fixture block with a video, photos, three steps and a PDF renders in order;
the PDF opens through the guest media route.

### Tests for User Story 4 (write first, they fail) ⚠️

- [X] T064 [P] [US4] Write `apps/api/test/integration/guide-blocks.test.ts` (and a PDF case in `apps/worker/test/integration/media-process.test.ts`): create `step` (optional image; title ≤ 60, line ≤ 160) and `document` (PDF media, title ≤ 80) items; a non-PDF or > 10 MB document is refused; a step with a code in the `arrival` section returns `codeWarning`; publish snapshots carry both kinds; the guest media route serves a document as a 302 with `Content-Disposition: inline`
- [X] T065 [P] [US4] Extend `apps/sandbox/test/document.test.ts` for the PDF check (magic bytes, size)
- [X] T066 [P] [US4] Extend `apps/guide/test/pages.test.tsx`: video `preload="metadata"` with the block's first image as poster and the caption, numbered steps, document rows with «PDF · size» and «Abrir», footer «¿Te queda una duda? Pregúntale al asistente ›»

### Implementation for User Story 4

- [X] T067 [US4] Accept `step` and `document` items in `apps/api/src/guides/guides.service.ts` and the publish snapshot in `apps/api/src/guides/publish.service.ts` and `packages/domain/src/guides/snapshot.ts`; copy their texts in translation (`apps/worker/src/jobs/guide-translate.ts`)
- [X] T068 [US4] Accept the `document` media kind in `apps/api/src/guide-media/guide-media.service.ts`, check it in `apps/sandbox/src/file-processor/handler.ts` (new `media-document.ts`), store it without transcoding in `apps/worker/src/jobs/media-process.ts`, and serve it inline through the guest media route in `apps/api/src/guest/guest.controller.ts`
- [X] T069 [US4] Add step and document items to the block editor (`apps/portal/components/guide/section-editor.tsx`, `item-card.tsx`, `media-upload.tsx` accepting PDF) with the step code warning; texts in i18n
- [X] T070 [US4] Render steps, documents, the video poster and caption, and the footer link in `apps/guide/src/components/content.tsx` and `SectionPage` in `apps/guide/src/pages/guide-pages.tsx`; «Ver los pasos con fotos ›» on the card when the arrival block has steps; styles and guest texts

**Checkpoint**: US4 tests green.

---

## Phase 7: User Story 5 - The chat's hand-off names the booking channel (Priority: P2)

**Goal**: For a stay from Airbnb, Booking.com or Vrbo the hand-off names it with an «Abrir» button;
direct stays show the host's contact.

**Independent Test**: Quickstart scenario 9.

### Tests for User Story 5 (write first, they fail) ⚠️

- [X] T071 [P] [US5] Extend `packages/domain/test/agent/replies.test.ts` for the channel-aware hand-off texts (airbnb, booking, vrbo, direct; es casual and formal, en)
- [X] T072 [P] [US5] Extend `apps/api/test/integration/guest-sessions.test.ts`: `channel` from the stay's feed in `before` and `inside` only; an `other` feed and a manual stay are `direct`
- [X] T073 [P] [US5] Extend `apps/worker/test/integration/chat-reply.test.ts`: an unanswerable question on an Airbnb stay gets the Airbnb hand-off and still reaches the unanswered view
- [X] T074 [P] [US5] Extend `apps/guide/test/chat.test.ts` for the hand-off card (channel link, direct contact, generic outside a stay)

### Implementation for User Story 5

- [X] T075 [US5] Add the channel variants to `packages/domain/src/agent/replies.ts` and pick them in `apps/worker/src/jobs/assistant-pipeline.ts` from the conversation's stay → feed channel
- [X] T076 [US5] Return `channel` from `apps/api/src/guest/sessions.service.ts` in `before` and `inside`
- [X] T077 [US5] Draw the hand-off card in `apps/guide/src/client/chat.ts` (platform links of research R3, WhatsApp button or email for direct stays) with guest texts

**Checkpoint**: US5 tests green.

---

## Phase 8: User Story 6 - Emergencies and the guide outside a stay (Priority: P2)

**Goal**: The emergency page adds the address, the health center with a straight-line distance and
the host's urgent contact; outside a stay the guide shows the placeholders.

**Independent Test**: Quickstart scenario 10, plus the property link outside a stay.

### Tests for User Story 6 (write first, they fail) ⚠️

- [X] T078 [P] [US6] Extend `apps/api/test/integration/guest-guide-v2.test.ts`: `healthCenter` with `distanceKm` only when both pins exist, `directionsUrl`, `contact.urgentPhone` defaulting to WhatsApp
- [X] T079 [P] [US6] Extend `apps/guide/test/pages.test.tsx`: emergency order (911, address with Copiar and «Abrir en el mapa», health center «a 4,2 km en línea recta» / "4.2 km in a straight line", «Llamar a tu anfitrión», WhatsApp when enabled), no frame on emergency; outside a stay the card shows the method without code and Extras shows «Podrás pedirlos durante tu estadía»

### Implementation for User Story 6

- [X] T080 [US6] Fill `healthCenter` (haversine distance, directions link) and `contact.urgentPhone` in `apps/api/src/guest/guest-guide.service.ts`
- [X] T081 [US6] Rebuild `EmergencyPage` in `apps/guide/src/pages/guide-pages.tsx` with the address card, `HealthCenterCard` and the urgent contact; distances formatted with the locale's decimal mark; guest texts

**Checkpoint**: US6 tests green.

---

## Phase 9: User Story 7 - The Excel template carries access and address (Priority: P3)

**Goal**: The template adds the access and address columns; codes are encrypted per row and never
shown again.

**Independent Test**: Quickstart scenario 11.

### Tests for User Story 7 (write first, they fail) ⚠️

- [X] T082 [P] [US7] Extend `packages/domain/test/properties/csv.test.ts`: the new columns of research R13, method names in Spanish and English, district names matched without accents or case, `unknown_district` and `link_not_understood` as non-blocking problems, codes never in the error rows
- [X] T083 [P] [US7] Extend `apps/worker/test/integration/csv-jobs.test.ts`: codes encrypted into `import_item.gate_code_ciphertext`/`lockbox_code_ciphertext`, blank in `row_values`, absent from logs and the error file; the import creates the locked values, the designations, the district and the pin
- [X] T084 [P] [US7] Extend `apps/api/test/integration/csv-import.test.ts` for the template columns and the review's `code` field

### Implementation for User Story 7

- [X] T085 [US7] Update `packages/domain/src/properties/csv.ts` (`CSV_COLUMNS`, headers, `validateCsvRow`, template rows with the new instruction line, error file rows with empty code columns)
- [X] T086 [US7] Encrypt the codes at validation and create the locked values and designations at import in `apps/worker/src/jobs/csv.ts`; return the review's `code` in `apps/api/src/imports/csv-imports.service.ts`
- [X] T087 [US7] Show the «Código» column (Lista, «Se crea sin código») in `apps/portal/components/properties/csv-review.tsx` and the new instructions in `csv-import.tsx`; texts in i18n

**Checkpoint**: US7 tests green.

---

## Phase 10: Polish & Cross-Cutting Concerns

- [X] T088 Record in `docs/architecture/adr/0011-google-maps-recorded-third-party-exception.md` the narrowed hosts, the guide-built Embed URL, and (after the founder sets the key on staging) whether the picker needed `'unsafe-eval'` (2026-12-09: the amendment records the hosts, the URL and the referrer policy; the `'unsafe-eval'` check needs the staging key and moves to T093)
- T089 moved out of 026 on 2026-12-09 (founder decision «Fusionar la 026 con solo texto (Recomendado)»): the WhatsApp button ships with its label only, and the official glyph is a follow-up pull request (plan.md Follow-ups, research R8). Done on 2026-12-10: the glyph is beside the label on every WhatsApp button
- [X] T090 [P] Run Lighthouse CI for the guide (LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, a11y ≥ 0.95) on a fixture with a pin, and fix regressions; CI has no Maps key, so the run with the frame is measured once on staging after the founder sets the key and noted in the PR (2026-12-09, local `lighthouserc.guide.json` set on the fixture with a pin, no key: every page passes, medians LCP 0.90 s, CLS ≤ 0.010, TBT ≤ 49 ms, accessibility 1.00; the run with the frame moves to T093)
- [X] T091 Run the full gates, the db, api and worker integration suites, `size:check`, `bundle:check` and the e2e suite (`scripts/e2e-ci.sh`); fix failures
- [X] T092 Log the eval runs' costs (guide, agent, extraction) in `quickstart.md` and the PR body with the running total against USD 20
- [X] T093 After the merge, check the staging deploy (migrations 0043 and 0044, `/api/health`, a demo guide on the no-key path) per quickstart.md; once the founder sets the staging key, check whether the picker works without `'unsafe-eval'` and amend ADR-0011 if not, and run Lighthouse once on the staging home with the frame (2026-12-09: the no-key checks pass, results in quickstart "Staging result"; the three checks that need the staging key are a follow-up in plan.md)
- [X] T094 [P] Show «Cargando la guía…» («Loading the guide…», `guide.loading`) while the guide, section and translations pages load, keeping «Preparando el borrador desde tu anuncio…» only for a draft in progress, in `apps/portal/components/guide/{guide-review,section-editor,translations}.tsx` and `packages/i18n/messages/{es,en}.json` (found on a hand-made property in the 025 staging check, 2026-12-09)

---

## Phase 11: Auditor pre-review fixes (2026-12-09, review of bced278)

- [X] T095 [US3] Compare a guest's note only with the codes the session may reveal now (designated card codes and fields the published snapshot references, inside the window, verified when required), so the prefilled link is no oracle for other locked values (audit B1) in `apps/api/src/guest/extras.service.ts`, `apps/api/test/integration/extras.test.ts`
- [X] T096 [P] Return "not understood" for a map link with a malformed percent escape instead of throwing, so `/maps/link` answers 422 and one bad CSV cell doesn't stop the import (audit S1) in `packages/domain/src/maps/read-link.ts` and its tests
- [X] T097 [P] [US2] Lock the property row before the house save's version check, so two saves with one version give one 200 and one 409 (audit S2) in `apps/api/src/house/house.service.ts`, `apps/api/test/integration/house-data.test.ts`
- [X] T098 [P] [US7] Save CSV codes in their own transaction after the house commits; on failure keep the house, add `code_not_saved` on the code column, record a span failure; template tells hosts to keep code columns as text (audit S4, S6) in `apps/worker/src/jobs/csv.ts`, `packages/domain/src/properties/csv.ts`
- [X] T099 [P] [US7] Mark CSV runs stuck in `running` for a day as failed in retention so their codes are cleared; test codes without a calendar link and the app role refused on the three ciphertext columns (audit S3, S5) in `apps/worker/src/jobs/retention.ts` and the retention, CSV job and CSV import tests
- [X] T100 [P] [US4] Refuse block PDFs with scripts, open actions, launch actions, attached files, rich media or script-running form fields as `active_content`, with the document mode's time limit; record the metadata waiver in plan.md Complexity Tracking (audit S7, NIT) in `apps/sandbox/src/file-processor/media-document.ts`, `packages/integrations/src/sandbox/protocol.ts`, `apps/worker/src/jobs/media-process.ts`
- [X] T101 [P] Unexport the extraction eval's own helpers and remove its knip `ignoreIssues` (audit S8) in `evals/extraction/src/{cases,score}.ts`, `knip.jsonc`
- [X] T102 [P] Cap the stored distrito and unknown access method cells, and fail a CSV run when the data key changes between a row's encrypt calls (audit NITs) in `packages/domain/src/properties/csv.ts`, `apps/worker/src/jobs/csv.ts`
- [X] T103 [P] Align the spec with R17 for extras without script and say which map fallbacks are best effort (audit NIT, B7) in `specs/026-guide-v2/spec.md`
- [X] T104 [US2] Portal fixes: the house form's error count key, «A mano» create in Costa Rica without a distrito and API field errors by their fields, plain links into picker routes, step warnings on create, health center name required, field errors for pin, hours, unit, city and region, the note counted like the database, shortcuts that keep typed changes, a fresh house summary, the duplicate-address warning, accessibility fixes, and the e2e flows for them (audit B2–B5, S14–S21) in `apps/portal/**`, `packages/contracts/src/properties.ts`, `packages/i18n/messages/{es,en}.json`, `e2e/specs/`
- [X] T105 [US1] Guest guide fixes: «Llamar a tu anfitrión» in the chat's emergency card, the map placeholder offline and from the offline copy, emergency steps numbered in runs and announced, the Emergencias map link with a pin and no address, the hero zone, the G1 desktop layout, «Mis pedidos», the out-of-stay note, and tests for the hand-off card, «Abrir Airbnb», email requests, the install card and steps outside a section page (audit B6–B8, S9–S13, NITs) in `apps/guide/**`, `apps/api/src/guest/**`, `packages/i18n/messages/guest.*.json`, `e2e/specs/`

## Phase 12: CI fixes on the pull request (2026-12-09, CI run 48256511154 on 302e198)

- [X] T106 [P] [US2] Build the short-link request from a fixed origin plus the link's path and query (CodeQL js/request-forgery) in `apps/api/src/maps/link-resolver.ts`, `apps/api/test/unit/link-resolver.test.ts`. Alert 24 closed; CodeQL 2.27.6 re-raised the same flow as alert 26 (`fetch(target)`), since the feature must fetch the host's short link and the path stays theirs. The founder dismissed alert 26 on 2026-12-09 (GitHub reason "used in tests")
- [X] T107 [P] [US5] Encode each side of the last `@` in the hand-off's `mailto:` link, so an `@` inside a quoted local part stays encoded (CodeQL js/incomplete-sanitization alert 25, RFC 6068 §6.2) in `apps/guide/src/client/handoff.ts`, `apps/guide/test/chat.test.ts`
- [X] T108 [P] [US1] Keep every tile title whole in wide fonts (Samsung's, CI's DejaVu Sans): one column below 375 px, two columns with 13 px titles and 8 px side padding from 375 to 479 px, 15 px from 480 px; the e2e measures 320, 360, 375 and 390 px (e2e brand-shell) in `apps/guide/styles/guide.css`, `e2e/specs/brand-shell.spec.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: needs PR #69 merged for T001.
- **Foundational (Phase 2)**: depends on Setup; blocks every story.
- **US1 and US2 (P1)**: both depend on Phase 2. US1 reads the house data columns, which US2 lets
  hosts fill; fixtures and seeds cover US1 until US2 lands.
- **US3–US6 (P2)**: depend on Phase 2. US6 uses the contact of US3 (`urgentPhone`) and the house
  data of US2 (health center).
- **US7 (P3)**: depends on Phase 2 (columns and designation) and the house service of US2 (T042).
- **Polish**: after the stories it covers.

### Within Each Story

- Tests first, failing; then API, then guide or portal, then texts and budgets.
- Commit after each story.

### Parallel Opportunities

- T010–T014 (contracts) and T015–T022 (domain helpers) run in parallel.
- Each story's test tasks marked [P] run in parallel.
- US3, US4 and US5 touch different files and can run in parallel after Phase 2.

## Parallel Example: Phase 2

```text
T015 cr-divisions list and generator   T017 printAddress
T018 plus codes                        T019 map and message links
T020 link reading                      T021 phone normalization
```

## Implementation Strategy

### MVP First (User Story 1)

Phase 1 → Phase 2 → US1 with seeded house data: the guest home works on the no-key path.

### Incremental Delivery

US2 lets hosts enter the data; US3–US6 add requests, blocks, hand-off and emergency; US7 brings
the template. The branch is pushed without a PR for the auditor's pre-review, then the PR opens
so the paid evals run once.
