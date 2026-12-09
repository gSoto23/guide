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
| **Restricted** | Door, gate, keybox and alarm codes; Wi-Fi passwords; iCal feed URLs (they carry the calendar's secret); host payout details (IBAN, SINPE Móvil number); auth secrets; stay link tokens and confirmation codes (spec 004); the iCal export token; third-party API keys (SST secrets) | Field-level envelope encryption with keys outside the database (SEC-06). Never sent to the LLM or embedded; a detector masks codes typed into AI inputs (spec 003 research R5). Revealed only through gated flows. A host may make one property's Wi-Fi password public, so anyone with the guide link sees it (spec 003 FR-021, 2026-11-17 clarification); it is then stored readable and is Internal for that property. | Never logged, in any form | Until the host deletes it, replaces it or closes the account |
| **Confidential** | Guest names, stay dates, chat messages; host and business account data; agent traces; the network data in §1.1 | Encrypted at rest; RLS per workspace or per business; minimum PII sent to the LLM | Personal data scrubbed from logs, traces, and error reports | Messages and traces anonymized or deleted 12 months after checkout, to be confirmed by the legal review (OQ-35); network data as in §1.1 |
| **Internal** | Non-sensitive property facts, configuration, analytics aggregates, business settings | Encrypted at rest; RLS | Allowed | While the account is active |
| **Public** | Published, non-sensitive guide sections; published business listings (name, category, address, hours, photos, offer) | Served from the CDN behind an unguessable link; not indexed | Allowed | Until unpublished |

### 1.1 Network data

| Data | Class | Who sees it | Storage and handling | Retention (initial proposal) |
|---|---|---|---|---|
| **Invoice photos** | Confidential | The business that registered the purchase (P5) and Guidesk staff (A4). Never the host or the guest | Downscaled in the browser; uploaded through a presigned URL; checked, re-encoded and stripped of metadata; private bucket; short-lived signed reads (SEC-25). Never sent to the LLM, emails or analytics | 24 months after the purchase, or longer while an audit warning or a dispute about it is open; then deleted. To be confirmed by the accounting advisor and OQ-35 |
| **Purchase locations** (latitude, longitude, accuracy of the cash-desk phone) | Confidential | Staff (A4). The business sees only that the location was saved | Captured by the browser at registration, which needs it (C18); stored on the purchase; compared with the business's pin | 12 months after the purchase; then the coordinates are deleted and only the audit result stays |
| **Payout details** (IBAN or SINPE Móvil number) | **Restricted** | The workspace's owners and admins, masked. Staff, masked, except in the logged bank export | Field-level encryption through `packages/vault`; a masked hint stored apart for display (SEC-26) | Until the host replaces or deletes them, or closes the account. Payout records keep only the masked hint |
| **The guest's WhatsApp number, as a business sees it** | **Not stored by Guidesk** | The business, only when the guest chooses to write to it | The guest opens WhatsApp from a `wa.me` link and sends the message. Guidesk never receives, stores or logs the number, and the booking link carries no guest data (SEC-30) | Outside Guidesk: the business holds it in its own WhatsApp |
| **Points history** (the points ledger of each Benefits code) | Confidential | The guest with the code (G6); a souvenir shop sees only the balance at redemption (P4); staff | Append-only entries with no colón value ([ADR-0012](adr/0012-commission-ledger-and-statements.md)); no guest name in any business view | 12 months after the code expires; redemptions listed on a statement keep their amounts |
| **Purchases and code validations** | Confidential | The business (its own); the host as earnings per property (H12); staff | Offer snapshot, amounts in colones, both times, the registering access; one purchase per validation (SEC-23, SEC-24) | As long as accounting and tax law require for the statements they support, to be confirmed by the accounting advisor |
| **Bookings** | Confidential | The business; the guest with the code (G7); staff | Date, time, people, a short note and the status; no guest name | 12 months after the booking date |
| **Missing-purchase reports** | Confidential | Staff | The business, date, approximate amount and an optional note | 12 months after they are closed |
| **Statements, host earnings and payouts** | Confidential | The business (its statements; past months for owners only); the host (its earnings and payouts); staff | Append-only ledgers and one statement per business and month (ADR-0012) | As long as accounting and tax law require, to be confirmed by the accounting advisor |
| **Business accesses** (email, role) | Confidential | The business's owner and staff | Created by staff only | While active; removed accesses are deleted after 30 days, and the records they made keep only an ID |
| **Purchases waiting in the offline queue** | Confidential, on the business's phone | Whoever holds that phone and browser | IndexedDB until the server confirms them ([ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md)); not encrypted by the app, so the phone's lock protects them | Deleted from the phone when sent; lost if the browser data is cleared |
| **Admin audit log** (`admin_action`) | Confidential | Staff | Append-only (SEC-27); before and after values never hold restricted values in clear | The same as the security log (SEC-16) |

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
| SEC-02 | **Token hygiene.** On first visit, exchange the URL token for an `HttpOnly`, `Secure`, `SameSite=Lax` cookie scoped to the guide origin, then redirect to a clean URL. Send `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`. Use no sequential or guessable identifiers. *Implemented in spec 004: the exchange page never looks the token up; its script posts it and replaces the history entry, so link previews create no session; the cookie is `__Host-guidesk_guest` (only its hash is stored); the guide's own CloudFront distribution routes `/api/v1/guest/*` to the API so the cookie stays host-only.* *Commission network: the Google Maps frame sets `referrerpolicy="origin"`, so only the guide's origin leaves (SEC-29); `wa.me`, Uber and map links carry no token.* | MVP |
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
| SEC-20 | **Privacy by default.** Data minimization: the guide asks guests for no contact data. A guest who books at a business or asks the host for an extra by WhatsApp or email sends the message from their own app, and Guidesk never stores their number or address. Retention schedule per data class (§1, §1.1). Export and deletion requests completed within 30 days (NFR-04). Send the LLM only the guest data a reply needs, and review the provider's retention options. *Spec 006: push payloads carry only the property name, a short reason, and a portal link, never guest text, codes, or contact data; jobs carry IDs only and the worker renders the text. The VAPID keys are deployment secrets (`VapidPublicKey`, `VapidPrivateKey`); without them push is off and email still arrives.* *Spec 008: add-on requests keep the guest's optional note (up to 300 characters, the field says not to include contact details); alerts and push carry the property and extra names only, never the note; requests are deleted 12 months after their stay's checkout, and the daily counts carry no personal data.* *Retired 2026-12-08: the copilot's 30-day retention and the presence rows (spec 006; removed by ADR-0015).* | MVP |
| SEC-21 | **Payments (plan billing).** Only the gateway's hosted page or tokenization collects card data (Tilopay's hosted payment page or tokenization; never its server-to-server mode, which needs PCI certification), so Guidesk stays in the smallest PCI DSS scope (SAQ A). A charge counts only after server-side verification of the gateway's event, never from a browser redirect alone, and charges move through an idempotent state machine. The gateway's fraud tools and rate limits on card forms counter card testing. The simulated adapter charges nothing and is refused in production. Applies to monthly plan charges from spec 034 ([ADR-0007 amendment](adr/0007-tilopay-initial-payment-provider.md)). *Retired 2026-12-08 (ADR-0015): the guest extras checkout, split settlement and host payout onboarding, and host refunds of spec 013.* | Network (spec 034) |
| SEC-22 | **Benefits code guessing.** Codes are a zone prefix plus 8 random symbols from a 30-symbol alphabet without look-alikes (about 6.6 × 10¹¹ per prefix), from a cryptographic generator, never derived from a link, a stay ID or an access code ([ADR-0014](adr/0014-benefits-code-format-and-rate-limits.md)). Only signed-in business accesses can validate; `/v/{code}` without a session leads to sign-in and reveals nothing. Starting limits, tuned in specs 028 and 029: 30 validations per access per 10 minutes; 5 unknown codes in 15 minutes lock that access for 15 minutes; 20 unknown codes in 24 hours pause the whole business for 24 hours, and a second pause within 7 days waits for staff. Every lockout writes an audit warning (A4), and every attempt is a `code_validation`. A result shows valid or not, valid until, the zone and the offer, never the guest's name, a guide link or an access code. Redeeming points always starts with an online validation. | Network (specs 028, 029) |
| SEC-23 | **Purchase integrity.** A purchase follows an online validation of a valid code, and needs the total before the discount, an invoice photo and the phone's location (no location, no purchase, C18). It keeps the offer's snapshot ([ADR-0012](adr/0012-commission-ledger-and-statements.md)), the access that registered it and both times. The business can correct it within 30 minutes; later, only staff can, and that is logged (SEC-27). The A4 audit raises warnings, never suspensions: more than 5 purchases a day on one code, more than 15 in one validity, or 2 at the same business within 10 minutes. Staff review invoices against the photo, amount and location, with «Pedir aclaración»; the location is compared with the business's pin; confirmed bookings without a purchase and guests' missing-purchase reports feed the same audit. A business pays commission on every purchase it registers, so faking one costs it money; the audit targets collusion with a host. A points redemption never takes a balance below zero. | Network (specs 029, 033) |
| SEC-24 | **Offline purchase replay.** One purchase per validation (a unique key). The offline queue sends the validation ID as the idempotency key, and a repeat returns the stored purchase. If another phone already registered that validation, the queued purchase is refused. Only a signed-in access of the business that made the validation can send it. The server stores the device time and the received time; A4 flags «Llegó tarde» after 2 hours, and a device time before the validation or after the arrival. Validation always needs a connection ([ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md)). The queue holds at most 20 purchases or 10 MB per phone. | Network (spec 029) |
| SEC-25 | **Invoice photo uploads.** The browser downscales each photo to a long edge of 1,600 px and at most 500 KB. Uploads use presigned URLs bound to one validation, with a short expiry, an allowlisted content type (JPEG or WebP) and a server-side size limit (starting value 1 MB). The file processor checks the magic bytes, re-encodes the image and strips its metadata (EXIF, including GPS); the purchase's location comes only from the browser at registration. Photos are scanned like other uploads, kept in a private bucket and read only through short-lived signed URLs, by the business that registered the purchase (P5) and by staff (A4). Never public, never in emails, never sent to the LLM. | Network (spec 029) |
| SEC-26 | **Payout details.** The IBAN or SINPE Móvil number is restricted data, encrypted through `packages/vault` (SEC-06), with a masked hint stored apart for display; after saving, nobody sees the full value on screen. Only owners and admins of the workspace can change it, after step-up re-authentication within the last 10 minutes (SEC-05). Every change emails the workspace's owners and writes a security event (SEC-16). Staff see the masked hint; the full value is decrypted only by the bank export, which needs staff step-up and writes who exported what and when to the admin audit log (SEC-27). Payout details never reach logs, LLM prompts or analytics. | Network (spec 031) |
| SEC-27 | **Staff accounts and the admin audit log.** A Guidesk staff role, separate from workspace roles and business accesses, checked on the server for every admin route and endpoint. Staff sign in with a passkey, and their sessions are short (starting value: 12 hours, set in spec 027). Writes on money and access need a passkey step-up within the last 10 minutes: offer versions and commissions, plans and custom limits, top-ups and their corrections, business accesses, the AI-help cap, demo accounts, taking a business out of the network (spec 027), and later marking a statement or payout paid and the bank export. The business profile, photos and souvenirs need only the 12-hour passkey sign-in (founder decision of 2026-12-09, recorded as an exception to standards A-03 in spec 027). Every staff write records who, what, when and the before and after values in `admin_action`, an append-only table the application role cannot update or delete; restricted values never appear in it in clear. Staff read invoice photos only through signed URLs, and never see access codes or a host's guide chat without the host's consent (SEC-15). | Network (spec 027) |
| SEC-28 | **Authorization per role across tenants (IDOR).** Two kinds of tenant: host workspaces and businesses. Every new table has RLS: workspace rows by `workspace_id`, business rows by `business_id` for business accesses, and staff through their own policies; `pnpm lint:rls` covers them. Every endpoint checks the role against the matrix in §5. The code validation (SEC-22) is the only read across tenants, through one narrow query. Integration tests prove, for each role and tenant, that another workspace or business can neither read nor write. Identifiers are random UUIDs, never sequential. | Network (specs 027 to 033) |
| SEC-29 | **Per-route third-party exceptions (Google Maps).** As recorded in [ADR-0011](adr/0011-google-maps-recorded-third-party-exception.md): the guide adds `frame-src https://www.google.com` only on G1 and G5, with a lazy iframe that sets `referrerpolicy="origin"` and no script exception. The portal sends a picker CSP variant only on the H4 manual entry, H5 house data and A2 routes; it starts without `'unsafe-eval'` (added only if proven needed, and then recorded in the ADR) and narrows Google's hosts from the staging CSP reports, which are collected and watched. `geolocation=(self)` only on the picker routes and the provider panel's purchase routes (P3, and P6 «Vinieron: registrar»); every other route keeps `geolocation=()`. The keys are restricted by HTTP referrer and by API, stored as SST secrets, with a daily quota and a budget alert. Header tests prove every other route keeps the default policies. | Network (spec 026) |
| SEC-30 | **Booking links.** Each WhatsApp booking gets a link `/r/{token}` with a random token of at least 128 bits. Opening it needs a signed-in access of the booking's business; any other session sees "not found". Confirming, proposing another time, declining or registering the visit needs that access. The prefilled WhatsApp message carries the booking data, the code and the link, never the guest's name. Bookings are possible only on dates while the code is valid. | Network (spec 030) |
| SEC-31 | **Limits on guest and public writes.** Bookings (G9), extras requests (G7), missing-purchase reports (G6) and the W2 «Quiero sumarme» form are rate-limited per guide session, per stay or code, and per hashed network address, with length limits on every text field and text rendered as text. Reports and join requests reach staff only. Starting values are set by the specs that build them. | Network (specs 026, 028, 030, public pages) |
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
| **Host invitado** (role value `agent`) | Passwordless sign-in | The workspace without earnings, payout details or access codes | Guides, stays, extras approvals | Earnings, payout details, access codes |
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
  (legal review).
- **The accounting advisor:** how long statements, invoice photos and payout records are kept, and
  the statement and payout flow (before spec 031 merges).
- **OQ-01:** the legal entity, which real electronic invoices and plan billing wait for.
- **Spec 026:** whether the map pickers need `'unsafe-eval'` (SEC-29).
- Decided earlier: OQ-20 and OQ-28 (spec 004), OQ-21 ([ADR-0008](adr/0008-authentication-better-auth.md)),
  OQ-22 ([ADR-0009](adr/0009-mvp-hosting-and-transactional-email.md)).

---

*Change log:*
- 2026-12-08: updated for the commission network.
