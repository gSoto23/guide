# 0015. Remove the copilot, Explore, the inbox, extras payments and PMS integrations

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Founder (with the partners' decisions of 2026-12-07)
- **Supersedes:** parts of [ADR-0003](0003-phased-channel-integration-strategy.md) and
  [ADR-0005](0005-llm-provider-and-agent-design.md), listed below
- **Related:** [ADR-0007 amendment](0007-tilopay-initial-payment-provider.md) ·
  [UI integration plan §6](../../plans/commission-network-ui-integration.md) ·
  [Architecture overview](../overview.md) · [Security](../security.md#4-controls)

## Context and problem statement

On 2026-12-07 the partners changed how Guidesk earns money: commissions from a curated network of
local businesses ("Guidesk Benefits"), with the guest guide as the free or cheap hook. On
2026-12-08 the founder closed the decisions that follow from it. Several built features no longer
fit:

- the host's reply **copilot** (spec 006), which drafted answers for booking-platform chats;
- **Explore** (spec 009): Viator and Civitatis experiences in the guide, with affiliate links;
- the **conversation inbox** (spec 006): drafts, «Respondo yo», taking a conversation over,
  presence, per-topic autonomy and the quiet-hours digest;
- **extras payments** (spec 013) and their 10/7/5 % platform fees;
- **PMS integrations** (spec 002): read-only import from Beds24 and Hostex, and the partner-program
  plan;
- **property duplicate** (spec 002);
- the **«Contenido compartido» page** (spec 003).

The repo's rule is that no code stays that nothing uses. Each feature needs one decision: what
goes, what replaces it, and what stays.

## Decision drivers

- Focus the product and the pilot on the network.
- No unused code, data, routes, secrets or docs left behind.
- Human contact between host and guest stays on the booking platform.
- Keep what still serves the new product: the guide, the chat that answers from it, extras
  requests, shared blocks, iCal and the payments port.

## Considered options

1. **Remove each feature end to end** in one spec.
2. **Hide the features behind flags** and keep the code.
3. **Keep the features** next to the network.

## Decision outcome

Chosen option: **(1)**. Spec 025 deletes each feature end to end: source, tests, fixtures, i18n
keys, routes, budget and Lighthouse entries, env vars, SST secrets, infra, workspace dependencies
and doc mentions. One migration drops the removed tables, columns, enums and RLS policies.
Applied migrations are never edited. Staging data is synthetic, and the founder allowed the drops
there; production is not live. Removed routes with a successor redirect, each with an end date.

### What goes, and what replaces it

| Removed | Replaced by |
|---|---|
| Copilot (portal, code and data) | Nothing. Human contact stays on the booking platform |
| Conversation inbox, drafts, «Respondo yo», take-over, presence, per-topic autonomy, quiet-hours digest | H9 «Preguntas sin respuesta»: the questions the chat could not answer, with web push alerts. The host answers by adding the answer to a guide block |
| Explore (Viator, Civitatis), its worker jobs, partner key and image origins | Guidesk Benefits (G4–G6, G9). Host recommendations become guide blocks |
| Extras payments, refunds, host payout onboarding, the 10/7/5 % fees | Extras stay as requests: the guest asks by WhatsApp or email from the guide, and the host approves or rejects in H10. `PaymentPort` stays and is reshaped for plan billing in spec 034 (ADR-0007 amendment) |
| PMS integrations (import, refresh, connections, partner programs) | iCal import (kept), the H4 Excel template, «Leer el anuncio» in the builder's AI help, and a new iCal export |
| Property duplicate | The H4 template and shared blocks |
| «Contenido compartido» page | A per-block «Compartir con otras propiedades» choice in the builder (Q3, spec 032), on today's shared blocks |

### What stays

- **The guest chat, answering only from the published guide**, with classification, the
  deterministic policy, the output checks, traces, the budgets and the eval gate.
- When the chat cannot answer, or the plan's cap is reached, the guest gets a holding reply that
  names the booking channel («Abrir Airbnb»), and the question goes to H9.
- Mandatory escalations (emergencies) still show the emergency card and alert the host's contacts.
- Web push, the extras catalog and requests, shared blocks, iCal import and the payments port.

### Parts of ADR-0003 this supersedes

- **MVP:** the reply copilot for OTA chats; the read-only PMS property import, including the
  amendment of 2026-11-14; and applying to the PMS partner programs on day 1.
- **Phase 2:** PMS adapters, the agent replying inside the OTA thread, and continuous listing and
  reservation sync.
- **Phase 3:** the Channex white-label pilot and the Hospitable referral option.
- **Ports:** the plan for `ChannelPort` and `PropertySourcePort` adapters for PMSs and white-label
  providers.

**Still in force:** option D (the guide with its own chat; the host sends the link through the
booking platform's scheduled messages; stay windows from iCal), and the exclusion of options A and
E (no direct OTA access, no scraping or other unofficial methods). Guests still talk to Guidesk only
inside the guide. The new `wa.me` links open the guest's own WhatsApp to write to a host or a
business; Guidesk never sends or reads those messages.

### Parts of ADR-0005 this supersedes

- **Agent runtime, step 1:** normalizing messages from any channel through `ChannelPort`. The chat
  has one channel: the guide.
- **Step 3:** the host's autonomy settings and the `draft` outcome. There is no per-topic autonomy
  and no draft. The policy decides between answering and handing off (the holding reply with the
  booking channel, the question in H9, and an alert for mandatory escalations).
- **Step 4:** the planned tools `get_stay_context`, `list_services`, `create_service_request` and
  `escalate_to_host`. None was built (spec 005 has no tools). Extras requests are made by the guest
  in G7, and hand-off is the policy's job. A future tool needs its own spec.
- **Step 5:** the output check "disclosure present on offers", and the eval category "offers and
  disclosure". Explore's offers are gone, and the founder removed the disclosure rule on 2026-12-08
  (constitution 2.0.0).
- **Step 6:** "deliver or draft" becomes "deliver or hand off". Traces stay.
- **Context:** the agent no longer "suggests services".

**Still in force:** the provider and model, effort per route, the knowledge strategy (full context
now, staged hybrid later), structured classification, the deterministic policy engine ("the LLM
proposes, code decides"), the other output checks, sensitive values never in prompts, guest text
only as user content, the eval gate and the cost model.

### Other ADRs

- [ADR-0006](0006-web-first-pwa-no-native-apps.md): its mentions of the inbox and of guest
  conversations through PMSs no longer apply. The rest stands.
- [ADR-0007](0007-tilopay-initial-payment-provider.md): amended on 2026-12-08 for plan billing.

### Consequences

- Good: a smaller product, codebase and attack surface: no partner keys, no PMS credentials, no
  card checkout for guests, no affiliate redirects.
- Good: bundles and budgets shrink, and the network's pages take the freed places.
- Bad: hosts lose drafts for booking-platform chats and the in-portal conversation view.
- Bad: no tours from Viator or Civitatis until a network business offers them.
- Bad: managers with a PMS add properties by template or one by one.

### Confirmation

Spec 025 is done when knip, lint, typecheck and tests are green, the removed routes' budget
entries are gone, the deleted code is no longer in the repo, and staging runs without the removed
features.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| Remove end to end | No unused code; smaller surface; clear product | Work up front; features lost |
| Hide behind flags | Quick to bring back | Unused code against the repo's rule; still maintained and patched |
| Keep them | Nothing to remove | Splits focus; confuses hosts; keeps partner keys, credentials and a card checkout in scope |

---

*Change log:*
- 2026-12-08: first version, for the commission network.
