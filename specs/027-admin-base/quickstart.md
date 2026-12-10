# Quickstart: Admin base (027)

How to check the feature locally and on staging. Synthetic data only; never the founder's Postgres
on port 5432.

## Local

1. Start the stack with the repo's docker-compose and run the migrations
   (`pnpm --filter @guidesk/db migrate`). `0045` and `0046` create the network tables, seed La
   Fortuna and the settings row.
2. Sign in to the portal as a test account and add a passkey in «Mi cuenta» (a browser virtual
   authenticator works).
3. Make the account staff:
   `pnpm --filter @guidesk/db staff:grant -- --email <test email>`.
4. Open `/es/admin`. Expect «Comercios y ofertas» in the admin frame (logo with «Admin», menu
   Comercios · Souvenirs · Cuentas, «Equipo Guidesk · Admin Guidesk» at the foot).
5. **Businesses:** «Nuevo comercio» → fill every field (the pin through «Pegar enlace» works without
   a Maps key) → save. Add an offer (10 % / 3 % / 2 %): the card shows «El comercio paga 5 %». Change
   the host part to 2,5 %: «Versiones anteriores» lists the first version. Add an owner access.
   «Mandar aviso», then «Sacar de la red» (asks for the passkey), then «Volver a activar».
6. **Souvenirs:** add a Souvenirs business, then «Nuevo souvenir» with 120 points and ₡2 500.
7. **Accounts:** search a host test account by email, grant +50 with a note, correct it, change the
   plan, set «Ayuda con IA por propiedad» to 1, then as that host start an interview twice: the
   second is refused with the renewal date.
8. **Refusals:** sign in as a host and open `/es/admin` (not found); sign in as staff with an emailed
   code (the passkey dialog appears before any data).

## Automated

- `pnpm --filter @guidesk/domain test` (offers, hours, snapshots).
- `pnpm --filter @guidesk/db test:integration` (RLS, append-only, offer trigger, AI-help counter).
- `pnpm --filter @guidesk/api test:integration` (authorization matrix, admin records, accounts, demo,
  AI-help cap).
- `pnpm --filter @guidesk/db lint:rls`, `pnpm knip`, the portal bundle check.
- e2e: `E2E_SPECS="admin-access admin-businesses admin-souvenirs admin-accounts plan-us4" bash scripts/e2e-ci.sh`.

## Staging (after merge)

The staff flag on staging needs the founder, who runs the grant themselves (founder's decision,
2026-12-09); the implementer never runs it for a real account. After the deploy, with the
`guidesk-staging` SSO profile signed in (`aws sso login --profile guidesk-staging`):
`AWS_PROFILE=guidesk-staging scripts/aws-task.sh staging staff grant --email <their email>`.
Until the founder confirms, the staging check covers:

- `/es/admin` answers not found for the demo host account (signed in, not staff);
- `GET /v1/admin/me` answers 404 for that session;
- the `0045`–`0047` migrations applied (deploy log), and the host portal unchanged;
- the AI-help cap: the demo property can start an interview (30 available).

With the flag set, repeat local steps 4–7 on staging with synthetic businesses (names prefixed
«Prueba»), and record the result here.

## Staging result (2026-12-09, T062)

- `deploy.yml` run 48396800740 for the merge commit 147012b: SST deploy and the migrate task green
  («Migrations applied», exit 0), so `0045`–`0047` are applied. `/api/health` answers 200.
- Signed out, `GET /api/v1/admin/me` through the portal answers `401 unauthenticated`.
- The demo host account (signed in, not staff): `GET /api/v1/admin/me` answers `404 not_found`
  with nothing about staff in the body, and `/v1/me` says `isStaff: false`. `/es/admin` shows the
  not-found page with nothing of the admin frame, and the host menu has no «Admin Guidesk» link.
- The host portal is unchanged: «Propiedades» lists the demo workspace's four properties.
- `/es/admin/businesses/new` is served with the picker's `geolocation=(self)`.
- Not run on staging: starting an interview against the AI-help cap, because on staging it calls
  the model (a paid call); the API integration suite covers the cap (`ai-help-cap.test.ts`). The
  staff steps (local steps 4–7) wait for the founder's grant.
- From 027: `/es/admin` answers HTTP 200 and the not-found page appears only after the admin gate
  runs in the browser, while unknown paths answer 404 from the server (research R2 meant a server
  404 for everyone who is not staff). The page shown is the same and the route is public in the
  repository; follow-up F4 in tasks.md makes it a server 404. Not from 027: Next's built-in not-found page logs CSP
  `style-src` errors for its inline styles on every 404 (carried into the phase-3 audit).

## Staff steps on staging (2026-12-09, Costa Rica time)

Local steps 4–7, run on staging with the founder's account (staff flag set by the founder; the
founder confirmed the admin door's passkey with Touch ID in the implementer's browser pane). Every
business name starts with «Prueba»; nothing real was edited.

- Step 4: `/es/admin` opens «Comercios y ofertas» in the admin frame.
- Step 5, businesses: «Prueba · Soda El Volcán» (Comida, La Fortuna, the pin through «Pegar
  enlace», hours, address «Prueba: 100 m sur del parque central»).
  - The offer 10 % / 3 % / 2 % shows «El comercio paga 5 %». With the host part at 2,5 % it became
    version 2, and «Versiones anteriores» lists version 1.
  - Owner access `prueba-dueno-soda@example.com` (Dueño, pending; `example.com` reaches nobody).
  - «Mandar aviso», «Sacar de la red» and «Volver a activar» each appear in the history. No passkey
    prompt came up at «Sacar de la red», because the admin door had confirmed it under 10 minutes
    before. The e2e `admin-access` spec covers the 10-minute rule.
- Step 6, souvenirs: «Prueba · Souvenirs Arenal» (Souvenirs, no offer) and «Prueba · Taza del
  Arenal», 120 points and ₡2 500, «Activo».
- Step 7, accounts, in the founder's «Demo · Guidesk» workspace, each change reverted at once:
  - +50 with a note, then corrected back: no open top-ups, and the usage reads «7 de 1200» again;
  - the plan changed, then back to Pro (3 seats, 1200, no limits of its own); the only trace is
    «Última nota», now «Prueba: vuelve a Pro tras la revisión» instead of «demo»;
  - «Ayuda con IA por propiedad» set to 1, then back to «Ahora: 30 al mes»;
  - no interview started: on staging it calls the model (a paid call). `ai-help-cap.test.ts` and
    the e2e `admin-accounts` spec cover the refusal.
- Not filled: business photos (the browser pane cannot upload files), and WhatsApp, Instagram and
  TikTok, since a made-up number or handle could belong to someone real.
- Left on staging, labeled «Prueba»: the two businesses (the soda's two offer versions and its
  pending access) and the souvenir. Spec 028's staging check uses the soda.

## Paid eval log

No prompt, agent, model or eval input changes in this spec, so the eval jobs run on the fake model.
Cost: USD 0.
