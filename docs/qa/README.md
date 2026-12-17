# Partner QA guide

A guide in Spanish for the partners who test staging by hand: every page of the portal and the guest
guide, what it does, where its data comes from, a test plan by role, and how to report a problem
(spec [037](../../specs/037-partner-qa-demo/spec.md)).

| Path | What it is |
|---|---|
| `manual/*.md` | The text, one file per chapter, in order |
| `img/` | Screenshots of a demo account on a local stack; «Cómo llegar» and the business with its map are from the staging demo, which has the maps. Fictional data only |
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

## Give a partner a demo account

The partner signs in once on staging. Staff then open the admin portal → «Cuentas» → «Límites y
herramientas», type the partner's email under «Cuenta de demostración» and press «Crear». Each account has one
demo at a time. The partner removes it in «Ajustes» → «Espacio de trabajo» → «Eliminar el espacio de
trabajo»; it can be restored for 30 days. The six demo businesses are shared and stay.
