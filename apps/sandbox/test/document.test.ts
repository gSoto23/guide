import { describe, expect, it } from "vitest";
import { processMediaDocument } from "../src/file-processor/media-document.js";
import { PDF_MAX_PAGES, readPdf } from "../src/file-processor/pdf.js";

/**
 * The `document` mode (feature 003 T104, research R9, AC-SEC-009): text PDFs read per page, page
 * and size limits, encrypted files refused, scanned pages read by recognition only behind the
 * flag, and files that are not PDFs refused by their magic bytes. Every PDF here is built by the
 * test from synthetic text.
 */
function escapePdf(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * A minimal PDF: one page per entry, each with one line of Helvetica text (or none). `objects`
 * come first (numbered from 1), `catalog` and `page` are added to those dictionaries.
 */
function buildPdf(
  pages: (string | null)[],
  options: { encrypted?: boolean; objects?: string[]; catalog?: string; page?: string } = {},
): Buffer {
  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  for (const object of options.objects ?? []) add(object);
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = objects.length + 1 + pages.length * 2;
  const kids: number[] = [];
  for (const text of pages) {
    const stream = text ? `BT /F1 12 Tf 72 720 Td (${escapePdf(text)}) Tj ET` : "";
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R${options.page ?? ""} >>`,
      ),
    );
  }
  add(
    `<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(" ")}] /Count ${kids.length} >>`,
  );
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R${options.catalog ?? ""} >>`);
  const encrypt = options.encrypted
    ? add(
        `<< /Filter /Standard /V 1 /R 2 /O <${"ab".repeat(32)}> /U <${"cd".repeat(32)}> /P -44 >>`,
      )
    : null;
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${
    encrypt ? ` /Encrypt ${encrypt} 0 R /ID [<${"01".repeat(16)}> <${"01".repeat(16)}>]` : ""
  } >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

const recognizer = (text: string) => {
  const calls: Buffer[] = [];
  return {
    calls,
    recognize: async (image: Buffer) => {
      calls.push(image);
      return text;
    },
  };
};

describe("the document mode (T104)", () => {
  it("reads the text of each page", async () => {
    const pdf = buildPdf([
      "La lavadora usa el programa corto para toallas.",
      "El filtro se limpia una vez al mes con agua tibia.",
    ]);
    const result = await readPdf(pdf, { recognizer: recognizer(""), readScannedPages: false });
    expect(result).toMatchObject({ pages: 2, scannedPages: 0 });
    expect("text" in result && result.text).toContain("programa corto");
    expect("text" in result && result.text).toContain("filtro se limpia");
  });

  it(`refuses more than ${PDF_MAX_PAGES} pages`, async () => {
    const pdf = buildPdf(
      Array.from({ length: PDF_MAX_PAGES + 1 }, (_, n) => `Página ${n} del manual.`),
    );
    expect(await readPdf(pdf, { recognizer: recognizer(""), readScannedPages: false })).toEqual({
      error: "too_many_pages",
    });
  });

  it("refuses an encrypted PDF as password_protected", async () => {
    const pdf = buildPdf(["Contenido protegido del manual."], { encrypted: true });
    expect(await readPdf(pdf, { recognizer: recognizer(""), readScannedPages: false })).toEqual({
      error: "password_protected",
    });
  });

  it("reads scanned pages by recognition only behind the flag", async () => {
    const pdf = buildPdf([null, "Esta página sí tiene texto para leer."]);
    const off = recognizer("Texto reconocido del escaneo.");
    const without = await readPdf(pdf, { recognizer: off, readScannedPages: false });
    expect(without).toMatchObject({ pages: 2, scannedPages: 1 });
    expect(off.calls).toHaveLength(0);
    expect("text" in without && without.text).not.toContain("reconocido");

    const on = recognizer("Texto reconocido del escaneo.");
    const withFlag = await readPdf(pdf, { recognizer: on, readScannedPages: true });
    expect(withFlag).toMatchObject({ pages: 2, scannedPages: 1 });
    expect(on.calls).toHaveLength(1);
    expect(on.calls[0]!.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect("text" in withFlag && withFlag.text).toContain("reconocido");
  });

  it("refuses a renamed archive and other files by their magic bytes (AC-SEC-009)", async () => {
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64)]);
    expect(await readPdf(zip, { recognizer: recognizer(""), readScannedPages: false })).toEqual({
      error: "unsupported_type",
    });
    const fake = Buffer.from("%PDF-1.4 this is not really a pdf");
    expect(await readPdf(fake, { recognizer: recognizer(""), readScannedPages: false })).toEqual({
      error: "unreadable",
    });
  });

  it("refuses a file over 20 MB", async () => {
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(20 * 1024 * 1024)]);
    expect(await readPdf(big, { recognizer: recognizer(""), readScannedPages: false })).toEqual({
      error: "too_large",
    });
  });
});

/** Spec 026 (T065, R14): a block's PDF is checked and stored as it came, never read. */
describe("the media_document mode (spec 026)", () => {
  const prefix = "media/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/";
  const sink = () => {
    const puts: { key: string; bytes: Buffer; contentType: string }[] = [];
    return {
      puts,
      put: async (key: string, bytes: Buffer, contentType: string) =>
        void puts.push({ key, bytes, contentType }),
    };
  };

  it("stores a PDF unchanged as the original variant", async () => {
    const pdf = buildPdf(["Reglamento del condominio: silencio después de las 22:00."]);
    const target = sink();
    const result = await processMediaDocument(pdf, prefix, target);
    expect(result).toEqual({
      media: {
        kind: "document",
        variants: {
          original: {
            key: `${prefix}original.pdf`,
            bytes: pdf.length,
            contentType: "application/pdf",
          },
        },
        bytes: pdf.length,
      },
    });
    expect(target.puts).toHaveLength(1);
    expect(target.puts[0]!.bytes.equals(pdf)).toBe(true);
  });

  it("refuses files that are not PDFs, broken or encrypted PDFs, and files over 10 MB", async () => {
    const target = sink();
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64)]);
    expect(await processMediaDocument(zip, prefix, target)).toEqual({ error: "unsupported_type" });
    const fake = Buffer.from("%PDF-1.4 this is not really a pdf");
    expect(await processMediaDocument(fake, prefix, target)).toEqual({ error: "unreadable" });
    const locked = buildPdf(["Contenido protegido."], { encrypted: true });
    expect(await processMediaDocument(locked, prefix, target)).toEqual({
      error: "password_protected",
    });
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(10 * 1024 * 1024)]);
    expect(await processMediaDocument(big, prefix, target)).toEqual({ error: "too_large" });
    expect(target.puts).toHaveLength(0);
  });

  it("refuses PDFs with scripts, launch actions or attached files, also behind escaped names (audit S7)", async () => {
    const target = sink();
    const text = ["Manual de la casa."];
    const active = [
      // A script run on open, its name escaped so only the parsed document shows it.
      buildPdf(text, { catalog: " /OpenAction << /S /J#61vaScript /JS (app.alert\\(1\\)) >>" }),
      // Document-level scripts in the name tree, escaped the same way.
      buildPdf(text, {
        objects: ["<< /S /J#61vaScript /JS (app.alert\\(2\\)) >>"],
        catalog: " /Names << /J#61vaScript << /Names [(init) 1 0 R] >> >>",
      }),
      // A launch action behind a link.
      buildPdf(text, {
        page: " /Annots [<< /Type /Annot /Subtype /Link /Rect [0 0 100 100] /A << /S /Launch /F (calc.exe) >> >>]",
      }),
      // An attached file, its names escaped.
      buildPdf(text, {
        objects: ["<< /Length 4 >>\nstream\nhola\nendstream"],
        catalog:
          " /Names << /Embedded#46iles << /Names [(nota.txt) << /Type /Filespec /F (nota.txt) /EF << /F 1 0 R >> >>] >> >>",
      }),
      // A form field that runs a script when touched.
      buildPdf(text, {
        catalog: " /AcroForm << /Fields [] >>",
        page: " /Annots [<< /Type /Annot /Subtype /Widget /FT /Btn /T (b) /Rect [0 0 50 50] /AA << /D << /S /J#61vaScript /JS (app.alert\\(3\\)) >> >> >>]",
      }),
    ];
    for (const pdf of active) {
      expect(await processMediaDocument(pdf, prefix, target)).toEqual({ error: "active_content" });
    }
    expect(target.puts).toHaveLength(0);
    // An open action that only goes to the first page is fine (font is 1, content 2, page 3).
    // Past the time limit, the check stops and the file is unreadable.
    expect(await processMediaDocument(buildPdf(text), prefix, target, AbortSignal.abort())).toEqual(
      { error: "unreadable" },
    );
    const plain = buildPdf(text, { catalog: " /OpenAction [3 0 R /Fit]" });
    expect(await processMediaDocument(plain, prefix, target)).toMatchObject({
      media: { kind: "document" },
    });
  });
});
