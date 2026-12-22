# Partner QA guide

A guide in Spanish for the partners who test staging by hand: every page of the portal and the guest
guide, what it does, where its data comes from, a test plan by role, and how to report a problem
(spec [037](../../specs/037-partner-qa-demo/spec.md)).

| Path | What it is |
|---|---|
| `manual/*.md` | The text, one file per chapter, in order |
| `img/` | Screenshots of the seeded test data, on a local stack or on staging (the pages with a map). Fictional data only |
| `build/pdf.mjs`, `build/print.css` | Turn the text into the PDF |

## Build the PDF

Needs `pnpm install` and the Chromium that the end-to-end tests use.

```bash
node docs/qa/build/pdf.mjs
```

It writes `docs/qa/guidesk-guia-qa.pdf`, which git ignores. Pass another path to write it elsewhere.

## Keep it current

- A page is a `### Name` followed by the fields `URL`, `Para qué sirve`, `Cómo se llega`, `Cómo
  funciona`, `Datos que muestra y de dónde vienen`, `Solo lectura`, `Qué probar` and, if needed,
  `Cuidado`. The address index is made from them.
- When a route is added, moved or removed, change its page here.
- No partner emails, stay links or real names.

## Give a partner access to the test data

There is no demo account anymore (spec 039). The coordinator fills staging with the seed: a host
workspace «Casas de prueba» with three houses, a network of seven businesses with «Soda La Ceiba»
for the business account, and «Guía de ejemplo» for the public home. The partner signs in once on
staging; the owner of «Casas de prueba» then invites them in «Ajustes» → «Equipo», and staff give
them an access to «Soda La Ceiba» on its page in the admin. Only the master administrator adds
people to the admin, in «Usuarios».
