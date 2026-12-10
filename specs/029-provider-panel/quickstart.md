# Quickstart: Provider panel

How to check spec 029 end to end. Contracts: [contracts/provider-api.md](contracts/provider-api.md).
Data: [data-model.md](data-model.md).

## Prerequisites

- The repo's Docker Compose PostgreSQL and Mailpit (never the Postgres on port 5432), `pnpm install`,
  `pnpm exec turbo run build`.
- A staff account with a passkey (spec 027) to create the business and its accesses, or the e2e
  helpers (`e2e/helpers/staff.ts`, `e2e/helpers/benefits.ts`).
- A published guide with a pinned house and a stay whose code is valid today (spec 028), and a
  business in the same country with a current offer. For P4, the same or another business with at
  least one active souvenir.

## Local checks

1. **Access and welcome (US1):** in the admin portal add `caja@…` as Caja and `dueno@…` as Dueño.
   Sign in at `/es/provider/sign-in` with each email (code from Mailpit). Expect the welcome with the
   business, its zone, the offer and the three steps; A2 shows both accesses as «Activa». Sign in
   with an email that has no access: «Tu correo no tiene acceso a un comercio», and no workspace was
   created for it (the `guidesk.provider` mark the provider form sets on submit, tasks F3 and F5).
   Opening home from the logo and coming back to the verify page before entering the code changes
   nothing. Then add an access for that email in A2: the same session sees the business on its next
   panel visit. In the same tab, sign in at `/es/sign-in` with a host account: it lands on the host
   portal, not on `/provider`.
2. **Validation (US2):** open `/v/{code}` signed out → provider sign-in → back on the result. Expect
   «Código válido», «Vale hasta …», «Casa en …» and the offer, and no guest name. Type the 8 symbols
   only: same result. Type an expired code, a code before its stay and five unknown codes: the sixth
   attempt says the access is locked for 15 minutes.
3. **Purchase (US3):** «Registrar la compra», ₡18 000, a photo, allow location → «Compra registrada»,
   18 points; the guest's «Mis puntos» shows the business and ₡18 000. Deny location in the browser:
   the button is blocked with the help text. Correct the total to ₡12 000 within 30 minutes: the
   guest has 12 points. Cancel it: the validation is back under «Validados sin registrar».
4. **Offline (US4):** validate online, switch the browser offline (DevTools), register: «Guardada en
   el teléfono», the banner «1 compra por enviar». Back online: within 30 seconds the purchase is
   under «Registradas hoy». Register the same validation from a second browser first, then reconnect
   the first: «Ya se registró desde otro teléfono».
5. **Redemption (US5):** give the code 120 points (two purchases), validate at the shop, pick items
   worth 80 points → «Canje registrado», «Le quedan 40 puntos»; items over the balance say «No
   alcanza».
6. **Statement (US6):** Estado as Dueño shows the month's purchases with their amount and invoice and
   «Total a pagar del mes», with no commission on any line; «Meses anteriores» lists past months
   with count and total. As Caja, the panel has no Estado tab, and `/es/provider/statement` and
   `/es/provider/statement/history` send it back to Validar.
7. **Headers:** `/es/provider/validate/{code}/purchase` sends `geolocation=(self)`; `/es/provider` and
   `/es/provider/purchases` send `geolocation=()`; every panel API response with purchase data sends
   `Cache-Control: no-store`.

## Automated

```bash
pnpm --filter @guidesk/domain test
```

```bash
cd packages/db && pnpm exec vitest run -c vitest.integration.config.ts
```

```bash
cd apps/api && pnpm exec vitest run -c vitest.integration.config.ts
```

```bash
cd apps/worker && pnpm exec vitest run -c vitest.integration.config.ts
```

```bash
E2E_SPECS="e2e/specs/provider-validate.spec.ts e2e/specs/provider-purchase.spec.ts e2e/specs/provider-offline.spec.ts e2e/specs/provider-redeem.spec.ts e2e/specs/provider-statement.spec.ts" bash scripts/e2e-ci.sh
```

Gates: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm exec turbo run test`, `pnpm knip`,
`pnpm --filter @guidesk/db lint:rls`, `pnpm --filter @guidesk/portal bundle:check`.

## Local run (2026-12-10, T062, T063)

On the branch at `f4125e6` (on top of `main` at `5e6803b`), against the repo's docker-compose
databases and Mailpit, and again with the review fixes for PR #79 (the figures below are from that
second run):

| Check | Result |
|---|---|
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | Pass (format reports only untracked Finder copies) |
| `pnpm knip` | Pass (only untracked Finder copies are reported locally) |
| `pnpm test` | Pass: domain 550, portal 240, guide 108, api 68, integrations 98, worker 23 and the other packages. Under the parallel run three tests hit the 5-second timeout: the portal photo test, whose fake encoder allocated about 80 MB a call (now size-only, 206 ms), and the API vault-lint and sandbox audio tests, which pass alone (68 of 68, 4 of 4) and which this branch does not touch |
| DB integration | Pass: 161 tests |
| API integration | Pass: 687 of 687, including the role matrix over every provider route (past days and older invoices included), ₡5 000 000 at the largest rates, a kept purchase sent after 24 hours, the photo-link limit, the statement's rounding, months and query count, and the removed access |
| Worker integration | Pass: 204 tests, including the invoice photo job and the three retention rules |
| `lint:rls` | Pass: every tenant or request-reachable table has forced row-level security |
| `size:check` (guide) | Pass: a rendered Benefits page with script and styles 18.6 KB (budget 150 KB gzip) |
| `bundle:check` (portal) | Pass: every route within budget; the provider routes at most 154.3 KB gzip («Registrar compra») |
| e2e | Pass: 14 specs, 31 tests, on the final build with a fresh database: `provider-validate`, `provider-purchase`, `provider-offline`, `provider-redeem`, `provider-statement`, `admin-businesses`, `admin-access`, `benefits-guide`, `benefits-host`, `benefits-points`, `picker-routes`, `a11y`, `desktop-layout` and `us1-signup` |

The local checks above run as e2e specs on the built app rather than by hand: 1 in
`provider-validate` (T025), 2 in `provider-validate` (T031), 3 in `provider-purchase`, 4 in
`provider-offline`, 5 in `provider-redeem` and 6 in `provider-statement`. Step 7's headers are
covered by the portal's `csp.test.ts`, `picker-routes` and the `no-store` assertions of the API
tests.

**Paid evals.** None (research R15). Cost USD 0; the integration total stays at about USD 6.63 of 20.

## Staging check (after merge)

1. The deploy runs `0051`, `0052` and `0053` («Migrations applied»).
2. Read-only: `/v/{code}` signed out leads to the provider sign-in and shows nothing about the code;
   `/es/provider/sign-in` renders; the purchase route sends `geolocation=(self)`.
3. With «Prueba» businesses and synthetic stays only, and only once the admin sign-in works in the
   implementer's browser: steps 1–6 above, recording what was created.

### Result (2026-12-10, T064)

On staging after the merge of PR #79 (`29a7f27`), deploy run 48471643514:

| Step | Result |
|---|---|
| 1. Migrations | Pass: the deploy's migrate task printed «Migrations applied» with exit code 0; `0051`, `0052` and `0053` are the migrations this merge added |
| 2. `/v/{code}` signed out | Pass: `GET /v/ZZZZ9999` answers 307 to `/es/provider/validate/ZZZZ9999` with `Referrer-Policy: no-referrer`. The validate page is the client shell (200, `no-referrer`, `geolocation=()`) with no result in it, and the API it calls answers 401 `unauthenticated` signed out (`GET /api/v1/provider/me` and a validation by id), so it can only show the sign-in. The redirect to the sign-in itself runs in the browser and is covered by `provider-validate` |
| 2. Sign-in page | Pass: `/es/provider/sign-in` answers 200 with the title «Guidesk para comercios» |
| 2. Geolocation | Pass: `/es/provider/validate/{code}/purchase` sends `geolocation=(self)`; the validate page and the sign-in send `geolocation=()` |
| 3. Steps 1–6 | Pass after the #87 fix (2026-12-10), run by the founder on desktop Chrome with a founder alias as the access: sign-in, welcome, validation and a purchase, which was first kept on the phone by a server error and then sent («Se envió», ₡12 000). Fixes found on the way: #84, #85, #87 and #88 (tasks F2). The redemption and Estado were not run on staging; they pass locally as e2e specs (above) |

## Paid evals

None: no prompt, agent, model or eval input changes (research R15). Cost USD 0.
