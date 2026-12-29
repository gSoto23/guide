# Architecture Decision Records

We record significant architecture and product-technical decisions as ADRs, using the
[MADR](https://adr.github.io/madr/) format. See
[ADR-0001](0001-record-architecture-decisions.md).

| ADR | Title | Status | Date |
|---|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted | 2026-11-13 |
| [0002](0002-spec-driven-development-with-spec-kit.md) | Spec-Driven Development with GitHub Spec Kit | Accepted | 2026-11-13 |
| [0003](0003-phased-channel-integration-strategy.md) | Phased channel integration strategy | Accepted, partly superseded by ADR-0015 | 2026-11-13 |
| [0004](0004-typescript-monorepo-stack.md) | TypeScript monorepo technology stack | Accepted | 2026-11-13 |
| [0005](0005-llm-provider-and-agent-design.md) | LLM provider and agent design | Accepted, partly superseded by ADR-0015 | 2026-11-13 |
| [0006](0006-web-first-pwa-no-native-apps.md) | Web-first delivery: PWAs instead of native apps | Accepted | 2026-11-13 |
| [0007](0007-tilopay-initial-payment-provider.md) | Tilopay as the initial payment provider | Accepted, amended 2026-12-08 (plan billing) | 2026-11-14 |
| [0008](0008-authentication-better-auth.md) | Authentication with Better Auth, tenancy in the domain | Accepted | 2026-11-14 |
| [0009](0009-mvp-hosting-and-transactional-email.md) | AWS hosting and transactional email for the MVP | Accepted | 2026-11-14 |
| [0010](0010-guest-guide-server-rendered-without-client-framework.md) | Guest guide rendered on the server without a client framework | Accepted | 2026-11-17 |
| [0011](0011-google-maps-recorded-third-party-exception.md) | Google Maps as a recorded third-party exception | Accepted | 2026-12-08 |
| [0012](0012-commission-ledger-and-statements.md) | Commission ledger and monthly statements | Accepted | 2026-12-08 |
| [0013](0013-provider-panel-browser-page-with-offline-queue.md) | Provider panel as a browser page with an offline purchase queue | Accepted | 2026-12-08 |
| [0014](0014-benefits-code-format-and-rate-limits.md) | Benefits code: format, entropy and rate limits | Accepted, amended 2026-12-09, 2026-12-21 and 2026-12-27 | 2026-12-08 |
| [0015](0015-remove-copilot-explore-and-inbox.md) | Remove the copilot, Explore, the inbox, extras payments and PMS integrations | Accepted | 2026-12-08 |
| [0016](0016-house-link-opens-with-the-airbnb-code.md) | The house link opens a stay's guide with the Airbnb confirmation code | Accepted, amended 2026-12-27 (ADR-0017) | 2026-12-21 |
| [0017](0017-two-access-windows-on-a-stay-link.md) | Two access windows on one stay link: the guide and Benefits | Accepted | 2026-12-27 |
| [0018](0018-staff-support-access.md) | Guidesk staff enter a host's account for support, without prior consent | Accepted | 2026-12-28 |

**Statuses:**

- `Proposed`: written, waiting for founder approval.
- `Accepted`: approved.
- `Superseded by ADR-XXXX`: replaced by a later decision.
- `Accepted, partly superseded by ADR-XXXX`: a later decision replaces some parts; a dated note at
  the top of the ADR lists which.
- `Accepted, amended YYYY-MM-DD`: changed in place, with a dated amendment section.
- `Deprecated`: no longer applies.

## Template

Copy this into `NNNN-short-title.md`:

```markdown
# NNNN. Title

- **Status:** Proposed
- **Date:** YYYY-MM-DD
- **Deciders:** Founder
- **Related:** links to specs, research, other ADRs

## Context and problem statement

## Decision drivers

## Considered options

## Decision outcome

Chosen option: "...", because ...

### Consequences

- Good: ...
- Bad: ...

### Confirmation

How we will verify the decision is implemented and still holds.

## Pros and cons of the options
```

---

*Change log:*
- 2026-12-08: updated for the commission network (ADRs 0011 to 0015; 0003 and 0005 partly
  superseded; 0007 amended).
