# Feature Specification: Guide builder v2 (032b)

**Feature Branch**: `032b-host-portal-v2`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "032 Host portal v2, part b (n7b of
docs/plans/commission-network-implementation.md §5 «032 Host portal v2»; UI plan
docs/plans/commission-network-ui-integration.md H4 Nueva propiedad, H6 Constructor de la guía, H7
Vista previa, H13 Analítica, H14 Ajustes; questions Q3, Q4, Q5, Q10; §6 removals). Part a (spec
032, merged as #99) built the menu, Inicio, Propiedades, a house's tabs, Preguntas and Extras."

## Overview

Building a guide still happens on screens from before the commission network:

- a checklist page with a grid of sections, each on its own page;
- sub-pages for the interview, uploads, versions, translations and protected data;
- a preview without the guest's three views and without a way to try the chat;
- an add-property page with four ways in, two of them gone from the product.

The pages doc, approved by the founder on 2026-12-08, redraws this as one builder. The blocks are
listed on the left and the open block is edited on the right. A preview shows what each kind of
guest sees and lets the host try the chat.

This spec builds:

- **H6 Constructor de la guía**: the two-pane builder, with the fixed «Bienvenida y check-in»
  block, the «Ayuda con IA» card, a «Compartir con otras propiedades» choice on each block (Q3)
  and a «Más» menu (Q4);
- **H7 Vista previa**: the three guest views, the language and a test chat with its own small cap
  (Q10);
- **H4 Nueva propiedad**: two ways in, «A mano» and «Con la plantilla», whose file review shows
  the guide basics (Q5).

H13 Analítica and H14 Ajustes move to spec 032c (question 1 below).

## Clarifications

### Session 2026-12-13

Seven questions went to the coordinator with recommendations. On 2026-12-13 the founder accepted
every recommendation («todas como recomienda»).

- Q: Does 032b hold H4, H6 and H7, with H13 and H14 in a 032c? → A: Yes. H13 and H14 are spec 032c.
- Q: Does H4 take .xlsx files? → A: No. The template stays CSV, which Excel, Numbers
  and Google Sheets open. No new library is added.
- Q: What does the H7 test chat answer from? → A: The published guide, as today's test does.
  It says so, and before the first publish it asks the host to publish. Tests are capped at 30 a
  day per account and never count in analytics or the month's replies.
- Q: Does a block shared with chosen houses reach a new house? → A: Only when the block
  is shared with «Todas las casas, también las nuevas». Today's compare view and «volver a la
  versión compartida» are dropped.
- Q: What does «Leer el anuncio» do inside H6? → A: It lives in «Ayuda con IA». The host pastes
  the listing or adds screenshots. Today's listing reader fills this house's guide as a draft for the host to review,
  and the action spends one AI help.
- Q: Which blocks can be shared? → A: Only standard blocks in v1, except «Bienvenida y
  check-in», because today's shared blocks belong to a standard block. Blocks the host adds show
  no switch yet.
- Q: Where does today's manual reader go when the uploads page goes? → A: A «Leer un
  manual ›» row in «Ayuda con IA», spending no AI help, as today.

### Session 2026-12-14

After the staging check (quickstart «Staging», day 1), the coordinator asked whether the preview
should show the whole guest page. H7 as built shows the check-in card and the blocks.

- Q: Should the preview show the guest page as a whole, with «Cómo llegar» (Maps and Uber), the
  Benefits card and «Tu guía»? → A: Yes, in 032c («agregamos a 032c»). 032b's preview stays as
  built.

Spec 032c therefore holds:
- H13 Analítica and H14 Ajustes.
- A preview of the whole guest page for the stay, property-link and outside-a-stay views,
  including «Cómo llegar» with Maps and Uber, the Benefits card and «Tu guía».
- The app's own dialog instead of the browser's confirm for «Quitar» and the other guide
  actions that use it (versions, protected fields).
- «Cambios sin publicar» only while the draft differs from the published guide, so moving a
  block back clears it.
- The stored guide score the house grid and «Guía sin terminar» read, refreshed when a shared
  block or a house fact changes it (audit note on #102).
- One name for the arrival block: the chat's source chip says «Llegada y acceso» while the
  builder says «Bienvenida y check-in» (staging day 2).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Build the guide block by block (Priority: P1)

A host opens a house's «Guía» tab. On a desktop, the blocks are listed on the left and the open
block is edited on the right. On a phone, the list comes first and a block opens its own page. The
fixed «Bienvenida y check-in» block always comes first. The host drags the other blocks into
order, adds a block, names it, writes its text, adds a video, steps, photos or a document, and
publishes.

**Why this priority**: the guide is the product. Every house needs it, and today's builder is
spread over many pages.

**Independent Test**: Open the guide of a house with a published guide. Reorder two blocks, edit
the open block's text, add photos, add a block, then publish. Then open the guest guide and see
the new order and content.

**Acceptance Scenarios**:

1. **Given** a house with a guide, **When** the host opens «Guía» on a desktop, **Then** they see
   «{casa} · Guía», the completeness («92 % completa» and «cambios sin publicar» when there are
   any), Vista previa, Publicar and «Más». The block list sits at 22rem with «Bloques · arrastra
   para ordenar», and the first block opens in the editor.
2. **Given** the block list, **When** the host looks at it, **Then** «Bienvenida y check-in» is
   first, without a drag handle and with «fija» on it. Every other block shows its handle,
   thumbnail, name and a hint when something is missing («falta 1 dato»). «+ Agregar bloque» comes
   last.
3. **Given** two blocks, **When** the host drags one above the other, or moves it with the
   keyboard, **Then** the new order is saved and announced, and «Bienvenida y check-in» stays
   first.
4. **Given** an open block, **When** the host changes the name or the text and saves, **Then** the
   block shows the change and the guide has unpublished changes.
5. **Given** an open block, **When** the host uses «Agregar al bloque» (Video, Pasos, Fotos,
   Documento), **Then** the chosen item is added to that block, within today's limits per block.
6. **Given** an open block, **When** the host sets or changes its background photo, **Then** the
   block's thumbnail and the guest guide show it.
7. **Given** «Bienvenida y check-in», **When** the host opens it, **Then** the editor has «Pasos»
   already added. It cannot be deleted or shared, and it links to «Editar datos de la casa» for
   the times, the access method, the codes and the check-in note.
8. **Given** unpublished changes, **When** the host presses Publicar, **Then** today's publish
   dialog runs its checks and publishes. On a phone, Publicar sits in a bottom action row.
9. **Given** an invitado, **When** they open «Guía», **Then** they see the blocks read-only, with
   no editing, ordering, publishing or AI help.

---

### User Story 2 - See the guide as each guest sees it and try the chat (Priority: P1)

The host opens «Vista previa» and picks how to look at the guide: as a guest with the stay link,
with the property link, or outside a stay. They pick the language and ask the chat a test
question.

**Why this priority**: the host needs to trust what guests see, above all the access codes.
Trying the chat is the only way to see what it answers without a real guest.

**Independent Test**: With a published guide that has a keybox code and English text, switch the
three views and the two languages. Check that only the stay-link view shows the code. Ask a test
question and get an answer with the block it came from.

**Acceptance Scenarios**:

1. **Given** a guide, **When** the host opens «Vista previa», **Then** they see «{casa} · Vista
   previa», «Muestra los cambios sin publicar», «Ver como» with three choices, the languages and
   the phone preview.
2. **Given** «Huésped con enlace de estadía», **When** the preview renders, **Then** it shows
   where the guest with that link sees each access code, masked («••••»), never the value.
   «Enlace de la propiedad» and «Fuera de una estadía» show the access method only.
3. **Given** a guide in Spanish and English, **When** the host picks English, **Then** the preview
   shows the English text, and the choice stays when the view changes.
4. **Given** a published guide, **When** the host asks a test question, **Then** the answer
   appears as a chat bubble, with a chip naming the block it came from, or the message a guest
   would get when the guide has no answer.
5. **Given** 30 test questions in the account today, **When** the host asks another, **Then** it
   is refused with when tests open again. Test questions never count against the month's replies.
6. **Given** a guide never published, **When** the host opens the test chat, **Then** it says
   «Publica la guía para probar el chat» and asks nothing.
7. **Given** a phone, **When** the host opens «Vista previa», **Then** the controls come first, the
   preview uses the full width without a frame, and the test chat opens in a sheet.

---

### User Story 3 - Share a block with other houses (Priority: P2)

A host with several houses writes the house rules once and shares that block with chosen houses,
or with all of them, including new ones. Editing it in any house changes it everywhere.

**Why this priority**: hosts with several houses repeat the same rules and recycling notes. Today
this needs a page the menu no longer has.

**Independent Test**: In house A, share «Reglas» with houses B and C. Edit it in B and publish.
Check that A, B and C show the new text, and that a new house D does not get it.

**Acceptance Scenarios**:

1. **Given** an open standard block other than «Bienvenida y check-in», **When** the host turns on
   «Compartir con otras propiedades», **Then** they see the account's houses with checkboxes (this
   house checked and fixed) and «Todas las casas, también las nuevas».
2. **Given** a block shared with three houses, **When** any of them opens it, **Then** a line above
   the fields says «Compartido con 3 casas: los cambios se ven en todas», and the list row says
   «Compartido · 3 casas».
3. **Given** a shared block, **When** the host edits it in one house, **Then** the other houses
   see the change in their drafts. Publishing in any house publishes it, and the dialog names the
   other houses («También se publica en Casa Mango y Casa Ceiba»).
4. **Given** a shared block, **When** the host picks «Hacer una copia solo para esta casa»,
   **Then** this house keeps the text as its own block and the others keep the shared one.
5. **Given** a block shared with chosen houses, **When** a new house is added, **Then** it does
   not get the block. With «Todas las casas, también las nuevas», it does.
6. **Given** a block holding a protected field, **When** the host tries to share it, **Then**
   sharing is refused with the reason, as today.
7. **Given** 50 shared blocks in the account, **When** the host shares one more, **Then** it is
   refused with the limit.
8. **Given** a shared block, **When** each house orders its list, **Then** the shared block keeps
   its own place in each house.

---

### User Story 4 - Get AI help inside the builder (Priority: P2)

The «Ayuda con IA» card in the editor offers the interview, reading the listing, and a draft of
the open block. It shows how many AI helps are left this month.

**Why this priority**: the interview and the listing reader fill a guide fastest. Q5 moved the
listing reader from the add-property page into the builder.

**Independent Test**: With 18 of 30 AI helps used, start «Leer el anuncio», paste a listing and
check that the guide's draft gains the facts found. The card then reads «19 de 30 este mes».

**Acceptance Scenarios**:

1. **Given** an open block, **When** the host looks at «Ayuda con IA», **Then** it shows «{n} de
   {cap} este mes», «Entrevista ›», «Leer el anuncio ›», «Borrador ›», «Leer un manual ›» and «No
   se descuenta de las respuestas del chat».
2. **Given** «Entrevista ›», **When** the host picks it, **Then** today's interview opens for this
   house, scoped to the open block when it has a topic.
3. **Given** «Leer el anuncio ›», **When** the host pastes the listing text or adds screenshots and
   confirms, **Then** the facts found fill this house's guide as a draft for review. Nothing is
   published, and one AI help is spent.
4. **Given** «Borrador ›», **When** the host picks it, **Then** the open block gets an AI draft to
   review, as today's redraft does.
5. **Given** the month's AI help used up, **When** the host picks any of the three, **Then** it is
   refused with the renewal date and nothing is queued.

---

### User Story 5 - Reach versions, translations and protected data from «Más» (Priority: P3)

The builder header's «Más» menu opens Versiones, Traducciones and Datos protegidos. Each page has
a back link to the builder. Uploads have no page of their own any more.

**Why this priority**: these pages exist and work. They only need a new way in.

**Independent Test**: From «Más», open each page and come back. Open the old uploads address and
land on the builder.

**Acceptance Scenarios**:

1. **Given** the builder, **When** the host opens «Más», **Then** it lists Versiones,
   Traducciones and Datos protegidos, and each item opens its page.
2. **Given** one of those pages, **When** the host follows «‹ Guía», **Then** they are back in the
   builder.
3. **Given** the old uploads address, **When** anyone opens it, **Then** they land on the builder.
4. **Given** Traducciones, **When** the host edits the English text, **Then** the change is kept
   as today.

---

### User Story 6 - Add houses by hand or from the template (Priority: P3)

The add-property page offers two ways: «A mano» and «Con la plantilla». The template has one row
per house with Wi-Fi, times, access, address and rules. The file review shows each house's
basics before anything is created.

**Why this priority**: the page works today. This removes what the product dropped and shows the
guide basics in the review.

**Independent Test**: Download the template, fill three rows (one keybox house without its code),
upload it, and read the review: Casa, Wi-Fi, Horarios, Código and Estado («Lista» or «Se crea sin
código»). Create the three houses.

**Acceptance Scenarios**:

1. **Given** the add-property page, **When** the host opens it, **Then** they see «Propiedades ›»,
   «Nueva propiedad», «A mano» (Empezar) and «Con la plantilla» (Descargar plantilla, Subir
   archivo), and «¿Tienes más de 10 casas? El equipo de Guidesk te ayuda a cargarlas».
2. **Given** a template with three rows, **When** the host uploads it, **Then** the review lists
   Casa, Wi-Fi, Horarios, Código and Estado. A keybox or gate method without its code reads «Se
   crea sin código».
3. **Given** a reviewed file, **When** the host presses «Crear 3 propiedades», **Then** the houses
   are created with their guides started, and the page says «Lo que falte se completa después en
   la guía».
4. **Given** a Wi-Fi password or an access code in the file, **When** the houses are created,
   **Then** each one is stored as a protected field, never as plain text. The error file leaves
   those columns empty.
5. **Given** the old listing address, **When** anyone opens it, **Then** they land on the
   add-property page.

---

### Edge Cases

- A block with items still being drafted shows «Redactando…» in the list and editor. Editing
  waits for the draft.
- Two members ordering blocks at once: the last saved order wins, and the list reloads.
- A shared block edited in two houses at once: the second save gets today's conflict answer and
  reloads the block.
- A house that leaves a shared block keeps its own copy only through «Hacer una copia». Unticking
  a house removes the block from that house's draft.
- The test chat while the assistant is unavailable says so. A test question is never shown to a
  guest or counted as a guest conversation.
- «Leer el anuncio» with text that holds nothing usable says so and spends no AI help.
- The template with more than 500 rows or 2 MB is refused, as today.
- A guide with no blocks besides «Bienvenida y check-in» shows the list with «+ Agregar bloque»
  and an empty-state line.
- The builder on a narrow desktop (1024 px) keeps both panes, and below 1024 px it uses the phone
  layout.

## Requirements *(mandatory)*

### Functional Requirements

**H6 Constructor de la guía**

- **FR-001**: The «Guía» tab MUST open the builder at the existing guide address. On a desktop it
  has two panes: the block list (22rem) and the open block's editor. On a phone, a block opens
  the existing block address with a back link to the list.
- **FR-002**: The header MUST show «{casa} · Guía», the completeness and «cambios sin publicar»
  when there are any, plus Vista previa, Publicar and «Más».
- **FR-003**: The block list MUST put «Bienvenida y check-in» first, with no drag handle, and
  list the others in the house's order. Each row shows a thumbnail, the name, a missing-data hint
  and, for a shared block, «Compartido · N casas».
- **FR-004**: The host MUST be able to reorder blocks by drag and by keyboard (spec 022), with the
  new order announced. «Bienvenida y check-in» cannot move.
- **FR-005**: The editor MUST offer the background photo with «Cambiar», Nombre, Texto, «Agregar
  al bloque» (Video, Pasos, Fotos, Documento) and the block's items, using today's item editors and
  limits.
- **FR-006**: «Bienvenida y check-in» MUST open with «Pasos» added. It cannot be deleted or
  shared, and it links to «Editar datos de la casa».
- **FR-007**: Publicar MUST use today's publish checks and dialog. Unpublish stays reachable from
  «Más».
- **FR-008**: Invitados MUST see the builder read-only.

**Shared blocks (Q3)**

- **FR-009**: Every standard block except «Bienvenida y check-in» MUST offer «Compartir con otras
  propiedades». Blocks the host adds do not offer it yet. It lists the account's houses with this house fixed, plus «Todas las casas,
  también las nuevas».
- **FR-010**: Editing a shared block in any house MUST change it in every house that uses it.
  Publicar in one house publishes the shared block, and every other published guide using it gets
  a new version without its own drafts. That version is labelled «Bloque compartido actualizado».
- **FR-011**: The publish dialog MUST name the other houses that a shared block's publish
  reaches.
- **FR-012**: «Hacer una copia solo para esta casa» MUST end the sharing for that house and keep
  the content as its own block.
- **FR-013**: A block shared with chosen houses MUST NOT reach a new house. A block shared with
  «Todas las casas, también las nuevas» MUST.
- **FR-014**: Each house MUST keep its own position for a shared block.
- **FR-015**: Sharing MUST keep today's limits: no protected field in a shared block, and at most
  50 shared blocks per account.
- **FR-016**: The shared block's translation MUST be shared, editable in Traducciones of any of
  its houses.
- **FR-017**: The old compare view and «volver a la versión compartida» MUST be removed with their
  code.

**AI help**

- **FR-018**: The editor MUST show «Ayuda con IA · {n} de {cap} este mes» with Entrevista, Leer el
  anuncio, Borrador and Leer un manual, and «No se descuenta de las respuestas del chat».
  «Leer un manual» opens today's manual reader (PDFs and photos) in the builder and spends no AI
  help, as today.
- **FR-019**: «Leer el anuncio» MUST accept pasted text or screenshots, as today's listing reader
  does. It fills this house's guide draft for review, and never publishes or replaces reviewed
  content without the host's review.
- **FR-020**: Each AI-help action MUST spend one action of the house's monthly AI help. A refused
  action spends nothing, and at the cap the card names the renewal date.

**«Más» menu (Q4)**

- **FR-021**: «Más» MUST open Versiones, Traducciones and Datos protegidos, each with a back link
  to the builder.
- **FR-022**: The uploads page MUST be removed, with its reader kept in «Leer un manual». Its
  address redirects to the builder until the redirect's end date.

**H7 Vista previa**

- **FR-023**: The preview MUST offer «Ver como»: Huésped con enlace de estadía, Enlace de la
  propiedad, Fuera de una estadía. It also offers the guide's languages, and shows unpublished
  changes. *(2026-12-16: the founder renamed the three options to «Huésped durante su estadía»,
  «Cualquiera con el QR de la casa» and «Huésped que ya se fue». What each one shows is the same.
  Beside the phone, from 1024 px, they are radios, one per row; under that, a select.)*
- **FR-024**: Only the stay-link view MUST show the access code slots, masked. The preview never
  returns a code's value. The other views show the access method only.
- **FR-025**: The test chat MUST show the question and answer as bubbles, with a chip for the
  block the answer came from, and a field «Escribe una pregunta de prueba».
- **FR-026**: The test chat MUST answer from the published guide and say so. Before the first
  publish it asks the host to publish.
- **FR-027**: Test questions MUST be capped at 30 per account per day. They MUST NOT count
  against the plan's monthly replies or appear as guest conversations or unanswered questions.
- **FR-028**: The test chat MUST move from «Ajustes del asistente» to the preview, and the old
  panel's code MUST be removed.

**H4 Nueva propiedad (Q5)**

- **FR-029**: The add-property page MUST offer «A mano» and «Con la plantilla», plus the note for
  more than 10 houses. The listing option goes, and its address redirects to the add-property
  page until the redirect's end date.
- **FR-030**: The template MUST have one row per house, with Wi-Fi (network and password), check-in
  and check-out times, the access method and its codes, the address, the pin and the house rules.
  The access and address columns already exist from spec 026.
- **FR-031**: The file review MUST show Casa, Wi-Fi, Horarios, Código and Estado («Lista» or «Se
  crea sin código») for each row. Each status pairs a mark with text.
- **FR-032**: Wi-Fi passwords and access codes in the file MUST be stored as protected fields and
  never kept in plain values. The error file MUST leave those columns empty.
- **FR-033**: «A mano» MUST keep today's form with the address fields and the map picker.

**Removed (plan §2.2)**

- **FR-034**: The two `/shared-content` redirects MUST be removed, since sharing now lives in the
  builder.
- **FR-035**: Code replaced by this spec MUST be deleted in the same PR, and knip stays green:
  - the old guide checklist page;
  - the section grid;
  - the shared-blocks panel;
  - the listing option and its page;
  - the uploads page;
  - the test panel in assistant settings.

**Across the screens**

- **FR-036**: Every screen MUST meet WCAG 2.2 AA: drag with a keyboard alternative, the menu and
  sheet as real modals with focus return, and status messages announced.
- **FR-037**: All copy MUST exist in Spanish and English.
- **FR-038**: The portal's bundle budgets MUST hold, with the builder within the 130 KB editor
  budget.

### Key Entities

- **Block**: a section of a house's guide, with a name, text, background photo, items, position
  and status. «Bienvenida y check-in» is the fixed arrival block.
- **Shared block**: a block owned by the account, with its own items, draft and published
  snapshot. It has a choice of houses, or all houses including new ones, and each house gives it
  a position.
- **AI help usage**: the house's monthly count of AI-help actions against the staff-set cap.
- **Test question**: a host's question to the chat about a house, its answer and source, counted
  per account per day.
- **Import row**: one house from the template, with its review status and the protected values
  kept apart.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A host reorders, edits and publishes a block without leaving the builder page on a
  desktop.
- **SC-002**: In the preview, the access code shows only in the stay-link view, checked in an
  end-to-end test for all three views.
- **SC-003**: A shared block edited in one house shows in every house that uses it after one
  publish, and never in a house left unticked.
- **SC-004**: The 31st test question of the day in an account is refused, and test questions
  leave the month's reply count unchanged.
- **SC-005**: A template with three houses is reviewed and created in one pass, with no code or
  Wi-Fi password stored as plain text.
- **SC-006**: Automated accessibility checks report no violations on the builder, the preview and
  the add-property page, on phone and desktop.
- **SC-007**: The portal's bundle budgets pass, and knip reports no unused code.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **I**: The preview or test chat shows an access code outside the stay-link view.
- **T**: A host shares a block into, or edits a block of, another workspace's house.
- **I**: A shared block carries a protected field to other houses.
- **D**: A host runs up AI cost through test questions or AI-help actions.
- **I**: Codes or Wi-Fi passwords from the template end up in plain values, logs or the error
  file.
- **E**: An invitado edits, shares or publishes a guide.

### Controls Applied

- **SEC-14 (tenant isolation)**: blocks, shared blocks and their links stay workspace-scoped under
  forced row-level security. Sharing lists only the account's houses.
- **SEC-28 (authorization per role)**: editing, ordering, sharing, publishing and AI help need the
  guide-editing permission. Invitados read only. Each changed endpoint has a role matrix test.
- **SEC-03 (restricted data)**: the stay-link preview shows codes only to members allowed to see
  them, after today's step-up. Codes stay out of logs, the test chat and the error file.
- **SEC-07 (AI cost)**: test questions cap at 30 per account per day, and AI help keeps the
  monthly cap per house.
- **SEC-16 (audit log)**: sharing, unsharing and publishing a shared block are recorded.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given a member of workspace B, when they share, order, edit or publish a block
  of workspace A, then they get not found and nothing changes.
- **AC-SEC-002**: Given a block with a protected field, when the host shares it, then sharing is
  refused.
- **AC-SEC-003**: Given the property-link or outside-stay preview, when it renders, then no access
  code is in the response.
- **AC-SEC-004**: Given 30 test questions today, when the account asks another, then it is
  refused with the reset time and no model call is made.
- **AC-SEC-005**: Given an invitado, when they call any guide write or AI-help action, then it is
  refused.
- **AC-SEC-006**: Given a template with codes, when its error file is downloaded, then the code
  and Wi-Fi password columns are empty.

### Official Channels and Optional Guide

- Not affected: the builder and preview change how the host edits. The guide stays optional and
  access never depends on it.

## Assumptions

The decisions below are the founder's answers of 2026-12-13 (see Clarifications):

- **Split**: 032b is H4 cleanup, H6 and H7. H13 Analítica and H14 Ajustes are spec 032c.
- **Template**: CSV only; the copy says it opens in Excel or Google Sheets.
- **Test chat**: answers from the published guide.
- **Shared blocks**: «Todas las casas, también las nuevas» decides whether new houses get the
  block. The compare view and the reset are dropped.
- **Leer el anuncio**: reuses today's listing reader and its prompts, so no paid evals are needed.

Other assumptions:

- The block editors, media upload, interview, versions, translations, protected data, publish
  dialog and drag order already exist (specs 003, 020, 022, 026) and are reused.
- The monthly AI-help cap per house and its staff setting exist (spec 027).
- House data («Editar datos de la casa») already exists (spec 026).
- Per-property plans come with spec 034. Nothing here depends on them.
