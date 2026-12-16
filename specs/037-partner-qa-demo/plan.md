# Implementation Plan: Partner QA guide and a fuller demo house (037)

**Spec**: [spec.md](spec.md)

## Summary

- `apps/api/src/demo/` grows in place: content types and «Casa Demo Completa» in `content.ts`, the
  writes in `seed.ts`, points and a redemption in `benefits-history.ts`. No table or route is new.
- `seedDemo` locks the account's `user` row, then refuses with `demo_exists` when it owns an active
  demo workspace.
- `docs/qa/manual/*.md` is the guide's source, in Spanish. `docs/qa/build/pdf.mjs` turns it into one
  HTML page and prints it with the Chromium that `e2e/` already uses. No new dependency.

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| Extend the admin button | It already checks the account, asks for the passkey and records who did it | A script run with AWS access: one more tool, and only the founder could run it |
| Refuse a second demo | Two identical workspaces confuse the person testing | Replace the first: it would delete what they tested |
| Door code as a locked field in the reception house | House data asks for no code with that method | A second keybox house |
| Photos already in `assets/` | Their licenses are recorded in `CREDITS.md` | New downloads |
| The PDF isn't committed | It is built from the sources in seconds | A 10 MB binary in git |

## Constitution check

Test first: integration tests cover each requirement against PostgreSQL. No AI call, no payment, no
email. Synthetic data only. No migration.
