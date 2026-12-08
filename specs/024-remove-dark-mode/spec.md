# Feature Specification: Light Theme Only (Remove Dark Mode)

**Feature Branch**: `024-remove-dark-mode`

**Created**: 2026-12-07

**Status**: Draft

**Input**: Founder decision of 2026-12-07: "quiero quitar el dark mode". The host portal, the public
pages, the guest guide, and the in-guide chat show the light theme on every device, whatever the
device's appearance setting.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guests always see the light guide (Priority: P1)

A guest whose phone is set to dark appearance opens the guide link and the chat. They see the same
light, piedra and white design as everyone else: the same colors, the light status bar color, and
light form controls.

**Why this priority**: The guide is what guests see; it must look the way the host and the brand
expect on every phone.

**Independent Test**: Open the fixture guide and the chat at 390 px with the browser emulating
dark appearance: the page background is piedra (#F5F4F2), the cells white, the text dark brown,
and there is one theme color (#F5F4F2).

**Acceptance Scenarios**:

1. **Given** a phone in dark appearance, **When** the guest opens the guide, **Then** the guide
   shows the light design.
2. **Given** a phone in dark appearance, **When** the guest opens the chat, **Then** the bubbles
   and the sheet use the light colors.

---

### User Story 2 - Hosts and visitors always see the light portal (Priority: P1)

A host or a visitor whose computer or phone is set to dark appearance opens the public home,
sign-in, or the host panel. They see the light design: white and piedra backgrounds, the
full-color logo, light dropdowns.

**Why this priority**: One look for the brand and the product, and no second palette to keep
accessible and in step.

**Independent Test**: Open /es, /es/sign-in, and a panel screen with the browser emulating dark
appearance: the body background is white (#FFFFFF), the logo is the full-color one, and the axe
check finds no violations.

**Acceptance Scenarios**:

1. **Given** a device in dark appearance, **When** a visitor opens the public home or sign-in,
   **Then** the pages show the light design with the full-color logo.
2. **Given** a device in dark appearance, **When** a host opens the panel, **Then** every screen
   shows the light design.

### Edge Cases

- Browsers that force dark colors on pages (automatic dark themes) are told the pages are light
  only (`color-scheme: only light`), so they leave them alone where they honor it.
- The public home keeps its one dark section (the assistant section): it is part of the light
  design, not a dark mode.
- The light-wordmark logo stays in the brand kit (docs/brand/logo) for dark backgrounds made by
  hand (decks, social images); the apps no longer serve it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The portal (public pages and host panel), the guest guide, and the in-guide chat MUST
  show the light theme whatever the device's appearance setting.
- **FR-002**: Every app MUST declare itself light only (`color-scheme: only light` in CSS and a
  `color-scheme` meta value), so native controls, scroll bars, and forced dark themes stay light.
- **FR-003**: Each app MUST have one theme color: white for the portal, piedra for the guide.
- **FR-004**: The dark token sets, the dark logo source, and the dark dropdown chevron MUST be
  removed, so no dark value remains in the shipped CSS.
- **FR-005**: Light-theme accessibility (WCAG 2.2 AA) and the existing budgets and lab checks MUST
  still pass.

This supersedes the dark mode parts of feature 015 (FR-018 and the dark mode acceptance scenario),
feature 017 (dark mode pairings), and feature 023 (automatic dark mode).

## Success Criteria *(mandatory)*

- **SC-001**: With dark appearance emulated, the portal body background computes to white and the
  guide background to piedra, on phone and desktop widths.
- **SC-002**: No `prefers-color-scheme: dark` rule remains in the shipped portal, guide, or chat CSS.
- **SC-003**: The accessibility, size, and Lighthouse checks pass as before.

## Assumptions

- The founder will share further project changes later; this feature only removes dark mode.
- Transactional emails have no dark mode styles, so they do not change.
