# Security Architecture

> **Status:** Draft v0.2 · **Owner:** Founder · **Last updated:** 2026-12-08 ·
> **Related:** [Constitution, Principle VI](../../.specify/memory/constitution.md) · [PRD](../product/prd.md) · [Architecture overview](overview.md) · [Performance](performance.md) · [ADR-0005](adr/0005-llm-provider-and-agent-design.md) · [ADR-0011 to ADR-0015](adr/README.md)

Guidesk holds the keys to other people's homes, and now it also moves money between local
businesses, hosts and Guidesk. The worst incident is still not a data leak; it is someone entering
a home with a code they obtained through Guidesk. Security priorities, in order:

1. Property access codes and other restricted data, including host payout details.
2. Accounts: a staff account reaches the whole network, and one manager account exposes every
   property it manages.
3. Tenant isolation, between host workspaces and between businesses.
4. Money integrity: commissions, points and payouts (guessed codes, fabricated or replayed
   purchases).
5. Guest, host and business personal data.
6. Abuse of the AI chat, including attacks that burn the AI budget.

This document defines data classes, the threat model, the authorization matrix and the controls
(`SEC-xx`) that specs reference. Each spec that touches a sensitive area lists the controls it
implements (constitution, Principle VI). Control IDs never change: a control that no longer
applies is marked retired with its date.

The commission network removes the copilot, Explore, the conversation inbox, extras payments and
PMS integrations in spec 025 ([ADR-0015](adr/0015-remove-copilot-explore-and-inbox.md)); this
document describes the target state.

## 1. Data classification

| Class | Examples | Storage and handling | Logging | Retention (initial proposal) |
|---|---|---|---|---|
| **Restricted** | Door, gate, keybox and alarm codes; Wi-Fi passwords; iCal feed URLs (they carry the calendar's secret); host payout details (IBAN, SINPE Móvil number); auth secrets; stay link tokens and confirmation codes (spec 004); the iCal export token; the gateway's card token (spec 034b, §1.4); third-party API keys (SST secrets) | Field-level envelope encryption with keys outside the database (SEC-06). Never sent to the LLM or embedded; a detector masks codes typed into AI inputs (spec 003 research R5). Revealed only through gated flows. A host may make one property's Wi-Fi password public, so anyone with the guide link sees it (spec 003 FR-021, 2026-11-17 clarification); it is then stored readable and is Internal for that property. | Never logged, in any form | Until the host deletes it, replaces it or closes the account |
| **Confidential** | Guest names, stay dates, chat messages; host and business account data; agent traces; the network data in §1.1; the card billing data in §1.4 | Encrypted at rest; RLS per workspace or per business; minimum PII sent to the LLM | Personal data scrubbed from logs, traces, and error reports | Messages and traces anonymized or deleted 12 months after checkout, to be confirmed by the legal review (OQ-35); network data as in §1.1, card billing as in §1.4 |
| **Internal** | Non-sensitive property facts, configuration, analytics aggregates, business settings | Encrypted at rest; RLS | Allowed | While the account is active |
| **Public** | Published, non-sensitive guide sections; published business listings (name, category, address, hours, photos, offer) | Served from the CDN behind an unguessable link; not indexed | Allowed | Until unpublished |

### 1.1 Network data

| Data | Class | Who sees it | Storage and handling | Retention (initial proposal) |
|---|---|---|---|---|
| **Invoice photos** | Confidential | The business that registered the purchase (P5) and Guidesk staff (A4). Never the host or the guest | Downscaled in the browser; uploaded through a presigned URL; checked, re-encoded and stripped of metadata; private bucket; short-lived signed reads (SEC-25). Never sent to the LLM, emails or analytics | 24 months after the purchase, or longer while an audit warning or a dispute about it is open; then deleted. To be confirmed by the accounting advisor and OQ-35. *Spec 029: the daily retention job deletes a photo no purchase points to (never attached, or replaced by a correction) 24 hours after it was made, with its upload and media, and a purchase's photo files 24 months after the purchase arrived unless an open audit warning names it; the row stays as `purged`* |
| **Purchase locations** (latitude, longitude, accuracy of the cash-desk phone) | Confidential | Staff (A4). The business sees only that the location was saved | Captured by the browser at registration, which needs it (C18); stored on the purchase; compared with the business's pin | 12 months after the purchase; then the coordinates are deleted and only the audit result stays. *Spec 029: the daily retention job sets them to null and records `location_purged_at`* |
| **Payout details** (IBAN or SINPE Móvil number, with the holder's name and ID) | **Restricted** | The workspace's owners and admins, masked. Staff, masked, except in the logged bank export | Field-level encryption through `packages/vault`; a masked hint stored apart for display (SEC-26) | Until the host replaces or deletes them, or closes the account. Payout records keep only the masked hint |
| **The guest's WhatsApp number, as a business sees it** | **Not stored by Guidesk** | The business, only when the guest chooses to write to it | The guest opens WhatsApp from a `wa.me` link and sends the message. Guidesk never receives, stores or logs the number, and the booking link carries no guest data (SEC-30) | Outside Guidesk: the business holds it in its own WhatsApp |
| **Benefits codes** (one per qualifying stay, with its QR) | Confidential | The guest with the stay link; anyone with the property link while the stay is on (SEC-01 note); the workspace's members on the stay page; the business that validates it (spec 029); staff | Drawn by the database function `benefit_code_draw` when a stay qualifies (SEC-22); revoked, never reused; the guide may keep the last code and QR in `localStorage` for offline use, never an access code (SEC-04 note). Never sent to the LLM | Kept with the stay; a revoked code stays recorded so it is never drawn again |
| **Points history** (the points ledger of each Benefits code) | Confidential | The guest with the code (G6); a souvenir shop sees only the balance at redemption (P4); staff | Append-only entries with no colón value ([ADR-0012](adr/0012-commission-ledger-and-statements.md)); no guest name in any business view | No fixed period: kept while its Benefits code exists, and deleted with it when the stay or the workspace is deleted. *Decided by the founder on 2026-12-16; the legal review (OQ-35) can still set a period.* Redemptions stay after that with their amounts, without the code or the workspace |
| **Purchases and code validations** | Confidential | The business (its own); the host as earnings per property (H12); staff | Offer snapshot, amounts in colones, both times, the registering access; one purchase per validation (SEC-23, SEC-24) | As long as accounting and tax law require for the statements they support, to be confirmed by the accounting advisor |
| **Bookings** | Confidential | The business; the guest with the code (G7); staff | Date, time, people, a short note and the status; no guest name | 12 months after the booking date. *Spec 030: the daily retention job deletes them with their status events; the purchase stays, and a validation that named the booking keeps its row without it. The note never reaches a log line, a trace, analytics or the assistant (research D15)* |
| **Booking links** (`/r/{token}`) | Confidential | The business the guest sends the WhatsApp message to; the link opens only for a signed-in access of the booking's business (SEC-30) | Not stored: rebuilt from the booking id and a key derived from the API's auth secret. Carried only in the guest's WhatsApp message and the business's chat | Outside Guidesk; the link stops opening when its booking is deleted |
| **Missing-purchase reports** | Confidential | Staff | The business, date, approximate amount and an optional note. The note is free text, so it can hold personal details | No fixed period, open or closed: kept while its Benefits code exists, and deleted with it when the stay or the workspace is deleted. *Decided by the founder on 2026-12-16; the legal review (OQ-35) can still set a period* |
| **Statements, host earnings and payouts** | Confidential | The business (its statements; past months for owners only); the host (its earnings and payouts); staff | Append-only ledgers and one statement per business and month (ADR-0012) | As long as accounting and tax law require, to be confirmed by the accounting advisor |
| **Business accesses** (email, role) | Confidential | The business's owner and staff | Created by staff only | While active. *Spec 029: a removed access keeps its row as `removed`, because the purchases, validations and photos it made name it; it loses the panel at its next request. Deleting the email of a removed access is left to OQ-35* |
| **Purchases waiting in the offline queue** | Confidential, on the business's phone | Whoever holds that phone and browser | IndexedDB until the server confirms them ([ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md)); not encrypted by the app, so the phone's lock protects them | Deleted from the phone when sent; lost if the browser data is cleared |
| **Admin audit log** (`admin_action`) | Confidential | Staff | Append-only (SEC-27); before and after values never hold restricted values in clear | The same as the security log (SEC-16) |


### 1.2 Host screens (spec 032a)

| Data | Class | Who sees it | Storage and handling | Retention (initial proposal) |
|---|---|---|---|---|
| **Question resolutions** (`question_resolution`: how the host resolved an unanswered question) | Confidential | The workspace's members | One row per question: saved into a guide block or discarded, by whom and when. Append-only: the application role has no UPDATE or DELETE grant, so a resolved question never returns to pending and the row is its own record of who resolved it. Saving an answer goes through the guide's access-code check (`contains_access_code`) before it reaches the guide | Deleted with its agent trace (`cascade`), so it follows the chat traces' retention |
| **A house's extras contact** (`property_extras_contact`: a WhatsApp number and an email that replace the workspace's for that house) | Confidential | The workspace's members; the guest sees only which channels exist, never the values, until they open WhatsApp or email | The same checks as the workspace contact; read through `coalesce` with the workspace's enabled values | Deleted with the property or workspace (`cascade`), or when both fields are cleared |

Both are workspace tables with forced RLS (SEC-14, SEC-28), covered by `pnpm lint:rls` and the RLS
tests in `packages/db/test/integration/host-screens.test.ts`. Writes follow §5: any member may
discard a question, only owners and admins save an answer into the guide or change a house's extras
contact (`app_can_manage_assistant`). Neither holds a restricted value, so neither goes to the
security log (SEC-16).

### 1.3 Guide builder (spec 032b)

The builder adds no new class of data; it changes where existing data shows.

- **Preview views.** `GET …/guide/preview?view=stay|property|outside` shows the guide as each guest
  would. Only the stay-link view lists the access code slots, as `{label, masked: true}`: the API
  never sends a code value to the preview, so it needs no step-up (SEC-03). Item placeholders stay
  labels.
- **Test chat.** Test questions run through the reply pipeline in dry-run mode against the
  published guide. They are capped at 30 per workspace per day (`assistant-test:{workspaceId}:{day}`,
  UTC; 429 `tests_paused` with the reset time). They never count against the month's replies or
  stop at a house's budget, never reach a guest or Preguntas, and their cost stays in the test's
  agent trace for staff (SEC-16 unchanged: no restricted value in the question log).
- **Shared blocks.** Only owners and admins share a block or choose its houses; RLS on
  `shared_block` and `guide_shared_link` is `app_can_write_guides`. The houses are the workspace's
  own, checked by RLS (SEC-14). «Todas las casas, también las nuevas» is stored as
  `shared_block.all_properties` and reaches every house, whatever was ticked. A house restored
  after removal gets no block that was shared with chosen houses while it was away.
  «Bienvenida y check-in», custom blocks and any block holding a protected field cannot be shared
  (422). An account has at most 50 shared blocks; the check holds a per-account lock, so two
  shares at once can't pass it together.
- **Reading a listing into a guide.** Owners and admins only; it spends one AI help of the house's
  monthly cap when the host confirms. The extraction must be the workspace's (404 otherwise) and
  unused (409); it is claimed in one conditional update before the AI help is spent, so two applies
  at once can't both use it. Items holding a code are refused (422); applying clears the
  extraction's input and recognized text.
- **The CSV template's Wi-Fi password** is handled like the gate and lockbox codes (SEC-07): it is
  encrypted with the workspace's data key in `import_item.wifi_password_ciphertext`, never returned
  by the API or written to the error file, saved as the house's protected Wi-Fi field, and cleared
  when the row finishes or by the imports retention job. House rules that look like a code are
  refused and not kept in the row's values or the error file.

**Retention of the ledger tables, as built (spec 031, audit item of 2026-12-10).** No retention job
deletes any of these yet. `points_entry` and `missing_purchase_report` need none: the founder decided
on 2026-12-16 to keep them with their code (§1.1), and the legal review (OQ-35) still covers them. The
other periods above are proposals until the accounting advisor and that review confirm them; the job
that applies them is a later spec. What deleting a stay, a workspace or an account does to them today:

| Table | Today | When its stay, workspace or account is deleted |
|---|---|---|
| `benefit_code` | Kept with the stay; a revoked code stays recorded | Deleted with the stay or workspace (`cascade`) |
| `code_validation` | Kept | Kept, with the code and workspace cleared (`set null`); a purchase names it (`restrict`) |
| `redemption` | Kept | Kept, with the code and workspace cleared; a statement line names it (`restrict`) |
| `points_entry` | Kept, append-only | Deleted with its code (`cascade`) |
| `missing_purchase_report` | Kept | Deleted with its code or workspace (`cascade`) |
| `purchase`, `host_earning`, `payout` | Kept, append-only (purchases change only in their 30-minute correction window); a paid payout can't change (triggers, audit B3) | Kept, with the workspace cleared (decision E2); statement lines and payout lines name them (`restrict`) |
| `business_statement`, `business_statement_line` | Kept; lines append-only, the statement changes only its payment and call columns | Kept: the business can't be deleted while it has statements (`restrict`), and a deleted staff account clears `paid_by` and `called_by` |
| `payout_batch`, `payout_line` | Kept; lines leave only a released payout | Kept; a deleted staff account clears `created_by` |
| `payout_details` | Until replaced | Deleted with the workspace (`cascade`) |
| `admin_action` | Kept, append-only | Kept: its target is an id without a foreign key, and a deleted staff account only clears the staff column |

### 1.4 Card billing (spec 034b)

Guidesk never receives a card number (SEC-21). The gateway's card token is Restricted, and the rest
of this data is Confidential. Owners and admins read their own workspace's rows, never the token, an
attempt's order number or a gateway's code; a paid charge's receipt reference does contain its order
number. Staff see the card's brand and last four digits, and the charges. `card_save` and
`simulated_gateway_order` are for the system only. The retention is the one in 034b's
[data model](../../specs/034b-card-billing/data-model.md):

| Table | Holds | Kept | When the workspace is deleted |
|---|---|---|---|
| `plan_card`, its token | The gateway's token and the email it was saved with, encrypted (SEC-06) | Until the gateway deletes it, after the card is replaced or removed or the owner changes | The gateway deletes it first: the purge skips a workspace whose token is still held |
| `plan_card`, the rest | Brand, last four digits, expiry month, who added it | With the workspace, also after the card is removed | Deleted (`cascade`) |
| `card_save` | Tries to save a card, with no card data | 90 days (daily retention job) | Deleted (`cascade`); also with the user's account |
| `property_plan_change`, `workspace_price_change` | Each house's plan by day, and the workspace's prices | With the workspace | Deleted (`cascade`) |
| `plan_charge`, `plan_charge_line`, `plan_charge_attempt` | Each month's charge, its lines per house and the tries to collect it. A paid charge has the brand and last four digits of the card that paid, for the receipt; a waived one has the staff's note | Kept; no job deletes them | Kept, with that brand, those digits and that note: the charge loses the workspace's ID, and its lines lose the houses' names |
| `simulated_gateway_order` | The simulated gateway's orders: number, amount and outcome | Kept; no job deletes it, and the data model sets no period | Kept: it names no workspace |

## 2. Trust boundaries

| Boundary | Who is on the other side | Trust |
|---|---|---|
| Guest browser → guide app and API | Anonymous guests, anyone who has the link or QR, bots | Untrusted |
| Host browser → portal and API | Authenticated members | Authenticated, but accounts can be stolen |
| Business browser (provider panel) → API | Business accesses created by staff, often on shared cash-desk phones | Authenticated, lower assurance; the phone may be shared or lost |
| Business phone storage (offline queue) → API | Purchases sent later from IndexedDB | Untrusted until the server checks them (SEC-24) |
| Staff browser (admin portal) → API | Guidesk staff | Privileged, audited (SEC-27) |
| Worker → host-supplied iCal URLs | External servers | Untrusted responses |
| Uploads → file processor | Files from hosts; invoice photos from businesses | Untrusted content |
| API and worker → Claude API | A subprocessor | Trusted vendor; send the minimum data |
| Guide and portal pages → Google Maps | A subprocessor, in a frame (guide) or a script (pickers) | Trusted vendor, held to per-route policies (SEC-29) |
| Back-office tools → production data | Guidesk staff | Privileged, audited |

## 3. Threat model (STRIDE)

| Area | Threat | STRIDE | Controls |
|---|---|---|---|
| Guest guide | A former guest, cleaner, or anyone who photographed the QR keeps using the link | Spoofing | SEC-01, SEC-03 |
| Guest guide | The link token leaks through the `Referer` header to the map frame, outbound links, analytics, or logs | Information disclosure | SEC-02, SEC-29 |
| Guest guide | A door code is cached by the CDN or the offline service worker | Information disclosure | SEC-04 |
| Guest guide | Brute force of a verification code or PIN | Spoofing | SEC-03 |
| Host portal | Account takeover through phishing or credential stuffing | Spoofing | SEC-05, SEC-16 |
| Host portal | A member raises their own role or exports codes | Elevation of privilege | SEC-05, SEC-14, SEC-16, SEC-28 |
| Agent | Prompt injection from guest messages or uploaded documents | Tampering, information disclosure | SEC-08, ADR-0005 security rules |
| Agent | Bots flood the chat to burn the AI budget ("denial of wallet") | Denial of service | SEC-07 |
| Agent | Model output injects scripts or unsafe links into the chat UI | Tampering | SEC-08, SEC-11 |
| Imports | A host-supplied iCal URL points at internal services (SSRF) | Elevation of privilege | SEC-09 |
| Imports and uploads | Malicious or oversized files | Tampering, denial of service | SEC-10, SEC-25 |
| Network | Guessing Benefits codes to get discounts or redeem another guest's points | Spoofing | SEC-22 |
| Network | Fabricated purchases, or a business colluding with a host | Tampering, repudiation | SEC-23, SEC-25 |
| Network | Replayed or duplicated offline purchases | Tampering | SEC-24 |
| Network | A spoofed location at registration | Spoofing | Accepted risk (§6) |
| Network | Booking link misuse: guessing `/r/{token}` or answering for another business | Spoofing, tampering | SEC-30 |
| Network | Spam through bookings, missing-purchase reports or the join form | Denial of service | SEC-31 |
| Money | Theft or silent change of payout details | Information disclosure, tampering | SEC-26 |
| Money | Forged gateway events or card testing through plan billing (spec 034) | Spoofing, tampering | SEC-21 |
| Admin portal | Takeover of a staff account | Spoofing, elevation of privilege | SEC-05, SEC-27 |
| Admin portal | Staff misuse: changing offers, marking statements or payouts paid | Repudiation, tampering | SEC-27 |
| Data layer | Cross-tenant or cross-role access (IDOR) between workspaces, businesses and roles | Information disclosure, elevation of privilege | SEC-14, SEC-28 |
| Data layer | Insider or support misuse | Elevation of privilege, repudiation | SEC-15, SEC-16, SEC-27 |
| Data layer | Data loss or ransomware | Denial of service | SEC-17 |
| Web | The map exception widens the CSP or location access beyond the pages that need it | Tampering, information disclosure | SEC-11, SEC-29 |
| Calendars | The iCal export URL leaks | Information disclosure | SEC-32 |
| Supply chain | A compromised npm package or CI action | Tampering | SEC-12 |
| Operations | A dispute about who saw a door code and when | Repudiation | SEC-16 |

## 4. Controls

| ID | Control | Phase |
|---|---|---|
| SEC-01 | **Two link types.** The per-property link and QR show only public sections. Sensitive sections need a per-stay link: a random token of at least 128 bits that expires at checkout plus a short buffer, can be revoked, and is never reused across stays. *Implemented in spec 004: 130-bit property links; 256-bit stay tokens stored as a SHA-256 hash and as vault ciphertext (so the host can copy the same link again); the stay window runs from 00:00 on the check-in day to 2 hours after checkout and is computed per request; at most 10 devices per stay link.* *Commission network: the property link also shows the active stay's Benefits code during the stay, while access codes (keybox, gate) still show only on the stay link ([ADR-0014](adr/0014-benefits-code-format-and-rate-limits.md)).* | MVP |
| SEC-02 | **Token hygiene.** On first visit, exchange the URL token for an `HttpOnly`, `Secure`, `SameSite=Lax` cookie scoped to the guide origin, then redirect to a clean URL. Send `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`. Use no sequential or guessable identifiers. *Implemented in spec 004: the exchange page never looks the token up; its script posts it and replaces the history entry, so link previews create no session; the cookie is `__Host-guidesk_guest` (only its hash is stored); the guide's own CloudFront distribution routes `/api/v1/guest/*` to the API so the cookie stays host-only.* *Commission network: the Google Maps frame sets `referrerpolicy="strict-origin-when-cross-origin"`, so only the guide's origin leaves (SEC-29); `wa.me`, Uber and map links carry no token.* | MVP |
| SEC-03 | **Verification brute-force protection.** Rate-limit verification attempts per IP, session, and stay. Lock out for 15 minutes after 5 failures, with exponential backoff, and alert the host. Codes have at least 6 characters. Compare in constant time. *Implemented in spec 004 (OQ-20): the stay link verifies the guest; owners and admins may also require a Guidesk-generated 6-character code per stay (31 symbols without look-alikes), entered once per device; failures count per session, per hashed address, and on the stay row; lockouts double up to 24 hours and email owners and admins.* | MVP |
| SEC-04 | **No caching of restricted data.** Sensitive responses send `Cache-Control: no-store`. The service worker never stores them. *Decided in spec 004 (OQ-28): no offline saving of codes in the MVP; the stay message for the booking thread carries them instead. Guest pages never contain session state, so caching them at the CDN is safe.* *Commission network: the Benefits code and its QR may be saved for offline use, because the code opens no door; access codes still never are.* | MVP |
| SEC-05 | **Host account protection.** Passkeys offered at sign-up. MFA (passkey or TOTP) is required for Guidesk staff and for owners and admins of workspaces with more than 2 properties, and prompted for everyone else. Step-up re-authentication (within the last 10 minutes) before revealing or exporting restricted values, changing payout details (SEC-26), inviting members, or changing roles. Alerts on new-device sign-in; sessions are listed and revocable, and are revoked when the account email or a second factor changes (sign-in is passwordless). Business accesses use the same passwordless sign-in, only for accesses that staff created; staff follow SEC-27. | MVP |
| SEC-06 | **Field-level encryption.** Restricted values use envelope encryption: data keys per workspace, wrapped by a master key in a cloud KMS outside the database. The database and its backups hold only ciphertext. Decryption lives in `@guidesk/vault/decrypt`, which only these paths may import: the reveal service (the API's single decrypt path for locked fields, spec 003 research R4), the stay link secrets service (stay tokens and confirmation codes, never locked-field values, spec 004 research R4), the worker jobs that read calendar feeds, and, from spec 031, the bank export of payout details (SEC-26). Keys rotate yearly. Logging uses an allowlist, so restricted values never reach logs, traces, or error reports. | MVP |
| SEC-07 | **Denial-of-wallet protection.** Rate limits per guest session (initially 20 messages per 10 minutes), per property per day, and per workspace by plan. Messages are capped at 2,000 characters. Each property has a daily AI budget. When a limit is hit, the guest gets a holding reply and the host is notified. An invisible bot challenge appears only when abuse signals do. *Implemented in spec 005: 20 messages per 10 minutes per chat cookie, plus 60 per hashed network address as a backstop, refused with `429 chat_paused` before anything is stored; daily budgets of 200 assistant replies per property and 1,000 per workspace, checked by the worker before any model call, with a holding reply and one owner email per property per day; a daily check raises an alert when the 7-day average cost per reply passes $0.10. The bot challenge is not built yet. The test push allows 5 per member per hour (spec 006).* *Spec 011: each workspace also has a monthly AI-reply limit from its plan, checked before the daily budgets with no model call at the limit; owners get one email at 80% and one at 100% each month. Plans and custom limits change only through the founder's tool (`plan:set`), which needs database access; the app role has no update grant on those columns, and each change writes `workspace.plan_changed` to the security log. Spec 027: staff change them in the admin portal instead, through the API's owner handle, with an admin record and the staff member as the event's actor; the terminal tool is removed.* *Commission network: the plan caps become Free 50 replies a month per workspace, and Pro 100 and Business 200 per property, with top-ups granted by staff (spec 034). Guide-building AI has its own cap per property (30 a month proposed, spec 027), and the H7 test chat its own small cap (Q10). At a cap the chat hands the guest to the booking channel.* *Retired 2026-12-08: the copilot's limit of 60 drafts per member per hour (spec 006; the copilot is removed, ADR-0015).* | MVP |
| SEC-08 | **Agent safety.** The server injects `workspace_id`, `property_id`, and `stay_id` from the session; the model never supplies them. The chat answers only from the published guide. Model output is rendered with no raw HTML, and links are allowlisted. The chat has no tools; any future tool needs its own spec, strict input schemas, and server-side authorization. The OWASP Top 10 for LLM Applications is reviewed in every agent spec. Retrieved and uploaded text is framed as data, never as instructions. *Implemented in spec 005 (no tools): guest routes take the workspace and property only from the property link, and the worker reads only the published version; classification runs first without the guide, and mandatory escalations never reach the answer call; the knowledge carries locked fields as labels, never values; guest and guide text are framed as data in the prompts; replies are plain text, and automatic answers must pass deterministic checks (a cited published section, no code-like number or link that is not in the guide, no promises, no off-platform requests). An answer that fails a check is not sent: the guest gets the holding reply, and the question goes to the host's unanswered list (H9). An eval suite (`evals/agent`) gates prompt, schema, model, and effort changes. Spec 007's host settings do not weaken this: classification never sees the tone or the host's custom instructions, so no setting can change an escalation; instructions reach only the answer call, framed as preferences below the fixed rules, and are refused on save when they contain a code-like value, a link, an email address, a phone number, or an off-platform request.* *Retired 2026-12-08 (ADR-0015): the copilot's fixed texts and link removal (spec 006), taking a conversation over (spec 006), the autonomy levels with drafts and `full_auto`'s clarifying questions and general destination answers (spec 007).* | MVP |
| SEC-09 | **SSRF protection for outbound fetches.** Host-supplied URLs (iCal) are fetched only by an isolated fetcher with no route to internal services: the `feed-reader` sandbox function, a Lambda outside the VPC (feature 002 research R2). It fetches over HTTPS only, resolves DNS and blocks private, loopback, link-local, and cloud-metadata ranges, checking again on every redirect (at most 3), and limits responses to 2 MB and 10 seconds. The API and the worker never fetch these URLs themselves. *Commission network: «Pegar enlace» in the map pickers reads coordinates from the pasted text only; the server fetches nothing from it.* | MVP |
| SEC-10 | **Safe file uploads.** Allowlisted types, verified by content and not only by extension. Size limits and malware scanning. Parsing runs in an isolated worker. Image metadata (EXIF, including GPS) is stripped. Files are served from a separate user-content domain with `Content-Disposition` and short-lived signed URLs. Extracted text is untrusted input to the agent. Invoice photos add the rules in SEC-25. | MVP |
| SEC-11 | **Web hardening and origin isolation.** HTTPS everywhere with HSTS. Nonce-based CSP without `unsafe-inline`. `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, and a restrictive `Permissions-Policy`. Separate origins for the portal, the guide, user content, and the API. Host-only cookies. CSRF protection on every state-changing endpoint that uses cookies. The only exceptions to the default policies are per route and listed in SEC-29. | MVP |
| SEC-12 | **Supply chain.** pnpm lockfile committed. Dependency install scripts are blocked except for an allowlist. Newly published versions wait a minimum release age (initially 3 days) before install. Renovate groups updates. Vulnerability scanning (OSV or `pnpm audit`), GitHub secret scanning with push protection, and CodeQL run in CI. GitHub Actions are pinned by commit SHA, CI tokens have least privilege, and each release has an SBOM. | Foundations |
| SEC-13 | **Integration security. Retired 2026-12-08** ([ADR-0015](adr/0015-remove-copilot-explore-and-inbox.md)). It protected PMS credentials and webhooks (spec 002) and the Viator affiliate key and partner content (spec 009), all removed in spec 025. iCal feed URLs stay restricted data (SEC-06, SEC-09); gateway events for plan billing follow SEC-21; Google Maps keys follow SEC-29. | Retired |
| SEC-14 | **Tenant isolation.** RLS on every tenant-owned table. The API sets the workspace in each transaction. A migration check (`pnpm lint:rls`) fails CI if a new tenant table lacks RLS. Cross-tenant tests run in CI (NFR-05). Network tables, owned by businesses, follow SEC-28. | MVP |
| SEC-15 | **Internal access.** The back-office requires MFA and least privilege. Support access to a workspace requires the host's consent, is time-boxed, and is audited. No standing production database access; a break-glass procedure is logged. The admin portal follows SEC-27. | Before public launch |
| SEC-16 | **Audit log.** An append-only table (the application role cannot update or delete) records sign-ins, MFA changes, invitations, role changes, calendar feed changes, restricted-value reveals by guests and hosts, payout-detail changes, exports, and support access. Owners see the reveal history of their properties. Staff writes in the admin portal also go to the admin audit log (SEC-27). | MVP |
| SEC-17 | **Backups and recovery.** Managed PostgreSQL with point-in-time recovery. RPO ≤ 15 minutes, RTO ≤ 4 hours. Backups are encrypted. A restore test runs every quarter. | MVP |
| SEC-18 | **Incident response.** A runbook covers detection, containment, eradication, recovery, and notification, with severity levels and breach-notification deadlines per law (for example, 72 hours under GDPR; others from the legal review). A host-notification template recommends rotating access codes. A `security.txt` file and a disclosure policy are published. | Before public launch |
| SEC-19 | **Assurance.** OWASP ASVS Level 2 (NFR-03) checklist per spec. External penetration test before public launch. SOC 2-ready practices: policies, quarterly access reviews, and a subprocessor register with data-processing agreements (Anthropic, hosting, email, Google sign-in, Google Maps Platform, and embeddings when adopted). Amazon Transcribe (voice notes, spec 003) runs under the AWS hosting agreement, with the AI-services opt-out policy in place before production. A formal audit when Business-plan customers require it. | Before public launch |
| SEC-20 | **Privacy by default.** Data minimization: the guide asks guests for no contact data. A guest who books at a business or asks the host for an extra by WhatsApp or email sends the message from their own app, and Guidesk never stores their number or address. Retention schedule per data class (§1, §1.1, §1.4). Export and deletion requests completed within 30 days (NFR-04). Send the LLM only the guest data a reply needs, and review the provider's retention options. *Spec 006: push payloads carry only the property name, a short reason, and a portal link, never guest text, codes, or contact data; jobs carry IDs only and the worker renders the text. The VAPID keys are deployment secrets (`VapidPublicKey`, `VapidPrivateKey`); without them push is off and email still arrives.* *Spec 008: add-on requests keep the guest's optional note (up to 300 characters, the field says not to include contact details); alerts and push carry the property and extra names only, never the note; requests are deleted 12 months after their stay's checkout, and the daily counts carry no personal data.* *Retired 2026-12-08: the copilot's 30-day retention and the presence rows (spec 006; removed by ADR-0015).* | MVP |
| SEC-21 | **Payments (plan billing).** Only the gateway's hosted page or tokenization collects card data (Tilopay's hosted payment page or tokenization; never its server-to-server mode, which needs PCI certification), so Guidesk stays in the smallest PCI DSS scope (SAQ A). A charge counts as paid only when the gateway's own order status, read from the server, says so with the same amount and currency; its order number is stored before the call, so a timeout asks again and never charges twice. A card counts as saved only after the adapter verifies the signed return, once, for the owner who started it; an answer it cannot verify saves nothing. The card's token is restricted data: encrypted, readable by the worker only, and deleted at the gateway when the card goes. The gateway's fraud tools and the limits on card saves (5 a day per account, 10 per user) counter card testing. The simulated adapter charges nothing and is refused in production. Applies to monthly plan charges from spec 034 ([ADR-0007 amendment](adr/0007-tilopay-initial-payment-provider.md)). *Retired 2026-12-08 (ADR-0015): the guest extras checkout, split settlement and host payout onboarding, and host refunds of spec 013.* | Network (spec 034) |
| SEC-22 | **Benefits code guessing.** Codes are a zone prefix (or, outside every zone, the house's country code) plus 8 random symbols from a 30-symbol alphabet without look-alikes (about 6.6 × 10¹¹ per prefix), from a cryptographic generator, never derived from a link, a stay ID or an access code ([ADR-0014](adr/0014-benefits-code-format-and-rate-limits.md)). Only signed-in business accesses can validate; `/v/{code}` without a session leads to sign-in and reveals nothing. Starting limits, tuned in specs 028 and 029: 30 validations per access per 10 minutes; 5 unknown codes in 15 minutes lock that access for 15 minutes; 20 unknown codes in 24 hours pause the whole business for 24 hours, and a second pause within 7 days waits for staff. Every lockout writes an audit warning (A4), and every attempt is a `code_validation`. A result shows valid or not, valid until, the zone and the offer, never the guest's name, a guide link or an access code. Redeeming points always starts with an online validation. *Spec 028: codes are drawn inside the database by `benefit_code_draw` (rejection sampling over the random bytes of `gen_random_uuid`, skipping its version and variant bytes; up to five draws on a collision), so no application path can choose or derive one; the guest guide, the stay page and the property link show a code but offer no way to test whether another code exists. The property link shows only the code of the stay that is on now; points, entries and the missing-purchase form need the stay link, and reports are limited per code, in all and per day.* *Spec 029 as built: a business access matches the session's verified email, lowercased, against a not-removed access of the business in the route (`app_business_access`), so an unverified email or a removed access reads nothing; the request's transaction then sets `app.business_id`, `app.business_access_id` and `app.business_role`, and every policy calls `app_business_role()` again, so a forged setting reads nothing either. The starting limits are the ones above, fixed for every business: 30 validations per access per 10 minutes, the access lock (`provider:access:{id}` in `auth_lockout`) and the business pause (`provider:business:{id}`), which a second pause within 7 days holds until staff lift it ([runbook](../operations/provider-panel.md) until spec 033). Purchase and redemption writes share 60 per access per 10 minutes, and invoice photo links have 60 per access per 10 minutes of their own. Lockout keys carry no email or code. The provider pages with a code in the URL (`/v/{code}` and the result, «Registrar compra» and «Canjear puntos» under it) send `Referrer-Policy: no-referrer`.* | Network (specs 028, 029) |
| SEC-23 | **Purchase integrity.** A purchase follows an online validation of a valid code, and needs the total before the discount, an invoice photo and the phone's location (no location, no purchase, C18). It keeps the offer's snapshot ([ADR-0012](adr/0012-commission-ledger-and-statements.md)), the access that registered it and both times. The business can correct it within 30 minutes; later, only staff can, and that is logged (SEC-27). The A4 audit raises warnings, never suspensions: more than 5 purchases a day on one code, more than 15 in one validity, or 2 at the same business within 10 minutes. Staff review invoices against the photo, amount and location, with «Pedir aclaración»; the location is compared with the business's pin; confirmed bookings without a purchase and guests' missing-purchase reports feed the same audit. A business pays commission on every purchase it registers, so faking one costs it money; the audit targets collusion with a host. A points redemption never takes a balance below zero. *Named exception (spec 030 R2, founder 2026-12-10): «Vinieron: registrar» on a confirmed booking may record a validation after the code ended, within 24 hours of the booking's time and for that booking only. It is stored with its own result, `booking`, so the audit tells it apart; its purchase has the same photo, location and offer snapshot, must arrive within 24 hours of both the validation and the booking's time, and never redeems points. After the 24 hours, registering from the booking is refused. The database holds the exception as well as the API: a `booking` validation needs a confirmed booking of the same business and code whose time passed less than 24 hours ago, its purchase is capped at that time plus 24 hours, and one visit records one validation.* | Network (specs 029, 030, 033) |
| SEC-24 | **Offline purchase replay.** One purchase per validation (a unique key). The offline queue sends the validation ID as the idempotency key, and a repeat returns the stored purchase. If another phone already registered that validation, the queued purchase is refused. Only a signed-in access of the business that made the validation can send it. The server stores the device time and the received time; A4 flags «Llegó tarde» after 2 hours, and a device time before the validation or after the arrival. Validation always needs a connection ([ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md)). The queue holds at most 20 purchases or 10 MB per phone. *Spec 029 as built: the queue keeps each purchase in IndexedDB under its validation ID and sends one at a time on load, on the `online` event and every 30 seconds while the panel is open; a send with the same validation and send ID returns the stored purchase, while a 4xx other than 401 or 429 marks the record refused with its reason, for the cashier to discard. The device time is clamped to arrival plus 5 minutes, and an odd one writes a `device_time_odd` warning. *Spec 031 (audit SEC-P3-01): it is also raised to the validation's time when the phone's clock is earlier, so a purchase and its host share are never dated before the code was validated (ADR-0012's clamp); the warning still records it.* Each send asks for a new invoice photo link, which needs only a valid validation: the purchase judges the 24 hours by the device time, so a purchase kept overnight is not refused at the photo step. Signing out clears the queue, after a warning while purchases wait.* | Network (spec 029) |
| SEC-25 | **Invoice photo uploads.** The browser downscales each photo to a long edge of 1,600 px and at most 500 KB. Uploads use presigned URLs bound to one validation, with a short expiry, an allowlisted content type (JPEG or WebP) and a server-side size limit (starting value 1 MB). The file processor checks the magic bytes, re-encodes the image and strips its metadata (EXIF, including GPS); the purchase's location comes only from the browser at registration. Photos are scanned like other uploads, kept in a private bucket and read only through short-lived signed URLs, by the business that registered the purchase (P5) and by staff (A4). Never public, never in emails, never sent to the LLM. | Network (spec 029) |
| SEC-26 | **Payout details.** The IBAN or SINPE Móvil number is restricted data, encrypted through `packages/vault` (SEC-06), with a masked hint stored apart for display; after saving, nobody sees the full value on screen. Only owners and admins of the workspace can change it, after step-up re-authentication within the last 10 minutes (SEC-05). Every change emails the workspace's owners and writes a security event (SEC-16). Staff see the masked hint; the full value is decrypted only by the bank export, which needs staff step-up and writes who exported what and when to the admin audit log (SEC-27). Payout details never reach logs, LLM prompts or analytics. *Spec 031 as built: the details are the number with the holder's name and ID (cédula, DIMEX or passport; decision E1), encrypted together as one JSON value in `payout_details.details_ciphertext`, with an AAD that binds the workspace, the table, the column and the workspace as the row; the app role has no grant on that column. The IBAN must pass the ISO 7064 mod 97-10 check and SINPE Móvil must be 8 digits starting with 5 to 8. The hint keeps the last 4 digits only (`SINPE Móvil ···· 5634`). Each save writes `payout_details.changed` with the method only, from a trigger in the same transaction (migration 0060), and the owners' email shows the hint, who changed it and when. In the API, only `apps/api/src/admin/bank-list.ts` may import `@guidesk/vault/decrypt` for payout details, enforced by the lint rule. The export's CSV neutralizes cells that start with a formula character; payouts keep only the hint and the details' `changed_at` from the freeze, and the bank list pays only details that still match it (review S2 of PR #97). The holder's name loses control, zero-width and bidi characters before it is stored. Deleting a workspace or an account with unpaid earnings forfeits them after a warning, and the ledger keeps the entries (E2).* | Network (spec 031) |
| SEC-27 | **Staff accounts and the admin audit log.** A Guidesk staff role, separate from workspace roles and business accesses, checked on the server for every admin route and endpoint. Staff sign in with a passkey, and their sessions are short (starting value: 12 hours, set in spec 027). Writes on money and access need a passkey step-up within the last 10 minutes: offer versions and commissions, plans and custom limits, top-ups and their corrections, business accesses, the AI-help cap, demo accounts, taking a business out of the network (spec 027), and later marking a statement or payout paid and the bank export. The business profile, photos and souvenirs need only the 12-hour passkey sign-in (founder decision of 2026-12-09, recorded as an exception to standards A-03 in spec 027). Every staff write records who, what, when and the before and after values in `admin_action`, an append-only table the application role cannot update or delete; restricted values never appear in it in clear. Staff read invoice photos only through signed URLs, and never see access codes or a host's guide chat without the host's consent (SEC-15). *Spec 031: marking a statement paid or undoing it, recording Guidesk's payment to a shop, the bank export and «Marcar como pagados» need the passkey step-up; recording a call and «Pedir datos» (at most once a week per host) need only the sign-in. Admin reads of money across workspaces use the system handle, and every A5 and A6 write records before and after values, never a full account number.* | Network (spec 027) |
| SEC-28 | **Authorization per role across tenants (IDOR).** Two kinds of tenant: host workspaces and businesses. Every new table has RLS: workspace rows by `workspace_id`, business rows by `business_id` for business accesses, and staff through their own policies; `pnpm lint:rls` covers them. Every endpoint checks the role against the matrix in §5. The code validation (SEC-22) is the only read across tenants, through one narrow query. Integration tests prove, for each role and tenant, that another workspace or business can neither read nor write. Identifiers are random UUIDs, never sequential. | Network (specs 027 to 033) |
| SEC-29 | **Per-route third-party exceptions (Google Maps).** As recorded in [ADR-0011](adr/0011-google-maps-recorded-third-party-exception.md): the guide adds `frame-src https://www.google.com` only on G1 and G5, with a lazy iframe that sets `referrerpolicy="strict-origin-when-cross-origin"` (only the origin leaves over HTTPS) and no script exception. The portal adds the same `frame-src`, and nothing else, only on the guide preview (H7), which shows G1 as guests see it (spec 032c). The portal sends a picker CSP variant only on the H4 manual entry, H5 house data and A2 routes; it starts without `'unsafe-eval'` (added only if proven needed, and then recorded in the ADR) and narrows Google's hosts from the staging CSP reports, which are collected and watched. `geolocation=(self)` only on the picker routes and the provider panel's purchase routes (P3, and P6 «Vinieron: registrar»); every other route keeps `geolocation=()`. The keys are restricted by HTTP referrer and by API, stored as SST secrets, with a daily quota and a budget alert. Header tests prove every other route keeps the default policies. | Network (spec 026) |
| SEC-30 | **Booking links.** Each WhatsApp booking gets a link `/r/{token}` with a random token of at least 128 bits. Opening it needs a signed-in access of the booking's business; any other session sees "not found". Confirming, proposing another time, declining or registering the visit needs that access. The prefilled WhatsApp message carries the booking data, the code and the link, never the guest's name. Bookings are possible only on dates while the code is valid. *Built in spec 030 (research D1, D2): the token is the booking id's 16 bytes followed by the first 16 bytes of an HMAC-SHA256 of the id, 43 characters of base64url. Its key is derived with HKDF from the API's auth secret, so nothing secret is stored. A check compares in constant time, and a malformed token, a wrong MAC and another business's booking all answer the same 404. Rotating the auth secret breaks open links; the booking stays reachable from the panel's «Reservas» tab. Registering the visit after the code ended is SEC-23's named exception.* | Network (spec 030) |
| SEC-31 | **Limits on guest and public writes.** Bookings (G9), extras requests (G7), missing-purchase reports (G6) and the W2 «Quiero sumarme» form are rate-limited per guide session, per stay or code, and per hashed network address, with length limits on every text field and text rendered as text. Reports and join requests reach staff only. Starting values are set by the specs that build them. *Spec 030 starting values: creating a booking, 10 per stay and 30 per hashed address per hour; opening booking links, 30 per signed-in user and 60 per hashed address per 10 minutes; the panel's answers (confirm, propose, decline, «Vinieron: registrar», «No llegaron»), 60 per access per 10 minutes. The note is up to 300 characters and the party 1 to 20 people. There is no cap on open bookings per code (founder, R3); the rate limits are the only limits.* | Network (specs 026, 028, 030, public pages) |
| SEC-32 | **iCal export feed.** Each workspace's export URL carries a random token of at least 128 bits, stored like stay-link tokens (a hash for lookup, vault ciphertext so the host can copy it again). The host can rotate it, which ends the old URL at once, and the change is logged (SEC-16). The feed lists only stays created in Guidesk, with dates and a neutral title, never access codes, stay links, Benefits codes or guest contact data. Requests are rate-limited per token, and responses send `X-Robots-Tag: noindex`. | Network (iCal export spec) |

**Phases:**

- **Foundations:** in place when the repository and CI are created.
- **MVP:** in place before the first pilot guest uses Guidesk.
- **Network (spec NNN):** in place in the spec named, before the first business or guest uses that
  part in the pilot.
- **Before public launch:** in place before Guidesk opens to the public.
- **Retired:** no longer applies; the ID stays reserved.

## 5. Authorization by role

Every endpoint checks this matrix on the server, and RLS backs it (SEC-14, SEC-28). Tests cover each
role at the API.

| Role | Signs in with | Reads | Writes | Never |
|---|---|---|---|---|
| **Guest with the stay link** | The stay-link exchange (SEC-01, SEC-02) | Their stay's guide, access codes (gated, SEC-03), Benefits code, points, requests and bookings | Extras requests, bookings, missing-purchase reports | Other stays; business data beyond the public listing |
| **Guest with the property link** | Nothing | The guide without access codes; the Benefits code only during an active stay | Nothing that needs a stay | Access codes |
| **Host owner or admin** | Passwordless sign-in, MFA by rule (SEC-05) | Their workspace: properties, stays, guide, questions, extras, analytics, earnings, payout details (masked), plans | All of the above; payout details after step-up (SEC-26) | Other workspaces; invoice photos and purchase locations |
| **Host invitado** (role value `agent`) | Passwordless sign-in | The workspace without earnings, payout details or access codes | Guides, stays, extras approvals, discarding unanswered questions | Earnings, payout details, access codes; saving an answer from Preguntas into the guide and a house's extras contact (spec 032a) |
| **Provider owner** | Passwordless sign-in, only for accesses created by staff | Their business: validations, purchases and their invoice photos, bookings, statements (every month) | Validate, register, correct within 30 minutes, redeem, answer bookings | Guest names, guide links, access codes; other businesses; host data |
| **Provider cashier** | The same | The same, with the current month's statement only (Q7) | The same | The same, plus past statements |
| **Guidesk staff** | Passkey, short sessions (SEC-27) | What is needed to run the network; payout details masked except in the logged export; invoice photos through signed URLs | Businesses, offers, accesses, souvenirs, statements, payouts, top-ups, audits; every write logged | Access codes and a host's guide chat without the host's consent (SEC-15) |

A business never sees the guest's name or the guide link. It sees the guest's WhatsApp number only
when the guest writes to it, in WhatsApp and outside Guidesk.

## 6. Accepted risks

| Risk | Why it is accepted | What limits it |
|---|---|---|
| **Location spoofing.** A business can fake its phone's location when it registers a purchase | The browser cannot prove a location, and blocking on doubt would stop honest cash desks | A4 compares the purchase location with the business's pin; the other SEC-23 checks; faking purchases costs the business commission |
| **The property link shows the active stay's Benefits code.** Anyone with the property link or the printed QR can use the code during a stay | The founder's decision (2026-12-08), so the printed QR in the house works for guests | The code opens no door and reveals no guest; heavy-use warnings (SEC-23); the code expires with the stay |
| **Queued purchases live on the business's phone.** They can be lost, or seen by whoever holds the unlocked phone | The founder asked for an offline queue (Q11), and iOS offers nothing stronger without an app | The validation stays on the server and can be registered again; sent purchases leave the phone at once; the privacy page says so (Q17) |

## 7. Security in the workflow

- **Specs.** Every spec that touches authentication, restricted data, agent tools, file uploads,
  money (purchases, points, statements, payouts, payments) or the Benefits code includes a
  **Security considerations** section. It lists the threats (STRIDE), the controls applied
  (`SEC-xx`), and abuse cases written as acceptance criteria.
- **Plans.** The Constitution Check verifies that section.
- **Review.** The auditor checks every pull request against `docs/audit/standards.md` (mapped to
  OWASP ASVS 5.0 level 2), the spec and the constitution.
- **CI gates:**
  - lint, type-check, and tests, including the per-role API tests (SEC-28);
  - the RLS migration check (`pnpm lint:rls`);
  - header tests for the CSP and Permissions-Policy of each route (SEC-11, SEC-29);
  - dependency and secret scanning, and CodeQL;
  - agent evals, including prompt-injection and sensitive-data cases.
- **Release checklist:** security headers verified, and ASVS items for the feature checked.

## 8. Open decisions

- **OQ-35:** retention periods, breach-notification duties, and the privacy text for the network
  (legal review). It can still set a period for points history and missing-purchase reports, which
  have none since the founder's decision of 2026-12-16 (§1.1).
- **The accounting advisor:** how long statements, invoice photos and payout records are kept, and
  the statement and payout flow (before spec 031 merges).
- **OQ-01:** the legal entity, which real electronic invoices and plan billing wait for.
- **Spec 026:** whether the map pickers need `'unsafe-eval'` (SEC-29).
- Decided earlier: OQ-20 and OQ-28 (spec 004), OQ-21 ([ADR-0008](adr/0008-authentication-better-auth.md)),
  OQ-22 ([ADR-0009](adr/0009-mvp-hosting-and-transactional-email.md)).

---

*Change log:*
- 2026-12-08: updated for the commission network.
- 2026-12-16: points history and missing-purchase reports are kept with their Benefits code (founder's
  decision, audit finding SEC-P6-01); card billing added (§1.4).
