// Builds the partner QA guide: docs/qa/manual/*.md (Spanish) → one HTML page → PDF, printed with the
// Chromium that e2e/ already installs. Usage: node docs/qa/build/pdf.mjs [output.pdf]
//
// The sources use a small part of Markdown: headings, paragraphs, lists, tables, quotes, images,
// **bold**, `code` and links. A `### Page` whose first list entry is `- URL:` becomes a page card,
// and every card goes into the address index. `<!-- base: https://… -->` sets the cards' site.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const QA = fileURLToPath(new URL("../", import.meta.url));
const output = process.argv[2] ?? join(QA, "guidesk-guia-qa.pdf");

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text) => text.replace(/[&<>"']/g, (char) => ENTITIES[char]);

function inline(text) {
  return text
    .split(/(`[^`]+`)/)
    .map((part) =>
      part.startsWith("`") && part.endsWith("`") && part.length > 1
        ? `<code>${escape(part.slice(1, -1))}</code>`
        : escape(part)
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            .replace(/\[([^\]]+)\]\((https?:[^)\s]+|#[\w-]+)\)/g, '<a href="$2">$1</a>'),
    )
    .join("");
}

/** A field's text starts with a capital: the sources continue their label («Para qué sirve: ver…»). */
const sentence = (text) => inline(text.replace(/^([*«¿]*)(\p{Ll})/u, (_, lead, letter) => lead + letter.toUpperCase()));

/** The lines of one list as a tree of { text, children }, by indentation. */
function listTree(lines) {
  const root = { children: [] };
  const stack = [{ indent: -1, node: root }];
  for (const line of lines) {
    const [, spaces, text] = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(line) ?? [null, "", line.trim()];
    while (stack.at(-1).indent >= spaces.length) stack.pop();
    const node = { text, children: [] };
    stack.at(-1).node.children.push(node);
    stack.push({ indent: spaces.length, node });
  }
  return root.children;
}

const listHtml = (nodes, tag = "ul", className = "") =>
  `<${tag}${className ? ` class="${className}"` : ""}>${nodes
    .map(
      (node) =>
        `<li>${inline(node.text)}${node.children.length > 0 ? listHtml(node.children) : ""}</li>`,
    )
    .join("")}</${tag}>`;

const pages = [];
const toc = [];

/** A page card: address, purpose, how to reach it, how it works, data, read-only, checks, care. */
function pageCard(title, lines, base, chapter) {
  const fields = new Map();
  for (const node of listTree(lines)) {
    const [, name, rest] = /^([^:]+):\s*(.*)$/.exec(node.text) ?? [null, node.text, ""];
    fields.set(name.trim(), { text: rest, items: node.children });
  }
  const url = fields.get("URL").text;
  const id = `p${pages.length + 1}`;
  // Only a whole `/path` is an address; a placeholder in it means it can't be a link.
  const html = url
    .split(/(`[^`]+`)/)
    .map((part) => {
      if (!/^`\/[^`]*`$/.test(part)) return part === url ? sentence(part) : inline(part);
      const path = part.slice(1, -1);
      const shown = escape(base.replace("https://", "") + path);
      return /[<[?#]/.test(path)
        ? `<span class="url">${shown}</span>`
        : `<a class="url" href="${escape(base + path)}">${shown}</a>`;
    })
    .join("");
  pages.push({ id, title, html, chapter });
  const block = (name, label, tag, className) => {
    const field = fields.get(name);
    if (!field) return "";
    const text = field.text ? `<p>${sentence(field.text)}</p>` : "";
    const items = field.items.length > 0 ? listHtml(field.items, tag, className) : "";
    return `<section class="f-${className || "text"}"><h4>${label}</h4>${text}${items}</section>`;
  };
  return `<article class="card" id="${id}"><header><h3>${inline(title)}</h3><p>${html}</p></header>
<p class="purpose">${sentence(fields.get("Para qué sirve").text)}</p>
<p class="reach"><strong>Cómo se llega:</strong> ${inline(fields.get("Cómo se llega").text)}</p>
<div class="cols"><div>${block("Cómo funciona", "Cómo funciona", "ol", "steps")}</div>
<div>${block("Datos que muestra y de dónde vienen", "Qué datos muestra → de dónde vienen", "ul", "data")}${block("Solo lectura", "Solo lectura", "ul", "")}</div></div>
${block("Qué probar", "Qué probar → qué debe pasar", "ul", "checks")}${block("Cuidado", "Cuidado", "ul", "care")}</article>`;
}

function render(source, file) {
  const base = /<!-- base: (https:\/\/[^\s]+) -->/.exec(source)?.[1] ?? "";
  const lines = source.replace(/^<!--.*-->$/gm, "").split("\n");
  const out = [];
  let chapter = "";
  let i = 0;
  const take = (test) => {
    const taken = [];
    while (i < lines.length && test(lines[i])) taken.push(lines[i++]);
    return taken;
  };
  while (i < lines.length) {
    const line = lines[i];
    const heading = /^(#{1,4}) (.*)$/.exec(line);
    if (heading) {
      i++;
      const level = heading[1].length;
      const text = heading[2];
      if (level === 3 && /^- URL:/.test(lines[i] ?? "")) {
        out.push(pageCard(text, take((l) => /^\s*- /.test(l)), base, chapter));
        continue;
      }
      const id = `${file}-${out.length}`;
      if (level === 1) chapter = text;
      if (level <= 2) toc.push({ id, level, text });
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
    } else if (/^\|/.test(line)) {
      const rows = take((l) => /^\|/.test(l)).map((l) =>
        l.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim()),
      );
      const [head, , ...body] = rows;
      const cells = (row, tag) => row.map((c) => `<${tag}>${inline(c)}</${tag}>`).join("");
      out.push(
        `<table${head[0] === "#" ? ' class="plan"' : ""}><thead><tr>${cells(head, "th")}</tr></thead><tbody>${body
          .map((row) => `<tr>${cells(row, "td")}</tr>`)
          .join("")}</tbody></table>`,
      );
    } else if (/^\d+\. /.test(line)) {
      out.push(listHtml(listTree(take((l) => /^(\d+\. |\s+- )/.test(l))), "ol"));
    } else if (/^- /.test(line)) {
      out.push(listHtml(listTree(take((l) => /^\s*- /.test(l)))));
    } else if (/^> /.test(line)) {
      const text = take((l) => /^>/.test(l)).map((l) => l.replace(/^>\s?/, ""));
      out.push(`<aside>${inline(text.join(" "))}</aside>`);
    } else if (/^!\[/.test(line)) {
      const figures = take((l) => /^!\[/.test(l)).map((l) => {
        const [, alt, src] = /^!\[([^\]]*)\]\(([\w./-]+)\)/.exec(l);
        const bytes = readFileSync(join(QA, "manual", src)).toString("base64");
        const wide = src.includes("-d.") ? " wide" : "";
        return `<figure class="shot${wide}"><img alt="${escape(alt)}" src="data:image/jpeg;base64,${bytes}"><figcaption>${inline(alt)}</figcaption></figure>`;
      });
      out.push(`<div class="shots">${figures.join("")}</div>`);
    } else if (/^---$/.test(line) || line.trim() === "") {
      i++;
    } else {
      out.push(`<p>${inline(take((l) => l.trim() !== "" && !/^([#|>]|- |!\[)/.test(l)).join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

const files = readdirSync(join(QA, "manual"))
  .filter((name) => name.endsWith(".md"))
  .sort();
const bodies = files.map((name) =>
  render(readFileSync(join(QA, "manual", name), "utf8"), name.replace(/\W+/g, "")),
);

const chapters = [...new Set(pages.map((page) => page.chapter))];
const index = `<h1 id="index">Todas las direcciones</h1>
<p>Toca un nombre para ir a su explicación. En inglés son las mismas direcciones con <code>/en</code> en lugar de <code>/es</code>. Lo que va entre <code>&lt; &gt;</code> es un código que Guidesk pone solo.</p>
${chapters
  .map(
    (chapter) => `<h3>${inline(chapter)}</h3><table class="index"><tbody>${pages
      .filter((page) => page.chapter === chapter)
      .map(
        (page) => `<tr><td><a href="#${page.id}">${inline(page.title)}</a></td><td>${page.html}</td></tr>`,
      )
      .join("")}</tbody></table>`,
  )
  .join("\n")}`;
const contents = `<nav><h2>Contenido</h2><ol>${toc
  .filter((entry) => entry.level === 1)
  .map((entry) => `<li><a href="#${entry.id}">${inline(entry.text)}</a></li>`)
  .join("")}<li><a href="#index">Todas las direcciones</a></li></ol></nav>`;

const logo = readFileSync(join(QA, "../brand/logo/guidesk-logo.svg"), "utf8");
const css = readFileSync(join(QA, "build/print.css"), "utf8");
const edition = new Intl.DateTimeFormat("es-CR", { dateStyle: "long", timeZone: "America/Costa_Rica" });
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Guidesk: guía de pruebas para socios</title><style>${css}</style></head><body>
<div class="cover">${logo}<h1>Guía de pruebas para socios</h1><p>Todas las páginas, qué hace cada una, de dónde salen sus datos y cómo probarlas.</p><p class="edition">Ambiente de pruebas (staging) · ${edition.format(new Date())}</p>${contents}</div>
${bodies.join("\n")}
${index}
</body></html>`;

const { chromium } = createRequire(join(QA, "../../e2e/package.json"))("@playwright/test");
const page = join(tmpdir(), `guidesk-qa-${process.pid}.html`);
writeFileSync(page, html);
const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  await tab.goto(pathToFileURL(page).href);
  await tab.pdf({
    path: output,
    format: "Letter",
    printBackground: true,
    outline: true,
    tagged: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="width:100%;font:8px -apple-system,Helvetica,Arial;color:#6c6c70;padding:0 16mm;display:flex;justify-content:space-between"><span>Guidesk · Guía de pruebas</span><span class="pageNumber"></span></div>',
    margin: { top: "14mm", bottom: "16mm", left: "14mm", right: "14mm" },
  });
} finally {
  await browser.close();
}
console.log(`${output}: ${pages.length} pages of the product, ${files.length} source files`);
