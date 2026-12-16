# Feature Specification: Partner QA guide and a fuller demo house (037)

**Feature Branch**: `claude/qa-manual-partners-cda312`

**Created**: 2026-12-15

**Status**: Implemented

**Input**: The founder asked for a PDF with every page's address, how it works, what data it shows
and a QA plan for the partners, and for a way to give each partner a demo house with as much data
as possible (photos, businesses, stays, purchases and so on).

## Overview

Partners will test staging by hand. They need two things: a guide that says what each page is for
and what "correct" looks like, and an account that already has something to look at.

The guide is a Spanish document built from `docs/qa/`. The demo account exists since spec 027 US6
and spec 031b: staff type an email in «Cuentas» → «Límites y herramientas» and the API makes a
workspace with three houses and the shared demo network. This spec fills the gaps that made those
houses look unfinished, and makes the button safe to press twice.

## User Scenarios & Testing

### User Story 1 - A partner tests staging with the guide (Priority: P1)

**Independent Test**: Build the PDF and follow one test path from it on a demo account.

1. **Given** the PDF, **When** a partner looks up a page, **Then** they find its address, its
   purpose, how to reach it, how it works, the data it shows and where each piece comes from, what
   can't be changed there, and what to test.
2. **Given** a problem, **When** the partner reports it, **Then** the guide's template asks for the
   page, device, language, steps, expected and actual result, and a screenshot.

### User Story 2 - A demo house with every field filled in (Priority: P1)

**Independent Test**: Make a demo account and open «Casa Demo Completa» in the portal and as a guest.

1. **Given** a new demo account, **When** the partner opens «Casa Demo Completa», **Then** its guide
   covers every topic, in both languages, with two published versions.
2. **Given** the three houses, **When** the partner compares them, **Then** each uses a different way
   in: keybox, gate code and reception.
3. **Given** the current guest's stay link, **When** it is opened on any of the next nine days,
   **Then** it shows the codes, points from a purchase and a redemption.

### User Story 3 - One demo per account (Priority: P2)

**Independent Test**: Press «Crear» twice for the same email.

1. **Given** an account that owns a demo workspace, **When** staff ask for another, **Then** nothing is
   made and the message says to delete the first one.
2. **Given** that workspace was deleted in Ajustes, **When** staff ask again, **Then** a new one is made.

### User Story 4 - Staff delete a partner's demo (Priority: P1)

A partner with an old demo can't get the fuller one until it is deleted, and doesn't have to do that
themselves.

**Independent Test**: As staff, open a demo account in «Cuentas» with «Incluir demo» on, delete it and
make a new one for the same email.

1. **Given** an active demo account, **When** staff press «Eliminar demo», **Then** a dialog names the
   workspace, its owner's email and its houses, and says it can be restored for 30 days.
2. **Given** staff confirm, **Then** the workspace waits 30 days for its deletion, its members get the
   deletion notice (saying Guidesk did it), and the logs name the staff member.
3. **Given** a host's real workspace, **Then** «Eliminar demo» isn't offered, and both the API and the
   database function refuse it.
4. **Given** the owner has a newer active demo, **When** they restore the deleted one, **Then** it is
   refused until the newer one is deleted.

### Edge Cases

- Two clicks at the same time make one demo: the account's row is locked while it is made.
- An account that is only a member of someone else's demo can still get its own.
- A demo deleted less than 30 days ago can be restored, but not while its owner has another active
  demo. A restore and a new demo at the same moment leave one (both lock the account's row).

## Requirements

- **FR-001**: The guide MUST list every portal and guide route in the code, redirects included, with
  its address, purpose, data sources, read-only parts and checks; `docs/qa/README.md` says how to
  build the PDF, with tools the repository already installs.
- **FR-002**: The demo command MUST answer 409 `demo_exists`, and make nothing, while the account
  owns a demo workspace that isn't deleted.
- **FR-003**: «Casa Demo Completa» MUST have every guide topic, steps with photos, three fictional
  recommendations, five extras (one hidden, one free and pre-approved, one late checkout), a current
  stay of at least nine days, three more upcoming stays (one without its guest) and two versions.
- **FR-004**: Its current guest MUST have points earned today and one redemption.
- **FR-005**: The three houses MUST have complete house data: district, cover description, check-in
  method, check-in note and a fictional health center.
- **FR-006**: Every demo phone number MUST be one that can't exist (`+506 0000 0000`).
- **FR-007**: No calendar link is seeded: the worker would try to read it and email the host about
  failures. Partners connect their own.
- **FR-008**: Spec 031b FR-005, FR-006 and FR-014 to FR-017 still hold: one shared network of six
  businesses, no outside service, nothing on production.
- **FR-009**: Making a demo MUST NOT email the account: its extras requests are seeded as already
  notified. (Found on the local walk: nine «Nueva solicitud» emails arrived on creation.)
- **FR-010**: Staff MUST be able to schedule the deletion of a demo workspace, with a passkey
  confirmation in the last 10 minutes as for making one, and the owner's 30-day window to restore it
  (`DELETE /v1/admin/accounts/:workspaceId/demo`).
- **FR-011**: The database function `schedule_demo_deletion` MUST refuse, by itself, a caller who isn't
  staff, a workspace that isn't a demo and one that isn't active. The security event
  `workspace.demo_deletion_scheduled` and the admin record `account.demo_deleted` carry the staff member.
- **FR-012**: `restore_workspace` MUST refuse a demo (409 `demo_exists`) while its owner has another
  active demo. Real workspaces restore as before.

This replaces "or for the same one" in spec 031b User Story 6: a second demo for the same account is
now refused.

## Success Criteria

- **SC-001**: Every `page.tsx` route of the portal and every page route of the guide appears in the guide.
- **SC-002**: A new demo account needs no typing before the partner can walk every test path, except
  connecting a calendar and adding a passkey.
