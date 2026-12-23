# Feature Specification: Host page speed, and three small fixes from the staging check (042)

**Feature Branch**: `042-host-page-speed`

**Created**: 2026-12-22

**Status**: In progress (the coordinator chose Part A's fix on 2026-12-22: option B for the four
pages, and only the needed messages per area)

**Input**: The coordinator's brief of 2026-12-22, after #152 passed on staging: first a signed-in
Lighthouse measurement of the four host pages spec 041 waived (implementation plan §2.5;
performance.md §6.2), then their cause and fix with LCP at the same 2.5 s; and three small fixes
from the staging check: the example guide's language, the sidebar's current entry, and the
calendar's old saved-filter key.

## Overview

| Part | What changes | Older requirements it changes |
|---|---|---|
| A | A signed-in Lighthouse check in CI on Inicio, Propiedades, Nueva propiedad and a house's guide editor; the pages drawn on the server, with their heading in the server's HTML and their first paint under 2.5 s; their simulated LCP a warning under the founder's waivers (FR-003, FR-015) | 041 Complexity Tracking (G-13 waiver); performance.md §6.2 |
| B | The public home's «Ver una guía de ejemplo» opens in the page's language | 014 US1 (the home's example link); 039 D2 |
| C | The sidebar shows the current page's entry on a short window | 041 FR-017 (the sticky foot) |
| D | The calendar's old saved-filter key is removed from the device | 041 FR-020 |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A host's main pages show their content quickly (Priority: P1)

A host opening Inicio, Propiedades, «Agregar propiedad» or a house's guide editor on a phone sees
the page's content, not a skeleton, within 2.5 s on Lighthouse's mobile profile. Today, signed in
with real data, these pages take 3.3–5.4 s.

**Why this priority**: These are the pages a host opens most; the founder waived their target in
#152 only until this measurement and fix exist.

**Independent Test**: Run the signed-in Lighthouse check against a seeded local stack: Inicio,
«Agregar propiedad» and the guide editor arrive with their heading in the server's HTML and have
FCP ≤ 2.5 s; the four pages have CLS ≤ 0.1 and accessibility ≥ 0.95, and their simulated LCP shows
as a warning at 2.5 s under the founder's waivers. Their TBT ≤ 200 ms is checked without the API,
as on `main` (FR-003, FR-015).

**Acceptance Scenarios**:

1. **Given** a seeded host signed in, **When** Lighthouse opens each of the four pages, **Then**
   Inicio, «Agregar propiedad» and the guide editor arrive with their heading and pass FCP, CLS and
   accessibility, Propiedades passes CLS and accessibility, and LCP and TBT show as warnings under
   the founder's waivers (FR-003).
2. **Given** a host of one workspace, **When** a page is drawn with their data, **Then** no other
   account can ever receive that data: nothing is cached between requests or accounts.
3. **Given** the API is slow or fails while the page is drawn, **When** the host opens the page,
   **Then** it loads as before (the skeleton, then the data), with no new error state.

---

### User Story 2 - The example guide speaks the page's language (Priority: P2)

A visitor on `/es` taps «Ver una guía de ejemplo» and the guide opens in Spanish; on `/en`, "See an
example guide" opens it in English, whatever the browser's language.

**Why this priority**: Seen on the staging check of 2026-12-22: the guide followed the browser.

**Independent Test**: With a stay link, open it with `?lang=es` from an English browser: the guide
is in Spanish. The public home's link carries the page's language.

**Acceptance Scenarios**:

1. **Given** a browser in English, **When** the visitor opens the example link from `/es`, **Then**
   the guide opens at its Spanish address.
2. **Given** a link with a language the guide does not have, or anything other than `es` or `en`,
   **When** it opens, **Then** the guide ignores it and picks the language as today.

---

### User Story 3 - The sidebar shows where you are (Priority: P2)

On a computer window about 750 px high, an administrator on «Usuarios» sees «Usuarios» marked in
the sidebar, above the foot, instead of hidden under it.

**Independent Test**: Open admin «Usuarios» at 1280 × 750 and 1024 × 640: the current entry's
bottom is above the foot's fade.

**Acceptance Scenarios**:

1. **Given** a sidebar taller than the window, **When** a page low in the menu opens, **Then** the
   sidebar scrolls just enough to show its entry; the page itself does not scroll.
2. **Given** a sidebar that fits, **When** any page opens, **Then** nothing moves.

---

### Edge Cases

- A host menu entry for managers only appears once the account loads; the sidebar checks again
  then.
- A guest who chose a language before still gets the link's language for that open, and can
  switch.
- An old saved-filter key holding anything at all is removed, and the workspace's own filters are
  untouched.

## Requirements *(mandatory)*

### Functional Requirements

**Part A: signed-in speed**

- **FR-001**: CI MUST run a signed-in Lighthouse check on `/es/home`, `/es/properties`,
  `/es/properties/new` and the guide editor of the seed's fullest house, against a freshly migrated
  and seeded database with synthetic accounts only, with CLS ≤ 0.1, accessibility ≥ 0.95 and, on
  all but Propiedades, FCP ≤ 2500 ms; LCP ≤ 2500 ms and TBT ≤ 200 ms show as warnings (FR-003).
- **FR-002**: The check MUST sign in by the email code (Mailpit), never with a stored session or
  real account, and wait until the seed's photos are ready before measuring.
- **FR-003**: The signed-in check MUST check CLS and accessibility on the four pages, and first
  contentful paint ≤ 2.5 s on Inicio, «Agregar propiedad» and the guide editor. Their simulated LCP
  MUST show as a warning at 2.5 s, under the founder's waiver of 2026-12-22 (Complexity Tracking;
  FR-014 gives the cause), with FR-015 blocking in its place. Propiedades' LCP stays under the
  founder's earlier waiver of the same day (spec 041's Complexity Tracking): its simulated LCP
  MUST show as a warning at 2.5 s, and the job MUST run it five more times with DevTools
  throttling, reporting the values and their spread without ever failing the job. Total blocking
  time MUST show as a warning at 200 ms in the signed-in check, under the founder's waiver of
  2026-12-22 (Complexity Tracking). `lighthouserc.json` MUST keep the four URLs as on `main`,
  checking their TBT, CLS and accessibility without the API. The job MUST print, for each run, the
  LCP element and how many µs after the first paint it was painted, the server's answer time and
  whether the page arrived drawn on the server, the CPU benchmark, long tasks and costliest
  scripts, without ever failing the job. performance.md §6.2 and spec 041's waiver MUST record
  which exception each page keeps. The job MUST use fixed Lighthouse versions and the median of at
  least three runs, and its real duration is reported.
- **FR-004**: The fix MUST NOT redesign the pages, lower the limit, or cache one account's data
  where another could read it. Only changes that make a page faster for a person count: nothing may
  hide, delay or shrink a page's photo so that Lighthouse picks another element. Propiedades gets
  at most three such ideas, each measured. If a page cannot reach 2.5 s, its numbers go to the
  coordinator, including the page on a throttled connection before and after FR-006; only the
  founder changes the target or the method, or keeps the exception.
- **FR-005**: Each area of the portal (host, admin, business, the sign-in pages, onboarding and the
  public pages) MUST send the browser only the message namespaces its pages use. A test MUST fail
  when a page uses a namespace its area does not send, or a message that is missing in Spanish or
  English.
- **FR-006**: The four pages MUST arrive drawn with the host's data, read on the server for that
  request:
  - the API's address comes from configuration, never from the request's `Host` or forwarded
    headers;
  - only GET, on a fixed list of paths, with ids that must be UUIDs, never following a redirect;
  - only the session cookie is forwarded, and it is never logged or put in an error;
  - one time limit of 1 s for the whole request; past it, or on any answer but a 200 with JSON,
    the page loads in the browser as before;
  - the page carries only what the browser receives today for that page and role: no protected
    codes, stay links or other hidden values, checked as «Invitado» too;
  - nothing is cached between requests or accounts;
  - only these four pages and the header are drawn with the account before the page is ready;
    every other page, and any form, still waits for it as before, so nothing typed early is lost.
- **FR-007**: The browser MUST use the server's data once, and only while it shows the same user in
  the workspace the data was read for; any later load fetches as before.
- **FR-008**: After signing out, a lapsed session, another account signing in or a workspace switch,
  neither the browser's Back button, the client router's cache nor the installed app may show
  another account's or workspace's page, even when both accounts share the workspace (an
  «Invitado» after its owner): every session change (signing in by code or passkey, signing out, a
  lapsed session) is a full page load, a workspace switch refreshes the router, and a host page
  restored from the browser's history loads again.
- **FR-009**: The server's read MUST NOT sign anyone out or shorten a session, including when the API
  renews the session on that read.
- **FR-013**: On Propiedades, the house photos on the first screen MUST load at once, the first of
  them at high priority; every other photo loads as it nears the screen. The server can't see the
  window, so it picks the count by the device the browser reports (`Sec-CH-UA-Mobile`, else "Mobi"
  in the user agent): 2 on a phone and 4 on a computer, the photos a phone and a computer window
  from 1280 px show whole (at 1024 × 768 two of the four are below the edge); with no hint, a
  phone's. A house without a photo keeps its band. The coordinator
  chose this on 2026-12-22, since what a person sees comes first: the photo arrives 0.8–1.1 s
  sooner on a throttled connection, while the simulated LCP, only a warning on that page, and the
  first paint each get 0.1–0.2 s slower (performance.md §6.2).
- **FR-014**: The guide editor's block thumbnails (48 px, decorative) MUST load lazily at low
  priority, in the photo's smallest stored size (640 px). Cause, from CI's reports of 2026-12-23:
  the editor's LCP is its heading, drawn on the server in every run, with the server's read in
  time. Lighthouse's simulation estimates a heading painted at the same microsecond as the first
  paint from the first paint's requests (0.9–1.2 s), and one painted later, even by 1 µs, from
  everything that finished before it. In two of three CI runs it was 1 µs later: 3.55 s and
  4.57 s, with 3 and 4 thumbnails raised to high priority. Locally, with the LCP moved 1 µs, the
  page measures 2.8–2.9 s even with no photos or video at all. The heading stays the largest
  element, so nothing hides it from Lighthouse (FR-004).
- **FR-015**: The signed-in job MUST fail when Inicio, «Agregar propiedad» or the guide editor
  arrives without its heading in the HTML the server sends. The check fetches each page itself,
  signed in with the session cookie, before Lighthouse's runs of that page, and looks for the
  heading as the server draws it with the host's data: «Inicio», «Nueva propiedad» and
  «{house} · Guía». It reads the response, not the page after its scripts: a page whose server
  read gave up arrives as the loading skeleton, which has no heading. This and FCP (FR-003) block
  while the founder's waiver keeps the three pages' LCP a warning. Shown locally on 2026-12-22
  with the whole job: with the server read pointed at a port that never answers, the three pages
  arrived without their heading and the job failed, though every Lighthouse assertion passed (the
  skeleton's first paint stayed at 0.94–1.26 s); on the normal build the three headings were there
  and the job passed.
- **FR-016**: The four pages the server draws (FR-006) MUST carry no `style` attribute in their
  HTML. The production CSP (SEC-11) takes styles only from the stylesheet and from `<style>`
  elements with the request's nonce, so the browser refuses every style attribute in a page the
  server drew, and hydration does not apply it again: the element stays as the stylesheet alone
  draws it. A navigation inside the app is not affected, because React then sets styles through
  the CSSOM, which the CSP allows; only a page loaded or reloaded directly shows it. Found on
  staging after this spec shipped: on a direct load «Próximos 14 días» drew its days on the left
  half and its stays under the wrong days, and the editor drew its photos at their full width, so
  the page scrolled sideways. Positions and sizes come from the stylesheet: the strip's days fill
  its grid two half days each, each bar takes classes from a fixed set for its first half day and
  the one after its last, and the grid puts each bar on the first row where it fits, in arrival
  order; the editor's photos, step photos and videos fit their card by a rule. The e2e spec
  `host-server-styles` loads the four pages directly, signed in, at 1280 px, with three stays in
  the 14 days and two photos 1600 px wide in the first block, before and after publishing, and
  fails on a style attribute in the HTML, a style the CSP refuses, a page wider than the window or
  a bar off its days. The signed-in job also fails when the seed's data, a video included, brings
  a style attribute into any of the four pages' HTML.

**Part B: the example guide's language**

- **FR-011**: The guide MUST accept `lang=es` or `lang=en` on a stay link (`/s/{token}`) and on a
  house link (`/g/{id}`) and open that language's address; any other value is ignored. A language
  in the link's path wins. The public home's example link MUST carry the page's language.

**Part C: the sidebar**

- **FR-010**: From 1024 px, when the sidebar is taller than the window, it MUST scroll so the
  current page's entry sits above the foot and its fade, in the host, admin and business frames.
  Only the sidebar scrolls.

**Part D: the old calendar key**

- **FR-012**: The calendar MUST remove the key every workspace shared before spec 041
  (`guidesk.calendar.filters`) when it loads its filters.

### Key Entities

- None. No migration and no contract change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Inicio, «Agregar propiedad» and the guide editor arrive with their heading in the
  server's HTML and have a signed-in FCP ≤ 2.5 s in CI, three runs each. Their LCP and
  Propiedades' are measured and shown as warnings until the founder's waivers end (FR-003,
  FR-015). With DevTools throttling, locally, the three pages' LCP medians are 1.85, 1.84 and
  2.04 s (5 runs each, 2026-12-22).
- **SC-002**: From `/es` and `/en`, the example guide opens in that language from a browser set to
  the other one.
- **SC-003**: At 1280 × 750 and 1024 × 640, admin «Usuarios»'s entry is fully above the foot.

## Assumptions

- The staging example link (spec 039 D2) is a stay link; the house link takes `lang` too.
- The founder's comments from their staging review of 2026-12-22 join this spec when they arrive.
