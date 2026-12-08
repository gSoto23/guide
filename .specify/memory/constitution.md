<!--
Sync Impact Report
- Version change: 1.1.1 → 2.0.0 (MAJOR: Principle II redefined, a rule removed)
- Context: on 2026-12-07/08 the partners pivoted Guidesk to a commission network of local
  businesses (Guidesk Benefits). The founder decided the amendments below on 2026-12-08.
- Modified principles:
  - Preamble: Guidesk is a property guidebook paid for by commissions from a curated network of
    local businesses. It no longer answers on the platforms' chats or sells services in the guide.
  - II. Platform Compliance by Design → II. Official Channels and an Optional Guide (redefined).
    The PC-xx constraints in docs/research/platform-policies.md stop being product requirements;
    their risk to the host's listing stays recorded as a risk. Kept: official channels only (iCal
    today), and the guide stays optional with property access never depending on it.
  - II: the disclosure rule ("any financial benefit … MUST be disclosed to the guest") is removed.
  - III. Guest Trust and Human-in-the-Loop AI: the agent answers only from the guide; per-topic
    autonomy, the copilot and the inbox are gone; unknown questions reach the unanswered-questions
    view.
  - IV. Channel-Agnostic Core: the core is independent of the iCal, maps, messaging, payment and
    electronic-invoicing providers.
  - VI. Security and Privacy by Default: money rules (integer colones, basis points, append-only
    ledgers), payout details as restricted data, the admin audit log, provider and staff roles.
  - VII. Simplicity and Solo Maintainability: adds "No unused code" with the CI unused-code gate.
  - VIII. Observability and Accountability: "traceable from the host's inbox" → "traceable from
    the unanswered-questions view and the admin logs"; network business events added.
- Added sections: Additional Constraints → Recorded third-party exceptions (Google Maps, WhatsApp,
  Uber, their logos), each backed by ADR-0011.
- Removed sections: none (the disclosure rule is removed from Principle II).
- Templates: .specify/templates/overrides/spec-template.md (Platform Policies section replaced by
  Official Channels and Optional Guide) and plan-template.md (Constitution Check row II) synced in
  the same pull request.
- Docs: docs/research/platform-policies.md marked as risk background, not requirements.
- Follow-up TODOs: none.

Previous: 1.1.0 → 1.1.1 (PATCH: Spec Kit 1.4.1 skills, template overrides).
Previous: 1.0.0 → 1.1.0 (MINOR: Principle VI expanded, performance budgets).
Previous: (none) → 1.0.0, ratified 2026-11-13 during Phase 0 (Discovery & Planning).
-->

# Guidesk Constitution

Guidesk is a digital property guidebook for short-term rental hosts and property managers, paid
for by commissions from a curated network of local businesses (Guidesk Benefits). Guests get the
house's information, a chat that answers from the guide, and discounts and points at the network's
businesses. Businesses pay Guidesk a commission on every registered purchase, and Guidesk pays the
host a share. This constitution defines the non-negotiable rules for how Guidesk is specified,
built, and operated. It supersedes any conflicting practice.

## Core Principles

### I. Spec-First Development

- Every feature MUST start as a specification in `specs/NNN-<feature>/spec.md` created with
  the Spec Kit workflow (`/speckit-specify` → `/speckit-clarify` → `/speckit-plan` →
  `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`).
- Specs describe **what** and **why** (user value, acceptance criteria, edge cases). Plans
  describe **how**. No implementation detail belongs in a spec.
- Code without a merged spec, plan, and task list MUST NOT be merged, except for chores
  (dependency bumps, typo fixes, tooling) and hotfixes that are back-filled within 48 hours.
- Ambiguity is resolved in the spec (marked `[NEEDS CLARIFICATION]` until answered), never
  guessed in code.

**Rationale:** Guidesk is built by one developer working with AI coding agents. Precise specs
are the only reliable way to get correct, reviewable output from agents.

### II. Official Channels and an Optional Guide

- Guidesk MUST integrate with rental platforms only through official, documented channels. Today
  that is the iCal calendar feed, read for import and published for export. Scraping, browser
  automation, credential sharing, and email-reply workarounds are prohibited.
- Using the guide MUST be optional for the guest. Access to the property MUST NOT depend on any
  purchase, registration, or third-party app.
- Platform policies are not product requirements. Guidesk does not act inside the rental
  platforms, so the `PC-xx` notes in `docs/research/platform-policies.md` are background on the
  risk to the host's listing. A spec that touches what the host shares with guests on a platform
  lists that risk; it does not add a requirement for it.

**Rationale:** Since 2026-12-08 Guidesk only reads and exports calendars. Official channels keep
the host's account safe, and an optional guide keeps the stay working when the guide does not.

### III. Guest Trust and Human-in-the-Loop AI

- The guest chat MUST answer only from the property's guide. When it does not know, it MUST say
  so, send the guest to the host on the booking platform, and record the question in the
  unanswered-questions view for the host. It MUST NOT invent facts, prices, availability, or
  policies.
- Emergencies, safety issues, complaints, damage, refunds, and legal or payment disputes MUST
  always send the guest to a human (the host, or emergency services through the guide's
  emergency card).
- Guest messages are untrusted input. Prompt-injection defenses MUST protect sensitive data
  (access codes, Wi-Fi, other guests' data, host data, business data) and operator instructions.
- Every reply the chat sends MUST be logged with the guide content, tools, and checks that
  produced it, so it can be audited and explained to the host.
- AI help for building the guide (interview, drafts, listing import) MUST keep the host in
  control: drafts are reviewed before they are published.

**Rationale:** A wrong access code or an invented promise costs a host a review. The chat earns
trust by staying inside what the host wrote.

### IV. Channel-Agnostic Core, Adapter-Based Integrations

- The domain core (properties, guides, stays, benefits, purchases, points, statements,
  earnings) MUST NOT depend on any specific calendar, maps, messaging, payment, or
  electronic-invoicing provider.
- Every external system is accessed through a port (interface) with one adapter per provider
  (Ports & Adapters). Replacing a provider MUST NOT require changes to domain logic.
- Each adapter MUST ship with contract tests against recorded fixtures and a documented
  mapping of the provider's data to Guidesk's canonical model.

**Rationale:** The gateway, the invoicing provider and the zones will change as the network
grows. Adapters keep that change contained.

### V. Test-First and Eval-Driven Quality

- Domain logic is developed test-first: write a failing test, implement, refactor. Money math
  (commissions, points, rounding, business days) MUST have unit tests for its edge cases.
- Required test layers: unit tests (domain), contract tests (adapters), integration tests
  (API + database, with row-level security on, per role and tenant), and end-to-end tests for
  the critical flows defined in each spec.
- Changes to prompts, agent tools, models, or model settings MUST pass the agent evaluation
  suite (golden conversations covering accuracy, escalation, language, and injection
  resistance) before merge. Eval regressions block the merge.
- CI MUST run lint, type-check, tests, and evals on every pull request.

**Rationale:** Agent behavior is probabilistic, and money errors are costly. Tests and evals
are the only objective way to know whether a change made things better or worse.

### VI. Security and Privacy by Default

- Strict multi-tenant isolation: every tenant-owned row carries its tenant key (`workspace_id`
  for hosts, the business for providers), and access is enforced in the application layer and by
  database row-level security.
- Integration credentials and tokens MUST be encrypted at rest and never logged. Apply least
  privilege to every credential and service account.
- Collect the minimum data needed; define retention per data class; support data export and
  deletion requests (GDPR, CCPA, and applicable LATAM data-protection laws). A business never
  sees the guest's name or the guide link.
- Sensitive property data (access codes, Wi-Fi, alarm codes) MUST NOT be publicly reachable.
  It is only revealed to verified guests within their stay window, through the stay link.
- Restricted data (access codes, integration credentials, host payout details) MUST use
  field-level encryption with keys held outside the database. It MUST NOT reach logs, LLM
  prompts, analytics, or embeddings.
- Money is stored as integers in colones and percentages as integers in basis points. Balances
  come from append-only ledger entries, and every purchase keeps a snapshot of the offer it used.
- Every write by Guidesk staff MUST be recorded in the admin audit log (who, what, when, before
  and after).
- Account takeover is treated as the top threat: one manager account can expose many homes, and
  one staff account can move money. Multi-factor authentication or passkeys and step-up
  re-authentication protect sensitive actions.
- Every spec that touches authentication, restricted data, money, agent tools, integrations, or
  file uploads MUST include a **Security considerations** section. It lists the threats
  (STRIDE), the controls applied (`SEC-xx` in `docs/architecture/security.md`), and abuse cases
  written as acceptance criteria.
- No secrets in the repository. Dependencies are scanned in CI.

**Rationale:** Guidesk holds the keys to other people's homes, literally and digitally, and now
moves money between businesses and hosts.

### VII. Simplicity and Solo Maintainability

- Prefer managed services, boring technology, and a single language (TypeScript) across the
  stack. Every new runtime, datastore, or vendor needs an ADR.
- YAGNI: build what the current phase of the roadmap needs. Any complexity beyond the simplest
  viable design MUST be justified in the plan's Complexity Tracking section.
- No unused code: the repository holds no code, test, fixture, i18n key, route, env var, infra
  resource, or dependency that nothing uses. A change that replaces something MUST delete the old
  version in the same pull request. Feature flags exist only while a feature is incomplete on
  `main`. The CI unused-code gate MUST pass, and every ignore entry carries a written reason.
- Architecture decisions are recorded as ADRs in `docs/architecture/adr/`.

**Rationale:** The bottleneck is one person's time and attention. Dead code costs reading time
and hides real bugs.

### VIII. Observability and Accountability

- Structured logs, traces (OpenTelemetry), and error tracking are required for every service
  and background job.
- Every agent decision (answer, escalation, tool calls, model and cost) MUST be traceable from
  the unanswered-questions view and the admin logs to the underlying logs.
- Business metrics (guide opens per stay, questions answered, purchases per stay, network sales,
  guest savings, statement collection) are first-class and defined in the PRD. Network events
  (code validated, purchase registered, points earned and redeemed, booking created and answered,
  statement sent and paid, payout made) are logged as business events.

### IX. International from Day One

- All guest-facing, host-facing, provider-facing, and staff-facing text is localized. Spanish
  and English are required from the first release; the chat replies in the guest's language.
- Money, dates, time zones, and units MUST be handled per locale and per property time zone.
  No hard-coded currency or locale.

## Additional Constraints

- **Documentation language:** English for all repository documentation, specs, ADRs, code,
  and commit messages.
- **Technology baseline:** defined in ADR-0004 and ADR-0005. Changes need a superseding ADR.
- **Accessibility:** every surface (guest guide, host portal, provider panel, admin portal,
  public pages) MUST meet WCAG 2.2 AA.
- **Performance:** the guest guide MUST stay usable on mid-range mobile devices over slow 3G.
  Budgets are defined in `docs/architecture/performance.md` (defaults at p75 on 4G: LCP ≤ 2.5 s,
  INP ≤ 200 ms, CLS ≤ 0.1). Every plan with UI or a hot path declares its budget, and CI
  enforces it.
- **Recorded third-party exceptions:** pages load no third-party code or content except these,
  each recorded in ADR-0011 with its scope:
  - Google Maps: the Embed iframe in the guide, and the Maps JavaScript API on the map-picker
    routes only, each with its own route-scoped Content Security Policy;
  - WhatsApp as `wa.me` links;
  - Uber as a deep link;
  - the WhatsApp and Uber logos as SVG files Guidesk hosts.
  A new exception needs its own ADR.

## Development Workflow

1. **Specify:** create or update the feature spec. Resolve every `[NEEDS CLARIFICATION]`.
2. **Plan:** produce `plan.md` (architecture, data model, contracts) and pass the
   Constitution Check gate, including the security considerations and the performance budget.
3. **Tasks:** generate `tasks.md`; tests are listed before implementation tasks.
4. **Implement:** small pull requests on short-lived branches (`NNN-feature-name`), using
   Conventional Commits.
5. **Review:** every pull request is reviewed, by an AI reviewer at minimum, against the spec,
   this constitution, and the checklists. CI must be green.
6. **Release:** trunk-based on `main`, with feature flags for incomplete work and automated
   deploys to staging. Production deploys follow the release checklist.

## Governance

- This constitution overrides other practices. Every plan includes a Constitution Check, and
  violations must be fixed or explicitly justified in Complexity Tracking.
- Amendments are made through a pull request that updates this file, the Sync Impact Report,
  and any affected templates or docs, with a version bump:
  - **MAJOR:** a principle is removed or redefined in an incompatible way.
  - **MINOR:** a principle or section is added or materially expanded.
  - **PATCH:** clarifications and wording fixes.
- Compliance is reviewed at the end of each roadmap phase.

**Version**: 2.0.0 | **Ratified**: 2026-11-13 | **Last Amended**: 2026-12-08
