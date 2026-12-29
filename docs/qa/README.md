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
node docs/qa/build/pdf.mjs --edition partners
```

```bash
node docs/qa/build/pdf.mjs --edition complete
```

Two editions come from the same text. `partners` is for the partners: it leaves out the Guidesk team's
portal (chapter 60, route 8, its addresses in the index and the lines about it). `complete`, the
default, is for the founder. Each writes `docs/qa/guidesk-guia-qa-<edition>.pdf`, which git ignores;
pass another path to write it elsewhere.

In the text, `<!-- edition: complete -->` keeps a whole file out of the partners' edition. Lines
between `<!-- complete -->` and `<!-- /complete -->`, or a line that ends in `<!-- complete -->`, go
only in the complete edition; `<!-- partners -->` works the same way for the partners' edition.

## Keep it current

- A page is a `### Name` followed by the fields `URL`, `Para qué sirve`, `Cómo se llega`, `Cómo
  funciona`, `Datos que muestra y de dónde vienen`, `Solo lectura`, `Qué probar` and, if needed,
  `Cuidado`. The address index is made from them.
- When a route is added, moved or removed, change its page here.
- No partner emails, stay links or real names.
- The test data is shared. A step that removes something from the others (revoking, a new link,
  unpublishing, deleting, workspace settings) goes in the partner's own workspace, never in «Casas de
  prueba».
- The guest chapter quotes the guide's texts as `guest.es.json` has them (spec 047 renamed the code
  «Tu código Guidesk» and its button «QR de descuento»). When a guest text changes, change its quote
  here in the same PR.
- Guidesk support inside a host's account (spec 046) and the guide view in «Cuentas» (spec 047) are
  in chapter 60 only: partners have no admin portal. Each entry shows in the owner's security log and a change emails the owner, so it is
  tested on «(prueba)» accounts and «Casas de prueba» only.

## Give a partner access to the test data

There is no demo account anymore (spec 039). The coordinator fills staging with the seed: a host
workspace «Casas de prueba» with three houses, a network of seven businesses with «Soda La Ceiba»
for the business account, and «Guía de ejemplo» for the public home. Partners test on this shared
data, each with their own email: «Administrador» in «Casas de prueba» and «Dueño» of «Soda La
Ceiba», without the admin portal (the founder's decision of 2026-12-22).

The founder grants both accesses **before the partner first signs in**, in either order:

1. In the admin portal → «Comercios» → «Soda La Ceiba» → «Agregar persona»: the partner's email
   as «Dueño». This emails the partner a link to the business panel's sign-in page (spec 045);
   while the access is pending, its «…» has «Reenviar correo».
2. In the host portal, in «Casas de prueba» → «Ajustes» → «Equipo» → «Invitar»: the same email
   as «Administrador». The invitation email lasts 7 days.

The partner then opens the invitation email, signs in with that address and accepts. Because the
sign-up comes from the invitation (or has a business access), it creates no empty workspace of
their own. A partner who signed up before both grants has an extra empty workspace: harmless, and
the guide doesn't depend on it. There is no member limit; a workspace can send 20 invitations an
hour, and one address gets at most 5 a day.

Never write a partner's email or name in this repo, the notes or the guide.
