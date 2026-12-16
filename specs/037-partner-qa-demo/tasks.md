# Tasks: Partner QA guide and a fuller demo house (037)

- [x] T001 [US3] `demo_exists`: refusal, row lock, 409 and its Spanish and English text, with tests for
  a second click, two clicks at once, a deleted demo and another account
- [x] T002 [US2] House data for the three houses: district, check-in method and note, health center
- [x] T003 [US2] «Casa Demo Completa»: every topic, steps, recommendations, extras options, more stays
- [x] T004 [US2] Two guide versions, questions by outcome, more extras requests, assistant instructions
- [x] T005 [US2] Points and a redemption for the current guest
- [x] T006 [US1] Guide sources in `docs/qa/manual/`, screenshots in `docs/qa/img/`
- [x] T007 [US1] `docs/qa/build/pdf.mjs` and `docs/qa/README.md`; check the PDF page by page
- [x] T008 Walk the demo account on a local stack: portal, guest guide, business panel, admin portal
- [x] T009 [US2] No email on creation: the seeded requests count as notified (FR-009)
- [ ] T010 After merge and deploy, with the founder's approval: one demo per partner on staging
- [x] T011 [US4] Migration 0068: `schedule_demo_deletion` and the demo check in `restore_workspace`
- [x] T012 [US4] Staff route, admin record and members' notice; tests for non-staff, a real workspace in
  the API and in SQL, a new demo after the deletion, the audit actor and the restore rule
- [x] T013 [US4] «Eliminar demo» with its dialog in «Cuentas»; e2e and the manual's staff chapter
