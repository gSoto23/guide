# Feature Specification: Simplification (remove what the commission network drops)

**Feature Branch**: `025-simplification`

**Created**: 2026-12-08

**Status**: Draft

**Input**: Implementation plan step n1 ([commission-network-implementation.md](../../docs/plans/commission-network-implementation.md)
§4, §5 "025 Simplification" and §5.1; UI plan
[§6](../../docs/plans/commission-network-ui-integration.md#6-ui-removals-and-their-effect)). On
2026-12-07/08 the partners and the founder pivoted Guidesk to a commission network of local
businesses and removed these features: the host copilot; Explore (Viator and Civitatis); the
conversation inbox with «Respondo yo», per-topic autonomy, drafts and quiet hours; extras payments
and the 10/7/5 % platform fees; PMS integrations; property duplicate; and the «Contenido
compartido» page. The founder's rule is that the repository keeps no code that nothing uses.

## Clarifications

### Session 2026-12-08

Answered by the implementer with the recommended option, under the founder's standing
authorization; the founder can change any of them.

- Q: Do quiet hours and the quiet-hours digest stay once autonomy and the inbox go? → A: No. They
  are removed with autonomy (UI plan §6: assistant settings keep tone, instructions, contacts and
  languages).
- Q: What happens to the per-property assistant overrides (tone, quiet hours, contacts per
  property)? → A: The page, the API and the stored overrides are removed; assistant settings are
  per workspace only (FR-009).
- Q: Is the agent role relabeled «Invitado» now or with the host portal v2? → A: Now, as the
  implementation plan §5.1 lists it under 025; the role value and its access stay (FR-010).
- Q: What happens to host-written messages already in guest chats? → A: They are deleted with the
  inbox data (staging data is synthetic), and members can no longer write into guest chats
  (FR-004).
- Q: Where does an unanswered question lead now that conversation pages are gone? → A: To the
  property's guide, where the host adds the answer; no interim screen is built (H9 in spec 032
  replaces it). Alerts for unanswered questions open the unanswered-questions list; hand-off
  alerts (emergency, complaint and the other escalations) open the property (FR-003, FR-008).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The guest chat hands off to the host on the booking platform (Priority: P1)

A guest asks the guide's chat something the guide does not cover, reports a broken appliance, or
asks for a refund. The chat no longer promises that the host "will reply here", because nobody
answers inside the guide any more. It tells the guest, in their language and the host's tone, to
write to the host through the booking platform's messages. Emergencies still show the emergency
card with the local number first. The question still reaches the host's unanswered-questions list
and alert, so the host can complete the guide.

**Why this priority**: After the inbox is removed, any "your host will reply here" message is a
broken promise to a guest in the middle of a stay. The chat is what guests use every day.

**Independent Test**: Ask the fixture guide's chat a question it cannot answer, a complaint and an
emergency. Each reply sends the guest to the booking platform (the emergency reply shows the
number first), none says the host will reply in the guide, and the unanswered question appears in
the host's list.

**Acceptance Scenarios**:

1. **Given** a guide without parking information, **When** a guest asks about parking, **Then** the
   chat says it cannot find it in the guide and asks the guest to write to the host through the
   booking platform's messages, and the question appears in the host's unanswered-questions list.
2. **Given** any guest message classified as an emergency, complaint, malfunction, money,
   reservation change or legal matter, **When** the chat replies, **Then** the reply sends the
   guest to the host on the booking platform (after the emergency number for emergencies) and
   never says the host will reply in the guide.
3. **Given** the workspace has used up its monthly AI replies, **When** a guest writes, **Then**
   the chat sends the guest to the host on the booking platform.
4. **Given** a question the guide answers, **When** a guest asks it, **Then** the chat answers from
   the guide, the same for every topic (there is no per-topic autonomy and no draft for the host
   to approve).
5. **Given** a host who had set quiet hours, **When** a guest writes at night, **Then** the reply
   carries no quiet-hours line and no quiet-hours digest is sent.

---

### User Story 2 - Hosts work in a portal without the removed features (Priority: P1)

A host signs in and works in a portal that no longer shows the inbox («Bandeja»), the copilot,
Explore settings, payout accounts, PMS integrations, property duplicate or the «Contenido
compartido» page. The menu and the phone bar show only what still exists, the host lands on a
working page, unanswered questions open a page that exists, and a bookmark to a removed page
takes the host to the nearest living page instead of an error. Team members with the agent role
are labeled «Invitado».

**Why this priority**: Pages that promise removed features confuse pilot hosts and partners, and
dead links make the portal look broken.

**Independent Test**: Sign in as a host at phone and desktop widths: no menu entry, settings card,
property tab or start option leads to a removed feature; each removed URL redirects to its
listed target; the team page shows «Invitado».

**Acceptance Scenarios**:

1. **Given** a signed-in host, **When** they open the portal, **Then** the menu has Solicitudes,
   Propiedades, Calendario, Analítica, Equipo and Ajustes (no Bandeja, no Contenido compartido),
   the phone bar keeps four columns with Más, and the landing page after sign-in is Propiedades.
2. **Given** a host on Ajustes, **When** they look at the settings cards, **Then** there is no
   Explore, Integraciones or Pagos (payout accounts) card.
3. **Given** a host creating a property, **When** they see the start options, **Then** there is
   no «Duplicar» and no PMS option; the property page has no duplicate action, no Explore card,
   no Conversaciones and no per-property assistant link.
4. **Given** a host on the extras requests or a stay, **When** they open a request, **Then** they
   see the request and can confirm, decline or cancel it, with no payment state, payment link,
   refund or paid total.
5. **Given** the unanswered-questions list in Analítica, **When** the host opens an item, **Then**
   it takes them to the property's guide so they can add the answer.
6. **Given** a bookmark to a removed page (the inbox, the copilot, a conversation, Explore
   settings, payouts, integrations, duplicate, the PMS start, a property's assistant or Explore
   tab, or Contenido compartido), **When** the host opens it, **Then** they are redirected to the
   target listed in FR-012.
7. **Given** the team page and the invitation form, **When** the host sees a member with the agent
   role, **Then** it is labeled «Invitado» in Spanish and "Guest" in English, with the same access
   as before.
8. **Given** the assistant settings, **When** the host opens them, **Then** they set tone,
   instructions, contacts and languages for the workspace, with no autonomy per topic, no quiet
   hours and no per-property override.
9. **Given** an alert about an unanswered question or a guest hand-off (email or push), **When** the
   host opens it, **Then** it opens a page that exists (the unanswered-questions list or the
   property).

---

### User Story 3 - Guests see the guide without Explore and without paying in the guide (Priority: P1)

A guest opens the guide. There is no «Cerca»/"Nearby" tab and no experience cards. Host
recommendations still show in their guide section. When the guest asks for an extra, the request
goes to the host and the guide shows its status (waiting, confirmed, declined, cancelled), with
no pay step, payment link or refund state. An old Explore link opens the guide's home.

**Why this priority**: Guests must never see a tour they can no longer book or a payment Guidesk
no longer takes.

**Independent Test**: Open the fixture guide at 390 px: the tab bar has no Nearby tab, a
recommendation item shows in its section, an extra request ends in a status with no payment step,
and `/explore` redirects to the guide home.

**Acceptance Scenarios**:

1. **Given** a guide with host recommendations, **When** a guest opens it, **Then** the
   recommendations show in their section and there is no Nearby tab.
2. **Given** a guide with extras, **When** a guest asks for one, **Then** the request is saved as
   waiting (or confirmed, if the host pre-approved it) and the guest sees its status without any
   payment step.
3. **Given** an old link to the guide's Explore page or an experience, **When** a guest opens it,
   **Then** they are redirected to the guide's home.

---

### User Story 4 - The removed features leave nothing behind (Priority: P2)

The founder and the auditor can check that each removed feature is gone end to end: its code,
tests, fixtures, texts, routes, settings, scheduled jobs, budget entries and stored data. Staging
keeps running for hosts, guests and the demo workspace after the change.

**Why this priority**: The founder's rule is that the repository holds no code that nothing uses;
leftovers slow every later spec and widen the attack surface.

**Independent Test**: The unused-code gate, lint, typecheck, unit and integration tests pass; a
search for each removed feature's names finds nothing outside history (old specs, migrations,
change logs); staging deploys, migrates and passes the smoke test; the demo seed runs.

**Acceptance Scenarios**:

1. **Given** the merged change, **When** CI runs, **Then** the unused-code gate, lint, typecheck,
   tests and the budgets pass, and the removed routes are absent from the budget and Lighthouse
   lists.
2. **Given** staging with synthetic data from the removed features, **When** the migration runs,
   **Then** their tables, columns, values and policies are gone and the remaining data is valid.
3. **Given** staging after the deploy, **When** the background jobs start, **Then** no scheduled
   job of a removed feature runs.
4. **Given** the demo seed, **When** it runs for a new demo workspace, **Then** it creates no
   Explore, payment, draft or copilot data and the demo guide works.

### Edge Cases

- A conversation a host had taken over: after the change the guest's next message is answered by
  the chat like any other; the takeover state no longer exists.
- Guest chat history with host-written messages: those messages are removed with the rest of the
  inbox data (staging data is synthetic), so the guest sees only their messages and the chat's
  replies.
- An extra request that was confirmed and waiting for payment, or paid: it keeps its request
  status (confirmed), and its payment records are removed.
- A property created by duplicating another, or imported from a PMS: it stays as a normal
  property; only the link to its origin and the PMS connection are removed. Stays imported from a
  PMS remain as stays.
- Scheduled background work of removed features that is already queued is discarded, not run.
- Security history that names removed events stays readable in the security log and the account
  export.
- A redirect's end date passes: the redirect is removed in a later change, and a check fails until
  it is (see FR-013).

## Requirements *(mandatory)*

### Functional Requirements

**Guest chat (one mode)**

- **FR-001**: The chat MUST answer only from the property's guide, the same way for every topic.
  Per-topic autonomy, drafts for the host, quiet hours and the quiet-hours digest MUST be removed.
- **FR-002**: When the chat cannot answer, must escalate (emergency, malfunction, complaint, money,
  reservation change, legal), is out of replies, or is unavailable, its reply MUST send the guest
  to the host through the booking platform's messages and MUST NOT say the host will reply in the
  guide. Emergencies MUST keep the emergency card with the local number first.
- **FR-003**: Questions the chat could not answer MUST still be recorded for the host's
  unanswered-questions list, and the host's alerts (email and push) MUST still be sent and MUST
  open a page that exists.
- **FR-004**: The host take-over («Respondo yo»), host replies inside the guide chat and host
  messages in the guest's chat MUST be removed.

**Host portal**

- **FR-005**: The inbox, the copilot, the conversation pages, Explore settings (workspace and
  property), payout accounts, PMS integrations and the PMS start option, property duplicate,
  the per-property assistant page and the «Contenido compartido» pages MUST be removed, with every
  menu entry, settings card, property link and start option that leads to them.
- **FR-006**: The host menu MUST list Solicitudes, Propiedades, Calendario, Analítica, Equipo and
  Ajustes; the phone bar MUST keep four columns (Solicitudes, Propiedades, Calendario, Más); the
  page after sign-in MUST be Propiedades.
- **FR-007**: Extras requests and stays MUST show requests without payment: no payment state,
  payment link, refund or paid total. The public plans MUST NOT show platform fees.
- **FR-008**: The unanswered-questions list MUST link each question to its property's guide.
- **FR-009**: Assistant settings MUST keep tone, instructions, contacts and languages for the
  workspace only, plus the assistant test.
- **FR-010**: The agent role MUST be labeled «Invitado» (Spanish) and "Guest" (English) wherever
  roles show; its access does not change.

**Guest guide**

- **FR-011**: The guide MUST NOT show the Nearby tab, experiences or any payment step; extras
  requests MUST show their request status only. Host recommendations MUST keep showing in their
  section.

**Redirects**

- **FR-012**: Removed routes MUST redirect, permanently-for-now, to their nearest living page:

  | Removed | Target |
  |---|---|
  | `/inbox`, `/inbox/copilot` | `/properties` (until H2 Inicio, spec 032) |
  | `/properties/{id}/conversations` and `/properties/{id}/conversations/{conversationId}` | `/properties/{id}` |
  | `/properties/{id}/explore`, `/properties/{id}/assistant` | `/properties/{id}` |
  | `/settings/explore`, `/settings/payouts`, `/settings/integrations` | `/settings` |
  | `/properties/new/duplicate`, `/properties/new/pms` | `/properties/new` |
  | `/shared-content`, `/shared-content/{blockId}` | `/properties` |
  | Guide `/explore` and `/explore/{ref}` | The guide's home (until Benefits, spec 028) |

- **FR-013**: Each redirect MUST carry an end date (2027-03-08, 90 days), and an automated check
  MUST fail once a redirect is past its end date, so it is removed.

**Removal and data**

- **FR-014**: Each removed feature MUST be deleted end to end: code, contracts, tests, fixtures,
  mocks, texts in both languages, routes, scheduled jobs, settings and environment variables,
  infrastructure entries, budget and Lighthouse entries, evals and CLI options. Its mentions in
  living docs MUST be removed or marked as removed.
- **FR-015**: One forward migration MUST drop the removed features' tables, columns, allowed
  values, policies, grants and triggers, after mapping any remaining rows to values that still
  exist. Applied migrations MUST NOT be edited.
- **FR-016**: Scheduled and queued background work of the removed features MUST be removed so it
  never runs again.
- **FR-017**: The payments port, its factory and the simulated adapter MUST stay for plan billing
  (spec 034), trimmed to what plan billing needs; the shared-blocks data and API MUST stay for the
  per-block sharing of spec 032; web push and iCal import MUST stay.
- **FR-018**: The demo seed MUST stop creating data for removed features and MUST still produce a
  working demo workspace.
- **FR-019**: The security log and the account export MUST still show security events recorded
  before the change, including event types that no longer occur.

### Key Entities

- **Guest conversation**: the guest's chat with the property's assistant. Loses the take-over,
  done and presence states and host-written messages.
- **Agent trace**: the record of each chat decision. Loses the autonomy and draft fields and the
  copilot link; keeps what the unanswered-questions list reads.
- **Assistant settings**: tone, instructions, contacts and languages per workspace. Loses autonomy,
  quiet hours and per-property overrides.
- **Extra request**: keeps its request statuses; loses its payment order, refunds and payment
  events.
- **Property**: loses its PMS connection fields and its duplicate origin.
- **Removed outright**: copilot runs, drafts, presence, suggestion dismissals, the seven Explore
  tables, payout accounts, payment orders, refunds and events, the workspace platform fee, and PMS
  connections.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 0 guest-facing chat replies say the host will reply in the guide (checked over every
  hand-off reason in both languages and both tones).
- **SC-002**: 0 links, menu entries or notifications in the portal, the guide or the emails lead to
  a removed page; each of the 14 removed route patterns redirects to its target.
- **SC-003**: A search for the removed features' identifiers (copilot, explore, experience,
  viator, civitatis, inbox, takeover, autonomy, quiet hours, payout, refund, platform fee, PMS,
  Beds24, Hostex, duplicate property, shared-content) finds them only in history: old specs,
  applied migrations, change logs and documents marked as removed.
- **SC-004**: The unused-code gate, lint, typecheck, unit and integration tests, and the portal and
  guide budgets pass; the portal's first-load JavaScript on every remaining route is the same or
  smaller than before.
- **SC-005**: Staging deploys and migrates, and a smoke test passes: a host signs in, sees
  Propiedades, opens a property and its guide; a guest opens the demo guide, asks the chat a
  question it cannot answer and gets the hand-off, and asks for an extra without a payment step.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **I (information disclosure)**: Encrypted PMS credentials and gateway payout data left in the
  database after the features that used them are gone.
- **T (tampering)**: A leftover endpoint of a removed feature (payment webhook, simulated provider,
  takeover) still accepts requests.
- **S (spoofing)**: A redirect built from user input becomes an open redirect.
- **I**: Removing a prompt rule or a policy check changes what the chat may reveal (access codes,
  other data).
- **R (repudiation)**: Deleting event types makes old security history unreadable.

### Controls Applied

- **SEC-01 / SEC-08 (link types, agent safety)**: The chat keeps the access-code pointer reply and
  the prompt-injection defenses; only the copilot and Explore rules leave the prompt.
- **SEC-06 (field-level encryption)**: PMS credentials and their encrypted values are deleted with
  their table.
- **SEC-11 (web hardening)**: Redirects have fixed same-origin targets; the guide CSP drops the
  experience image hosts.
- **SEC-14 (tenant isolation)**: Dropped tables take their policies with them; remaining tables
  keep forced row-level security, checked by the RLS lint.
- **SEC-16 (audit log)**: Historical security event types stay readable.
- **SEC-13 (integration security, retired)** and **SEC-21 (payments, amended)**: the PMS and
  Viator integrations and the extras checkout they covered are removed.
- **Reduced surface**: The payment webhook, simulated provider, PMS, Explore, inbox and copilot
  endpoints are removed, not hidden.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given the removed payment webhook, simulated provider, PMS, Explore, inbox,
  conversation and copilot endpoints, when anyone calls them, then the API answers 404.
- **AC-SEC-002**: Given a redirect from a removed route, when the request carries a `next`, `to`
  or similar parameter with another host, then the redirect still goes only to its fixed target
  on the same origin.
- **AC-SEC-003**: Given a guest asking the chat for the access code or Wi-Fi password, when it
  replies, then it still points to the guide section and never includes the code.
- **AC-SEC-004**: Given the migration has run, when the database is inspected, then no PMS
  credential ciphertext or payout account row remains.

### Official Channels and Optional Guide

- Not affected: Guidesk keeps reading calendars through iCal only (the PMS partner APIs go), and
  the guide stays optional. The chat now sends guests to the booking platform's own messages.

## Assumptions

- Staging data is synthetic, and the founder allowed dropping the removed features' data in
  staging (2026-12-08). Production is not deployed.
- The interim targets (Propiedades as the landing page, the guide home for old Explore links)
  last until H2 Inicio (spec 032) and Benefits (spec 028), which change the redirects.
- Pages the UI plan removes later stay in this spec: `/settings/workspace`, `/properties/new/listing`,
  the guide's uploads page, `/share/poster`, the per-property analytics page, the Apple Maps link
  and the Equipo entry move or go in specs 026, 032 and the printed-material track.
- The guide chat keeps its current name and look; the chat sheet (G3) and naming the booking
  channel come with spec 026.
- The founder removes the `ViatorApiKey` stage secret and the GitHub variables of removed features
  outside the repository (listed in the plan).
