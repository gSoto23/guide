# Guidesk Documentation

| Area | Document | What it answers |
|---|---|---|
| **Product** | [Vision](product/vision.md) | Why Guidesk exists, for whom, and how it is positioned: the guide as the hook and Guidesk Benefits as the business |
| | [Business model](product/business-model.md) | Lean Canvas, revenue streams (commissions first, plans per property second), the worked commission example, unit economics, go-to-market in La Fortuna, risks |
| | [Personas](product/personas.md) | Hosts, managers, guests, network businesses, souvenir shops, and the Guidesk team |
| | [PRD](product/prd.md) | Feature catalog (F01–F33, with retired IDs), page index (G, H, P, A, W), requirements, chat rules, NFRs, metrics |
| | [Roadmap](product/roadmap.md) | Phases 0–6 (specs 025–034) and the parallel track, the La Fortuna pilot, founder gates, business track, what is already built |
| **Research** | [Integrations](research/integrations.md) | How to reach the Airbnb, Booking.com, and Vrbo chats: options, costs, viability |
| | [Competitive landscape](research/competitive-landscape.md) | Competitors, gaps, threats |
| | [Monetization partners](research/monetization-partners.md) | Tours, insurance, payments |
| | [Platform policies](research/platform-policies.md) | OTA rules (PC-xx), kept as background on the risk to the host's listing; not product requirements since constitution 2.0.0 |
| **Architecture** | [Overview](architecture/overview.md) | C4 context and containers, flows, data model, repository layout |
| | [ADRs](architecture/adr/README.md) | Recorded decisions |
| | [Security](architecture/security.md) | Data classes, threat model (STRIDE), controls SEC-01 to SEC-21 |
| | [Performance](architecture/performance.md) | Targets and budgets, guide delivery, agent latency, load testing |
| **Design** | [UX index](ux/README.md) | Status of the UX docs, what is provisional, gaps found while designing |
| | [Principles and IA](ux/principles-and-ia.md) | Design principles, sitemaps, mobile navigation, what each role sees |
| | [User flows](ux/user-flows.md) | Nine end-to-end flows with key states |
| | [Screen inventory](ux/screens.md) | Every screen by surface, persona, and phase |
| | [Design system](ux/design-system.md) | Color tokens, typography, components, accessibility, i18n |
| | [Brand guide](brand/README.md) | Logo, palette, type, icons, imagery, and usage rules |
| | [Wireframes](ux/wireframes.html) | Low-fidelity mobile wireframes of 12 key screens |
| | [Commission network UI plan](plans/commission-network-ui-integration.md) | How the 39 pages of the commission-network redefinition fit today's design: shells, components, conflicts, build order (draft) |
| | [Commission network implementation plan](plans/commission-network-implementation.md) | How the redefinition gets built: phases, specs in order, data and security model, quality gates, the code audit, and the autonomy protocol |
| **Presentation** | [Project overview](presentation/project-overview.md) | Guidesk in plain language for investors, partners, and pilot hosts |
| | [Budget](presentation/budget.md) | Development and operating costs per scenario, with sources |
| | [Interactive presentation](presentation/interactive/index.html) | A 32-slide walkthrough to present the whole project: problem, product, the brand in the product, guided demos, architecture, business and fees, status, and the road to the demo and the pilot (Spanish and English) |
| **Process** | [Constitution](../.specify/memory/constitution.md) | Non-negotiable engineering principles (Spec Kit) |
| | [Open questions](open-questions.md) | Pending decisions (network questions from OQ-40), closed questions with their reason, legal and partner items, pilot assumptions |
| | [Pilot readiness](pilot-readiness.md) | Everything the founder must do before the first pilot guest |
| | [AWS operations](operations/aws.md) | AWS accounts, signing in with IAM Identity Center, stage secrets, deploying by hand, GitHub OIDC deploys, and the domain and DNS |
| | [Money operations](operations/money.md) | Statements, collections and host payouts by hand: the yearly holiday list, month close, the bank export and «Marcar como pagados» (spec 031) |
| | [Partner QA guide](qa/README.md) | A test guide in Spanish for the partners: every page, its data, a test plan by role, and how to give a partner a demo account |
| | [Partner outreach](partner-outreach.md) | Drafts of the questions for Tilopay, Beds24, Hostex, Viator, and Civitatis, and the SES production access request (Beds24, Hostex, Viator and Civitatis dropped with spec 025 on 2026-12-08) |
| | [Glossary](glossary.md) | Shared vocabulary, with the Spanish screen labels and the retired terms |

Feature specifications live in [`/specs`](../specs/), one folder per feature, created with
Spec Kit.

## How the documents relate

```mermaid
flowchart LR
    research["Research"] --> vision["Vision &<br/>business model"]
    vision --> prd["PRD<br/>(F01–F33)"]
    policies["Platform policies (PC-xx)<br/>risk background only"] -.-> risks["Business model risks"]
    prd --> spec["specs/NNN/spec.md"]
    plans["UI plan &<br/>implementation plan"] --> spec
    constitution["Constitution"] --> plan["specs/NNN/plan.md"]
    adr["ADRs"] --> plan
    spec --> plan --> tasks["tasks.md"] --> code["Code + tests + evals"]
```

Since 2026-12-08 the platform policies (PC-xx) are not product requirements: they record the risk to
the host's listing, which the business model tracks as a risk.
