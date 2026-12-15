# Quickstart: checking UX V2b, part 1 (036a)

Run from the repo root with the local test database (never the shared one).

1. Fast gates: `pnpm typecheck`, `pnpm lint`, `pnpm knip`, prettier on the branch's files, and the
   `packages/i18n` tests (the catalogs change).
2. Unit tests for the changed areas: `packages/domain` (`auth/device`), `apps/portal` (calendar
   helpers, settings sections, the device label, start options, security, step-up).
3. Build the portal and run `pnpm bundle:check` in `apps/portal`.
4. e2e: `calendar` (new), `layout-sweep`, `settings`, `settings-us3`, `settings-us4`,
   `us2-security`, `step-up`, `admin-access`, `house-data`, `house-data-errors`, `photos`,
   `guide-us1-draft`, `guide-steps-documents`, `desktop-layout`, `requests-channel-settings`,
   `analytics`, `admin-businesses`, and the specs that open a settings section by its address
   (`plan-us1`, `plan-us4`, `us3-invitations`, `us4-switching`, `chat-us4`, `a11y`,
   `guide-us2-locked`).

Expected results, by the spec:

- /calendar at 1280 and 1440 px shows all days with no sideways scroll; the ‹ › buttons don't move
  between «Mayo» and «Septiembre» (SC-001, SC-002).
- At 390 px /calendar opens at today and lists only arrivals and departures; «Filtros» opens the
  sheet (SC-003).
- /settings is a short list; each section opens its page; «Guardar» stays in view on «Datos» and
  «Asistente» (SC-004).
- The layout sweep passes at 390, 1280 and 1440 px, including /properties/new and the admin
  business form (SC-007).
