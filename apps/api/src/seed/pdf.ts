/**
 * The seed's block document (spec 039 FR-013, research R5): one A4 page of PDF 1.4 set in the
 * base Helvetica, whose text uses WinAnsi so Spanish accents print. It has no script, form, link
 * or attachment, so the file processor's active-content check passes as it does for a host's.
 */
export const SEED_PDF_CONTENT_TYPE = "application/pdf";

export interface SeedDocument {
  title: string;
  lines: readonly string[];
}

/** Casa Prueba Completa's house rules, to print. */
const SEED_DOCUMENT: SeedDocument = {
  title: "Reglas de la casa",
  lines: [
    "Gracias por cuidar la casa como si fuera tuya.",
    "",
    "1. No se permiten fiestas ni eventos.",
    "2. Horas de silencio de 22:00 a 7:00.",
    "3. No se permite fumar dentro de la casa.",
    "4. No se permiten mascotas.",
    "5. Separa la basura: orgánico en el verde, reciclaje en el azul.",
    "",
    "¿Algo no funciona? Escríbenos por el chat de la guía.",
  ],
};

/** A PDF string: WinAnsi bytes, with the backslash and the parentheses escaped. */
function pdfString(text: string): string {
  const latin = [...text]
    .map((char) => (char.charCodeAt(0) <= 0xff ? char : "?"))
    .join("")
    .replace(/[\\()]/g, (char) => `\\${char}`);
  return `(${latin})`;
}

export function seedPdf(document: SeedDocument = SEED_DOCUMENT): Buffer {
  const content = [
    "BT",
    "/F1 20 Tf",
    "72 770 Td",
    `${pdfString(document.title)} Tj`,
    "/F1 12 Tf",
    "18 TL",
    "0 -36 Td",
    ...document.lines.map((line) => `${pdfString(line)} Tj T*`),
    "ET",
  ].join("\n");
  const stream = Buffer.from(content, "latin1");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
      "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${stream.length} >>\nstream\n${content}\nendstream`,
  ];
  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n", "latin1")];
  let length = parts[0]!.length;
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(length);
    const part = Buffer.from(`${index + 1} 0 obj\n${body}\nendobj\n`, "latin1");
    parts.push(part);
    length += part.length;
  });
  const xref = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(length),
    "%%EOF",
    "",
  ].join("\n");
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}
