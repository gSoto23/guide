# Feature Specification: Host portal v2, finish (032c)

**Feature Branch**: `032c-host-portal-v2-finish`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "032c Host portal v2 finish (the last part of n7 in
docs/plans/commission-network-implementation.md; UI plan docs/plans/commission-network-ui-integration.md
H13 Analítica and H14 Ajustes; scope recorded in specs/032b-guide-builder-v2/spec.md Clarifications,
Session 2026-12-14)."

## Overview

Specs 032 and 032b rebuilt the host's daily screens and the guide builder. Four things are left
from the pages doc that the founder approved on 2026-12-08, plus what the staging checks of 032b
turned up:

- **H13 Analítica** still shows the metrics of the old product: escalations, the automatic rate
  and a table per house. It shows nothing about the network of businesses, which is how Guidesk
  and the host now earn.
- **H14 Ajustes** is still a hub of seven icon cards, each opening its own page.
- **The preview** (H7) shows the check-in card and every block's content. It does not show the
  guest page as a guest sees it: the cover, Wi-Fi, «Cómo llegar» with the map, the Benefits card
  and the «Tu guía» tiles (founder, 2026-12-14: «agregamos a 032c»).
- **Builder details** found on staging:
  - the browser's own confirm box;
  - «cambios sin publicar» that stays after a change is undone;
  - a guide score on the house grid that lags behind the guide page;
  - two names for the same block.

This spec builds:

- **H13 Analítica**: the guide's value for guests, opens per day, the network's numbers and the
  businesses where guests buy most.
- **H14 Ajustes**: one page with three cards (Asistente, Plan, Equipo) and rows for Cuenta and
  Seguridad.
- **The whole guest page in the preview**, for the three guest views.
- **The builder details** above.

It is the last part of n7 (spec 032, host portal v2).

## Clarifications

### Session 2026-12-14

Ten questions went to the coordinator for the founder, each with a recommendation. The founder
answered on 2026-12-14: «todas como recomienda». Every question below is decided as recommended.

- Q1: Does the preview show the real Google map? → Recommended: yes. The preview page joins the
  recorded Maps exception (ADR-0011), and nothing else changes about Maps. *(founder: as recommended)*
  The Google Maps keys are still a founder gate. Until they exist, the preview degrades as the
  guest page does: the address and the map pills, with no map frame.
- Q2: Which names do the blocks keep? → Recommended: the builder's names everywhere: on guest
  tiles, block pages, the chat's source chip and analytics. These are «Bienvenida y check-in»,
  «Electrodomésticos y cómo usarlos», «Recomendaciones locales» and «Emergencias y contactos»,
  as the approved UI plan names them. English names change to match. *(founder: as recommended)*
- Q3: What is «Aperturas por reserva»? → Recommended: opens of stay links in the period ÷ stays
  that checked in during the period, with «X de Y estadías abrieron la guía» under it. *(founder: as recommended)*
- Q4: What do «Preguntas sin respuesta» and «respondidas %» count? → Recommended: Preguntas'
  rule for "couldn't answer", over the period; respondidas % is the share of all guest questions
  in the period that the chat answered. *(founder: as recommended)*
- Q5: What happens to the sections the design doesn't list? → Recommended:
  - «Sobre qué preguntaron» and «Solicitudes de extras» stay, below «Red de comercios».
  - The table per house goes, because the house filter replaces it.
  - The house analytics page redirects to Analítica with that house chosen.
  - Escalation reasons and the automatic rate go, as designed.
  *(founder: as recommended)*
- Q6: What do the Asistente card's «Contactos» hold? → Recommended: the account's urgent phone,
  WhatsApp number and email for orders, plus «A quién avisar». Extras keeps a summary with a
  link to Ajustes. *(founder: as recommended)*
- Q7: Where are «Idiomas de la guía» set? → Recommended: per house, in «Editar datos de la casa»,
  as today; Ajustes shows no languages field. *(founder: as recommended)*
- Q8: Is there a workspace logo? → Recommended: not yet. Cuenta gets the workspace name; a logo
  waits for a later spec. *(founder: as recommended)*
- Q9: Where do the workspace page's other actions go? → Recommended: into Cuenta, under «Espacio
  de trabajo». These are ownership transfer, leaving, deleting and restoring, with the same roles
  and confirmations as today. *(founder: as recommended)*
- Q10: What does the Plan card show before spec 034? → Recommended:
  - The account's plan, «Respuestas de IA: X de Y este mes» with a bar, and the top-ups.
  - Plans per house and the card on file come with 034.
  - The plan, assistant and members pages redirect to their cards.
  - An invitado sees Asistente read-only, and no Plan or Equipo, as today.
  *(founder: as recommended)*

Decided without a founder question (the coordinator confirmed these on 2026-12-14):
- The preview's Benefits card shows a sample code and never a guest's live code.
- Codes stay masked.
- The preview never records opens or counts chat replies.
- Network numbers in Analítica count by the day Guidesk recorded each purchase, in Costa Rica
  time.
- An invitado never receives «Tus ganancias».

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See what the guide and the network bring (Priority: P1)

A host opens «Analítica». The page shows:
- how often guests open the guide;
- how many of their questions the chat answers, and how many it couldn't;
- how guide opens moved day by day;
- what the host's guests bought in the network and what the host earned;
- the businesses where they buy most.

The host can narrow it to one house and to the last 7, 30 or 90 days.

**Why this priority**: the network is the business model. Analítica is where the host sees that
the guide is used and that it earns, which is the reason to keep the guide complete and shared.

**Independent Test**: With seeded stays, opens, questions and network purchases, open «Analítica».
Check every number against the seed. Choose one house and 7 days, and check that the numbers
change to match. Sign in as an invitado and check that «Tus ganancias» is absent from both the
page and the response.

**Acceptance Scenarios**:

1. **Given** an owner with houses and activity, **When** they open «Analítica», **Then**:
   - the title is «Analítica»;
   - the filters read «Todas las propiedades ▾ · Últimos 30 días ▾»;
   - the sections, in order, are:
     - «Valor de la guía»
     - «Aperturas de la guía por día»
     - «Red de comercios»
     - «Comercios donde más compran tus huéspedes»
     - «Sobre qué preguntaron»
     - «Solicitudes de extras»
2. **Given** «Valor de la guía», **When** the host reads it, **Then** it has three tiles:
   - «Aperturas por reserva», with «X de Y estadías abrieron la guía»;
   - «Preguntas respondidas», as a percentage;
   - «Preguntas sin respuesta», with «Ver en Preguntas ›».
3. **Given** the chart, **When** the host reads it, **Then**:
   - it shows one point per day of the period, with the period's total and its busiest day as
     text;
   - a screen reader user can read the same numbers as a table.
4. **Given** «Red de comercios», **When** an owner or admin reads it, **Then** it shows four
   tiles:
   - «Compras», a count;
   - «Ventas en la red», in colones;
   - «Ahorraron», in colones;
   - «Tus ganancias», in colones.
5. **Given** the same page, **When** an invitado opens it, **Then** «Tus ganancias» is not shown,
   and the data the page receives does not include it.
6. **Given** purchases in the period, **When** the host reads «Comercios donde más compran tus
   huéspedes», **Then** up to five businesses are listed by number of purchases, most first, as
   bars with the count in text.
7. **Given** the house filter, **When** the host chooses one house, **Then** every section counts
   only that house, and the choice stays in the address so a reload or shared link keeps it.
8. **Given** a link to a house's old analytics page, **When** it is opened, **Then** it lands on
   «Analítica» with that house chosen.
9. **Given** an account with no activity in the period, **When** the host opens the page,
   **Then**:
   - each section shows an empty state instead of zeros that look like data;
   - «Aperturas por reserva» shows «—» with «Sin estadías en este periodo».

---

### User Story 2 - Manage the assistant, plan and team on one page (Priority: P1)

A host opens «Ajustes» and finds everything on one page:
- the assistant's tone, instructions and contacts;
- the plan and how much of it is used;
- the team.

Two rows under the cards lead to «Cuenta» and «Seguridad». The workspace name and the actions on
the whole account now live in «Cuenta».

**Why this priority**: today each setting is a separate page behind an icon card, and the
contacts the assistant uses live in Extras. One page makes the settings that shape every guest's
answers easy to find.

**Independent Test**: As an owner, open «Ajustes»:
- change the tone and the instructions and save;
- change the urgent phone and save;
- invite a member.

Open each old address (plan, assistant, members, workspace) and check that it lands on the right
card or section. Then repeat as an invitado: the assistant is read-only, and there is no Plan or
Equipo.

**Acceptance Scenarios**:

1. **Given** an owner, **When** they open «Ajustes», **Then** they see:
   - «Ajustes» and «Asistente, plan, equipo, cuenta y seguridad»;
   - the cards Asistente, Plan and Equipo, in two columns on a desktop and stacked on a phone;
   - then the rows «Cuenta ›» and «Seguridad ›».
2. **Given** the Asistente card, **When** the owner reads it, **Then** it shows:
   - «Tono» as a two-option control, «Cercano» or «Formal»;
   - «Instrucciones», with today's limit and counter;
   - «Contactos»: the urgent phone, the WhatsApp number and the email for orders, each with
     today's on/off choice;
   - «A quién avisar»: everyone, or chosen members;
   - the note «El chat responde solo con la guía…».
3. **Given** changes in the Asistente card, **When** the owner saves, **Then**:
   - every change in the card is saved and «Ajustes guardados.» is announced;
   - a field that fails validation is marked with its message, and the rest of the host's input
     is kept.
4. **Given** the Plan card, **When** an owner reads it, **Then** it shows:
   - the plan's name;
   - «Respuestas de IA: X de Y este mes» with a bar;
   - the houses and seats used;
   - any top-up balance;
   - when the count renews;
   - a «Detalles del plan» section with what counts as a reply and how to change the plan.
5. **Given** the Equipo card, **When** an owner reads it, **Then** it shows:
   - «+ Invitar»;
   - the members with their roles and actions, and pending invitations;
   - the note «Un invitado atiende preguntas y solicitudes y ve la analítica; no ve códigos de
     acceso ni Ganancias.»
6. **Given** an invite or a role change, **When** the owner confirms it, **Then** the same
   re-authentication as today is asked for before it takes effect.
7. **Given** «Cuenta», **When** an owner opens it, **Then**:
   - below today's account settings sits «Espacio de trabajo», with the name and the ownership
     transfer, leave and delete actions;
   - each action follows today's roles and confirmations;
   - when the account is pending deletion, the restore action shows there.
8. **Given** an old address (`/settings/plan`, `/settings/assistant`, `/settings/members`,
   `/settings/workspace`), **When** it is opened, **Then** it lands on the matching card of
   «Ajustes», or on «Espacio de trabajo» in «Cuenta».
9. **Given** an invitado, **When** they open «Ajustes», **Then**:
   - the Asistente card shows the settings without editing or saving;
   - the Plan and Equipo cards are absent;
   - «Cuenta» and «Seguridad» are present.
10. **Given** Extras, **When** the host reads «Cómo te llegan los pedidos», **Then** they see:
    - which channels are on;
    - «Cambiar en Ajustes ›», which opens the Asistente card.

---

### User Story 3 - Preview the whole guest page (Priority: P2)

From the builder, the host opens «Vista previa» and sees the guest page as each guest sees it:
- the cover;
- the check-in card;
- Wi-Fi;
- «Cómo llegar» with the map and the buttons for Google Maps, Waze and Uber;
- the Benefits card;
- the «Tu guía» tiles.

They switch between the stay link, the property link and outside a stay, between Spanish and
English, and between the draft and the published guide. A tile opens that block's page, as for a
guest.

**Why this priority**: hosts check their guide through the preview before they share the link.
Showing only the blocks hides the parts guests see first.

**Independent Test**: For a house with a pin, a cover, Wi-Fi, an access method and published
blocks, open the preview:
- In each view, compare it with the real guest page for the same state.
- Open a tile and go back.
- Check that no access code value and no live Benefits code reach the page.
- Check that the house's open count did not move.

**Acceptance Scenarios**:

1. **Given** the preview with «Huésped con enlace de estadía», **When** it loads, **Then** the
   guest home shows:
   - the bar with the house name, the language menu and Emergencias;
   - the cover with the name and zone;
   - «Tu estadía» with sample dates;
   - the check-in card: times, a row per access method, the check-in note, and the steps link
     when the block has steps;
   - Wi-Fi;
   - «Cómo llegar»;
   - the Benefits card;
   - the «Tu guía» tiles;
   - «Servicios extra» when they are visible;
   - the footer;
   - the tab bar.
2. **Given** the stay view, **When** the check-in card shows a code slot, **Then** it shows
   «••••» and a «Mostrar código» button that does nothing in the preview. No code value is ever
   sent.
3. **Given** «Enlace de la propiedad», **When** it loads, **Then**:
   - code slots read «El código se ve con tu enlace de estadía.»;
   - the stay card is absent;
   - the Benefits card shows its sample code.
4. **Given** «Fuera de una estadía», **When** it loads, **Then**:
   - code slots read «Tu estadía terminó.»;
   - the note «Los bloques y el chat se ven igual que durante la estadía.» shows.
5. **Given** a house with a pin, **When** the preview shows «Cómo llegar», **Then** it shows:
   - the printed address with «Copiar»;
   - the migration-form note;
   - the house's map;
   - the Google Maps, Waze and «Pedir Uber» buttons.
   The buttons open the same places they open for a guest.
6. **Given** a house without a pin, **When** the preview shows «Cómo llegar», **Then** it shows
   the address and the buttons a guest gets without a pin, and no map.
7. **Given** a tile, **When** the host opens it, **Then**:
   - the block's page shows every item a guest sees, including steps and documents;
   - a back link returns to the guest home.
8. **Given** «Contenido: Borrador», **When** the host previews, **Then** the page shows the
   unpublished changes. With «Publicado» or a version, it shows that content.
9. **Given** the preview, **When** the host uses the guest's chat tab, an extras request or a
   Benefits link, **Then** nothing is sent. The test chat beside the preview (a sheet on a
   phone) stays the way to try the chat.
10. **Given** any view, **When** the preview loads, **Then**:
    - no guide open is recorded for the house;
    - no reveal is logged;
    - no reply counts toward the month.

---

### User Story 4 - A builder that tells the truth (Priority: P3)

While editing a guide, the host:
- confirms removals and restores in the app's own dialog;
- sees «cambios sin publicar» only when the guide really differs from what guests see;
- sees the same guide score on the house grid as on the guide page.

**Why this priority**: these are small, but on staging each one made the host doubt what the
builder said.

**Independent Test**:
- Move a block down and back up: «cambios sin publicar» clears.
- Remove an item: the app's dialog asks, and Escape cancels.
- Publish a shared block that fills a missing topic: the house grid's score changes at once.

**Acceptance Scenarios**:

1. **Given** any action that today opens the browser's confirm box, **When** the host starts it,
   **Then** the app's own dialog opens instead. The dialog names the action and has «Cancelar»
   and a button that says what will happen. The actions are:
   - removing an item or a block;
   - restoring a version;
   - unpublishing;
   - deleting or making public a protected field;
   - removing a member;
   - deleting the account.
2. **Given** the dialog, **When** the host presses Escape or «Cancelar», **Then** nothing changes
   and focus returns to the button that opened it.
3. **Given** a published guide, **When** the host changes something and then changes it back,
   **Then** «cambios sin publicar» clears. Examples: the order of blocks, a text, an item.
4. **Given** a published guide with no differences, **When** the host opens the builder, **Then**
   «cambios sin publicar» is absent, and publishing says there is nothing new.
5. **Given** a shared block that fills a missing topic for several houses, **When** it is
   published, **Then** each house's score on the house grid and in «Guía sin terminar» shows the
   new value right away.
6. **Given** a house fact that the score counts (such as the check-in time), **When** the host
   changes it, **Then** the house grid shows the new score right away.

---

### User Story 5 - One name per block (Priority: P3)

A host sees a block's name in the builder. A guest sees the same name on the tile and on the
block's page, and the chat's source chip uses it too. Analítica's topics use the same names.

**Why this priority**: on staging the host read «Bienvenida y check-in» in the builder and
«Llegada y acceso» in the chat's chip, and thought it was another block.

**Independent Test**: For each standard block, compare its name in the builder, in the preview,
on the guest page, in the chat's chip, in the test chat's chip and in Analítica's topics. Do this
in Spanish and in English.

**Acceptance Scenarios**:

1. **Given** the arrival block, **When** it appears anywhere a guest or the host sees it, **Then**
   it reads «Bienvenida y check-in» («Welcome and check-in» in English).
2. **Given** the appliances, recommendations and emergency blocks, **When** they appear, **Then**
   they read «Electrodomésticos y cómo usarlos», «Recomendaciones locales» and «Emergencias y
   contactos», with matching English names.
3. **Given** a chat answer that cites a block, **When** the guest or the host's test chat shows
   the source, **Then** the chip uses the block's name.
4. **Given** a block the host added and named, **When** it appears, **Then** it keeps the host's
   name.

---

### Edge Cases

**Analítica**
- A house filter that names a removed house of the account shows that house's history, with
  today's note that the house was removed. A house of another account is not found.
- The period changes while the page is loading: only the latest choice's numbers show.
- Stays that checked in during the period but whose guide was never opened count in «Y» and not
  in «X».
- A purchase that was later cancelled does not count. A corrected purchase counts once, with its
  corrected amount.
- Earnings corrections in the period count in «Tus ganancias», even when their purchase was
  earlier.
- A purchase made with a code of a stay at a removed house still counts for the account, and for
  that house when it is chosen.
- A period where only some days have opens: the chart shows zero on the other days.

**Ajustes**
- Two members save the Asistente card at the same time: the second is told the settings changed
  and keeps their text, as today.
- The owner is the only member: the Equipo card shows the invite and the note, with no list.
- The account is pending deletion: «Ajustes» shows a banner that links to the restore action in
  «Cuenta».
- The invite reaches the seat limit: the card says so and links to «Detalles del plan».

**Preview**
- The house has no cover, no Wi-Fi or no access method: the preview leaves those parts out, as
  the guest page does.
- The house is not in a country with network offers: the Benefits card is absent, as for a
  guest.
- The guide has never been published and the host chooses «Publicado»: the preview says there is
  nothing published yet, as today.
- The map can't load: the address and buttons still show.

**Builder and names**
- A guide that was never published shows its draft status, not «cambios sin publicar».
- The host opens the dialog and the item is removed by someone else meanwhile: confirming reports
  that it is already gone.
- An unnamed custom block reads «Más información» for guests, as today.

## Requirements *(mandatory)*

### Functional Requirements

**H13 Analítica**

- **FR-001**: Analítica MUST offer a house filter («Todas las propiedades» or one house of the
  account) and a period filter (last 7, 30 or 90 days; 30 by default). Both choices MUST be kept
  in the page address. *(2026-12-16, spec 038 FR-028: both sit beside the page's title.)*
- **FR-002**: «Valor de la guía» MUST show three numbers for the period and the chosen houses:
  - «Aperturas por reserva»: stay-link opens divided by the stays that checked in during the
    period, with «X de Y estadías abrieron la guía», where X is those stays that opened their
    link;
  - «Preguntas respondidas»: the percentage of guest questions that the chat answered;
  - «Preguntas sin respuesta»: guest questions the chat couldn't answer, by Preguntas' rule, with
    a link to Preguntas for the same house.
- **FR-003**: «Aperturas de la guía por día» MUST show guide opens per day for the period as a
  line, along with:
  - the total and the busiest day, as text;
  - a table with the same numbers for assistive technology.
  Days are counted in each house's time zone. *(2026-12-16, spec 038 FR-029 to FR-031: four tiles
  open the page (openings with the day's average, stays that opened it, questions answered and the
  earnings, or the purchases without that permission), then one chart card, then the topics beside
  «Red de comercios» and «Extras».)*
- **FR-004**: «Red de comercios» MUST show, for purchases made with the account's benefit codes
  that Guidesk recorded in the period, in Costa Rica time:
  - «Compras»: the number of purchases that are not cancelled;
  - «Ventas en la red»: the total of those purchases;
  - «Ahorraron»: the total the guests saved;
  - «Tus ganancias»: the account's earnings recorded in the period, corrections included.
  Amounts MUST be whole colones.
- **FR-005**: «Tus ganancias» MUST only reach members who may see earnings (owner and admin). For
  an invitado, the server MUST leave it out of the response, and the page MUST not show the tile.
- **FR-006**: «Comercios donde más compran tus huéspedes» MUST list up to five businesses by
  purchase count in the period, as bars with the count in text and the business's name.
- **FR-007**: «Sobre qué preguntaron» and «Solicitudes de extras» MUST stay, with today's
  content, below the network sections.
- **FR-008**: The following MUST be removed, with their code, strings and tests:
  - the escalation reasons;
  - the automatic-answer rate;
  - the answered-versus-sent bars;
  - the «Visitas a la guía» and «Estadías que abrieron la guía» tiles;
  - the comparison with the previous period;
  - the table per house.
- **FR-009**: A house's old analytics address MUST redirect to Analítica with that house chosen.
  Links that pointed to it (the house's «Este mes» card) MUST point to Analítica with the house.
- **FR-010**: Each section MUST have an empty state when it has nothing to count in the period.

**H14 Ajustes**

*(2026-12-16: the founder approved a new Ajustes. FR-011 to FR-018 keep their first text, and each
says what changed; the list, the pages and the sidebar are in spec 036a FR-016 to FR-018. Every
section shows one row per setting, with its name, its value and one action that opens the editor in
place. No API, permission, step-up or security event changed.)*

- **FR-011**: «Ajustes» MUST be one page with the cards Asistente, Plan and Equipo and the rows
  «Cuenta» and «Seguridad»: two columns on a desktop, stacked on a phone. *(2026-12-16: seven
  sections in two groups; see spec 036a FR-016.)*
- **FR-012**: The Asistente card MUST edit:
  - the tone, as a two-option control that is a keyboard-accessible radio group;
  - the instructions, with today's limits and validation;
  - the account's urgent phone, WhatsApp number and email for orders, with today's on/off
    choices;
  - who is notified («A quién avisar»).
  It MUST show the note that the chat answers only from the guide. Owners and admins edit;
  invitados read. *(2026-12-16: «Asistente» keeps the tone and the instructions with one save. The
  contacts and «A quién avisar» are in «Contactos y avisos», where each row saves on its own, a
  channel without a value opens its editor instead of turning on, and a save over someone else's
  shows theirs and keeps what was typed. Both pages save through the same address, and each sends
  the other's saved values.)*
- **FR-013**: The Plan card MUST show:
  - the account's plan;
  - the AI replies used this month out of the limit, with a bar;
  - houses and seats used;
  - top-ups;
  - the renewal date;
  - «Detalles del plan», with what counts as a reply and how to change the plan.
  It MUST be shown only to owners and admins. *(2026-12-16: unpaid months first, then three figures
  (the month's total, the AI replies with their bar and renewal date, and the card), each house's
  plan, «Recargas» and «Cómo se calcula», which holds the estimate, the volume prices, the Free
  count, the plan for more houses, when the card can be removed, the reply rules, the last change, the
  workspace's identifier and how to reach Guidesk.)*
- **FR-014**: The Equipo card MUST offer:
  - inviting;
  - changing a role and removing a member;
  - resending and revoking invitations, each with today's re-authentication;
  - the note on what an invitado can and cannot do.
  It MUST be shown only to owners and admins. *(2026-12-16: people and pending invitations share one
  list, each with a «⋯» menu; «Invitar» opens the form; accepted, expired and revoked invitations are
  under «Invitaciones anteriores».)*
- **FR-015**: «Cuenta» MUST hold today's account settings and an «Espacio de trabajo» section
  with:
  - the workspace name (owner and admin);
  - ownership transfer and delete (owner);
  - leave (non-owners);
  - restore when deletion is pending (owner).
  Today's confirmations and warnings MUST be kept, including the warning about unpaid earnings.
  *(2026-12-16: «Espacio de trabajo» is its own section at `/settings/workspace`, with delete or
  restore last; the form that deletes it, with its warnings and the typed name, opens on tap. «Mi
  cuenta» keeps the email, the alerts on this device, the data download, «Tus otros accesos» for
  who has them, and deleting the account last, whose whole warning is in its confirmation. Spanish
  texts say «espacio de trabajo», never «workspace».)*
- **FR-016**: These addresses MUST redirect:
  - `/settings/assistant`, `/settings/plan` and `/settings/members` to their cards on «Ajustes»;
  - `/settings/workspace` to «Espacio de trabajo» in «Cuenta».
  Every link in the app and in emails MUST point to the new places. *(2026-12-16:
  `/settings/workspace` is a page again, and `/settings/account#espacio` opens it.)*
- **FR-017**: Extras' «Cómo te llegan los pedidos» MUST become a read-only summary with
  «Cambiar en Ajustes ›». *(2026-12-16: one line under the list, without the urgent phone; see spec
  032a FR-031.)*
- **FR-018**: The old settings hub, the separate plan, assistant, members and workspace pages,
  and any component, string or test used only by them MUST be removed. *(2026-12-16: the new
  sections replace the cards of 032c and 036a, removed the same way.)*

**H7 preview of the whole guest page**

- **FR-019**: The preview MUST show the guest home for the chosen view, language and content,
  with the same parts, order and wording as the guest page:
  - the bar;
  - the cover;
  - the stay card;
  - the check-in card;
  - Wi-Fi;
  - «Cómo llegar»;
  - the out-of-stay note;
  - the Benefits card;
  - the «Tu guía» tiles;
  - «Servicios extra»;
  - the footer;
  - the tab bar.
- **FR-020**: A tile MUST open that block's guest page inside the preview, showing every item
  kind, with a way back to the home.
- **FR-021**: Code slots MUST follow the guest page for each view:
  - stay: masked, with an inert «Mostrar código»;
  - property link: the stay-link message;
  - outside a stay: the ended message.
  No code value, other than a Wi-Fi password the host made public, MUST reach the preview.
- **FR-022**: The Benefits card MUST show a sample code that is clearly a sample, never a real
  code of a stay. It MUST show only when the guest page would show it.
- **FR-023**: «Cómo llegar» MUST show the house's map when the house has a pin and the map is
  configured. The map MUST load only on the preview route, as a recorded exception (ADR-0011
  updated).
- **FR-024**: Actions that would send something in the preview MUST do nothing there: reveals,
  extras requests, Benefits pages and the guest chat tab. Viewing the preview MUST NOT record a
  guide open or count a reply. The test chat MUST stay beside the preview.
- **FR-025**: The preview MUST keep the portal's page-size budget for its route.

**Builder details**

- **FR-026**: Every action in the portal that uses the browser's confirm box MUST use the app's
  own accessible dialog instead. The dialog has:
  - a title naming the action;
  - «Cancelar»;
  - a button that names the effect;
  - focus held inside while it is open and returned when it closes.
  No call to the browser's confirm MUST remain in the portal.
- **FR-027**: «cambios sin publicar» MUST show only while the content a publish would put live
  differs from what is live. Undoing a change MUST clear it.
- **FR-028**: The stored guide score MUST be refreshed for every affected house when either of
  these happens:
  - a shared block is published, shared, unshared or removed;
  - a house fact that the score counts changes.
  The house grid and «Guía sin terminar» MUST then match the guide page.

**Names**

- **FR-029**: Each standard block MUST have one name per language, used everywhere: the builder,
  the preview, the guest tiles and block pages, the chat's source chip and pointer replies, the
  test chat and Analítica's topics. The names are the builder's: «Bienvenida y check-in»,
  «Electrodomésticos y cómo usarlos», «Recomendaciones locales», «Emergencias y contactos», and
  the others as today.
- **FR-030**: A block named by the host MUST keep its name everywhere.

**Across the feature**

- **FR-031**: Every new or changed string MUST exist in Spanish and English.
- **FR-032**: Every new or changed page MUST meet WCAG 2.2 AA.
- **FR-033**: No new dependency and no migration that drops data.

### Key Entities

- **Analytics summary**: for an account, an optional house and a period, it holds:
  - the guide's value: stays that checked in, stays that opened, stay-link opens, questions
    answered and not answered;
  - opens per day;
  - the network totals: purchases, sales, savings, and earnings for members allowed to see them;
  - the top businesses;
  - topics;
  - extras requests.
- **Assistant settings**: tone, instructions and who is notified, per account (as today).
- **Account contact**: the urgent phone, WhatsApp number and email for orders, with their on/off
  choices, per account (as today). Now edited from Ajustes.
- **Guest page preview**: a guest-page-shaped view of a house's draft, published or past guide,
  for one view and language. It holds the house facts, the access rows without values, the
  address and map links, sample stay dates and a sample Benefits code.
- **Block name**: the one name of a standard block per language, shared by the portal, the guest
  page, the chat and analytics.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On seeded data, every number on Analítica matches a hand count of the seed, for all
  houses and for one house, over 7, 30 and 90 days.
- **SC-002**: For an account with 30 houses and 90 days of activity, Analítica shows its numbers
  within 2 seconds of choosing a filter.
- **SC-003**: An invitado never receives «Tus ganancias»: 0 occurrences in the page or its data
  across the role tests.
- **SC-004**: A host finds and changes the tone, the urgent phone and a member's role from
  «Ajustes» without leaving the page, apart from the re-authentication step.
- **SC-005**: Every old settings and analytics address lands on its new place: 100% of the listed
  redirects pass.
- **SC-006**: For each of the three views, the preview shows the same parts as the real guest page
  in the same state. 0 access code values and 0 live Benefits codes reach it.
- **SC-007**: Opening the preview 10 times changes the house's open count and the month's reply
  count by 0.
- **SC-008**: 0 calls to the browser's confirm remain in the portal.
- **SC-009**: Any change followed by its undo leaves «cambios sin publicar» cleared, in 100% of
  the tested changes: order, text, items and visibility.
- **SC-010**: After a shared block publish or a fact change, the house grid's score equals the
  guide page's score on the next load.
- **SC-011**: Each standard block shows one name per language across all screens that show it.
- **SC-012**: The changed pages pass the automated accessibility checks with 0 violations, and the
  portal and guide stay within their page-size budgets.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **I**: An invitado reads the account's earnings through Analítica's data.
- **I**: A member reads another account's analytics, or a house of another account, by changing
  the house filter.
- **I**: Network numbers reveal another account's purchases or a guest's identity.
- **I**: The preview shows an access code, or a live Benefits code of a current stay.
- **T**: The preview inflates the house's opens or spends replies.
- **T**: The map exception widens the portal's content policy beyond the routes that need it.
- **E**: An invitado edits assistant settings, contacts, the plan or the team through the merged
  page.
- **E**: A non-owner transfers, deletes or restores the account from «Espacio de trabajo».

### Controls Applied

- **SEC-14 (tenant isolation)**: analytics, settings and preview read only the caller's account.
  A house of another account is not found, and the attempt is logged as today. Network numbers
  are summed on the server for the caller's account only.
- **SEC-28 (authorization per role)**:
  - earnings in Analítica need the earnings permission (owner, admin);
  - assistant, contact, plan and team changes need today's permissions;
  - account actions keep their owner-only rules.
  Each changed endpoint has a role matrix test.
- **SEC-03 (restricted data)**: the preview never carries a code value. Its Benefits code is a
  fixed sample, and no live code is fetched.
- **SEC-05 (step-up)**: invites, role changes, member removal and ownership transfer keep today's
  re-authentication.
- **SEC-29 and SEC-11 (map exception)**: the map frame is allowed only on the guide preview route,
  recorded in ADR-0011. Every other portal route keeps today's policy.
- **SEC-07 (cost)**: the preview spends no reply. The test chat keeps its daily cap of 30.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given an invitado, when they request Analítica's data, then the response holds
  no earnings field.
- **AC-SEC-002**: Given a member of account B, when they request Analítica with a house of account
  A, then they get not found and the attempt is logged.
- **AC-SEC-003**: Given Analítica's network numbers, when they are read, then they hold only
  totals, counts and business names: no guest names, codes or purchase ids.
- **AC-SEC-004**: Given any preview view, when it renders, then the response holds no access code
  value and no real Benefits code.
- **AC-SEC-005**: Given the preview opened repeatedly, when the house's opens and the month's
  replies are read, then they are unchanged.
- **AC-SEC-006**: Given any portal route other than the guide preview and the map pickers, when
  its content policy is read, then it allows no Google frame.
- **AC-SEC-007**: Given an invitado, when they send a change to the assistant settings, contacts,
  members or invitations, then it is refused with forbidden.
- **AC-SEC-008**: Given an admin, when they try ownership transfer, account deletion or restore,
  then it is refused, as today.

### Official Channels and Optional Guide

- Not affected. No platform integration changes, and the guide stays optional.

## Assumptions

- Founder answers to Q1–Q10 may change the details above. The spec follows the recommendations
  until then.
- **Network numbers**:
  - They count by the day Guidesk recorded each purchase, in Costa Rica time, because the network
    runs in Costa Rica.
  - Guide numbers count by day in each house's time zone, as today.
  - A purchase belongs to a house through the stay its benefit code was given for.
- **«Ahorraron»** is the difference between each purchase's total and what the guest paid after
  the discount. It is not stored today and is computed per purchase.
- **Comparisons with the previous period**: the design shows none, and they are removed. The
  daily chart shows the trend instead.
- **«Preguntas sin respuesta» in Analítica** counts in the period, whether or not the host has
  since answered the question in Preguntas. Preguntas keeps its own pending list.
- **«Aperturas por reserva»**: stay-link opens are counted at most once per browser, link and day,
  as today. The number is a ratio and may be above 1.
- **«Correo de la casa»** in the design is read as the account's email for orders. The per-house
  contact stays in the house's settings.
- **The Plan card** is the account's plan until spec 034 brings plans per house and the card on
  file. «USD 20 al mes», the per-house list and «Tarjeta •••• 4242» are out of scope.
- **The Benefits sample code** is the same fixed text for every house and is marked as an example.
- **Out of scope**: a workspace logo and guide languages in Ajustes.
- **The test chat** keeps today's rules: it answers from the published guide, with 30 a day per
  account.
- **Paid evals**: these run only when CI triggers them for changed paths. Their cost is logged in
  this spec's quickstart.
