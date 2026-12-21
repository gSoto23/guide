/**
 * The seed's invoice photos (spec 031b T016, research R6): a white receipt drawn with a 5 × 7
 * bitmap font under a large «PRUEBA» mark, written as a baseline grayscale JPEG, a type a cashier's
 * phone sends. No dependency: the encoder below follows ITU T.81 with its example tables.
 */
export const INVOICE_WIDTH = 600;
export const INVOICE_HEIGHT = 896;
const WHITE = 255;
const INK = 32;
const MARK = 70;

export interface InvoiceText {
  business: string;
  /** Local date and time, as printed. */
  issued: string;
  reference: string;
  lines: { label: string; amountCrc: number }[];
  totalCrc: number;
}

export interface GrayRaster {
  width: number;
  height: number;
  pixels: Uint8Array;
}

// 5 × 7 glyphs, one number per row, the leftmost pixel in bit 4.
const GLYPHS: Record<string, readonly number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  A: [0x0e, 0x11, 0x11, 0x11, 0x1f, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  "/": [0, 0x01, 0x02, 0x04, 0x08, 0x10, 0],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  "%": [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03],
};

/** Upper case without accents; anything the font lacks becomes a space. */
function printable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^ 0-9A-Z.,:\-/#%]/g, " ");
}

/** Colones with a thin gap per thousand, as on a till slip: «18 500». */
function amount(crc: number): string {
  const digits = String(crc);
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= 3)
    groups.unshift(digits.slice(Math.max(0, end - 3), end));
  return groups.join(" ");
}

/** The width of a line in the 5 × 7 font at `scale`, one column of gap between letters. */
export function textWidth(text: string, scale: number): number {
  return printable(text).length * 6 * scale - scale;
}

/** Calls `dot` for each lit square of `raw` in the 5 × 7 font, its top left at (x, y). */
export function textDots(
  raw: string,
  x: number,
  y: number,
  scale: number,
  dot: (x: number, y: number, size: number) => void,
): void {
  [...printable(raw)].forEach((char, index) => {
    const glyph = GLYPHS[char] ?? GLYPHS[" "]!;
    glyph.forEach((bits, row) => {
      for (let col = 0; col < 5; col += 1) {
        if (bits & (0x10 >> col)) dot(x + (index * 6 + col) * scale, y + row * scale, scale);
      }
    });
  });
}

/** The receipt's pixels: the mark, the business, the date, three lines and the total. */
export function invoiceRaster(input: InvoiceText): GrayRaster {
  const width = INVOICE_WIDTH;
  const height = INVOICE_HEIGHT;
  const pixels = new Uint8Array(width * height).fill(WHITE);
  const fill = (x: number, y: number, w: number, h: number, value: number) => {
    for (let row = Math.max(0, y); row < Math.min(height, y + h); row += 1) {
      pixels.fill(value, row * width + Math.max(0, x), row * width + Math.min(width, x + w));
    }
  };
  const write = (raw: string, x: number, y: number, scale: number, value = INK) =>
    textDots(raw, x, y, scale, (left, top, size) => fill(left, top, size, size, value));
  const centred = (raw: string, y: number, scale: number, value = INK) =>
    write(raw, Math.round((width - textWidth(raw, scale)) / 2), y, scale, value);
  const right = (raw: string, y: number, scale: number) =>
    write(raw, width - 48 - textWidth(raw, scale), y, scale);

  // The frame and the mark.
  fill(24, 24, width - 48, 4, INK);
  fill(24, height - 28, width - 48, 4, INK);
  fill(24, 24, 4, height - 48, INK);
  fill(width - 28, 24, 4, height - 48, INK);
  centred("PRUEBA", 56, 14, MARK);

  centred(input.business, 196, 3);
  centred("FACTURA DE PRUEBA", 236, 3);
  write(`FECHA: ${input.issued}`, 48, 300, 3);
  write(`REF: ${input.reference}`, 48, 336, 3);
  fill(48, 384, width - 96, 3, INK);

  let y = 412;
  for (const line of input.lines) {
    write(line.label, 48, y, 3);
    right(amount(line.amountCrc), y, 3);
    y += 44;
  }
  fill(48, y + 4, width - 96, 3, INK);
  write("TOTAL CRC", 48, y + 32, 4);
  right(amount(input.totalCrc), y + 32, 4);

  centred("DOCUMENTO DE PRUEBA", height - 160, 3);
  centred("SIN VALOR FISCAL", height - 124, 3);
  centred("PRUEBA", height - 84, 5, MARK);
  return { width, height, pixels };
}

// Baseline JPEG ----------------------------------------------------------------------------------

/** Zig-zag position → natural (row × 8 + column) position. */
const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20,
  13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52,
  45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];

/** T.81 Table K.1, the luminance quantization table, in natural order. */
const LUMINANCE_QUANT = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113,
  92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];

/** T.81 Tables K.3 and K.5: code counts per length 1–16, then the symbols. */
const DC_COUNTS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const DC_SYMBOLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const AC_COUNTS = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
const AC_SYMBOLS = [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
  0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
  0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
  0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
  0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
];

type HuffmanTable = Map<number, { code: number; length: number }>;

/** T.81 Annex C: canonical codes from the counts per length. */
function huffman(counts: readonly number[], symbols: readonly number[]): HuffmanTable {
  const table: HuffmanTable = new Map();
  let code = 0;
  let next = 0;
  counts.forEach((count, index) => {
    for (let i = 0; i < count; i += 1) {
      table.set(symbols[next]!, { code, length: index + 1 });
      code += 1;
      next += 1;
    }
    code <<= 1;
  });
  return table;
}

const DC_TABLE = huffman(DC_COUNTS, DC_SYMBOLS);
const AC_TABLE = huffman(AC_COUNTS, AC_SYMBOLS);

/** cos((2x + 1)uπ/16), with the 1/√2 factor folded into u = 0. */
const COSINES = Array.from({ length: 8 }, (_, u) =>
  Array.from(
    { length: 8 },
    (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u === 0 ? Math.SQRT1_2 : 1),
  ),
);

class BitWriter {
  private readonly bytes: number[] = [];
  private buffer = 0;
  private count = 0;

  write(value: number, length: number): void {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
      this.buffer = (this.buffer << 1) | ((value >> bit) & 1);
      this.count += 1;
      if (this.count === 8) this.flushByte();
    }
  }

  /** Pads the last byte with ones (T.81 F.1.2.3). */
  finish(): number[] {
    if (this.count > 0) this.write(0xff, 8 - this.count);
    return this.bytes;
  }

  private flushByte(): void {
    this.bytes.push(this.buffer);
    // A 0xFF byte in the scan is followed by a stuffed zero.
    if (this.buffer === 0xff) this.bytes.push(0);
    this.buffer = 0;
    this.count = 0;
  }
}

/** The bits that encode `value` in its size category, and the category. */
function magnitude(value: number): { size: number; bits: number } {
  const size = value === 0 ? 0 : Math.floor(Math.log2(Math.abs(value))) + 1;
  return { size, bits: value >= 0 ? value : value + (1 << size) - 1 };
}

function emit(writer: BitWriter, table: HuffmanTable, symbol: number): void {
  const entry = table.get(symbol);
  if (!entry) throw new Error(`No Huffman code for symbol ${symbol}`);
  writer.write(entry.code, entry.length);
}

function segment(marker: number, body: readonly number[]): number[] {
  const length = body.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...body];
}

/** A baseline JPEG of `raster`, whose sides are multiples of 8. */
function encodeGrayJpeg(raster: GrayRaster, quality = 90): Buffer {
  const { width, height, pixels } = raster;
  if (width % 8 !== 0 || height % 8 !== 0) throw new Error("Sides must be multiples of 8");
  const scale = quality < 50 ? 5000 / quality : 200 - quality * 2;
  const quant = LUMINANCE_QUANT.map((value) =>
    Math.min(255, Math.max(1, Math.floor((value * scale + 50) / 100))),
  );

  const writer = new BitWriter();
  const block = new Float64Array(64);
  const rows = new Float64Array(64);
  let previousDc = 0;
  for (let top = 0; top < height; top += 8) {
    for (let left = 0; left < width; left += 8) {
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 8; x += 1)
          block[y * 8 + x] = pixels[(top + y) * width + left + x]! - 128;
      }
      // The 2-D DCT as two passes of the 1-D one: rows, then columns.
      for (let y = 0; y < 8; y += 1) {
        for (let u = 0; u < 8; u += 1) {
          let sum = 0;
          for (let x = 0; x < 8; x += 1) sum += block[y * 8 + x]! * COSINES[u]![x]!;
          rows[y * 8 + u] = sum / 2;
        }
      }
      const coefficients = new Array<number>(64);
      for (let u = 0; u < 8; u += 1) {
        for (let v = 0; v < 8; v += 1) {
          let sum = 0;
          for (let y = 0; y < 8; y += 1) sum += rows[y * 8 + u]! * COSINES[v]![y]!;
          coefficients[v * 8 + u] = Math.round(sum / 2 / quant[v * 8 + u]!);
        }
      }

      const dc = coefficients[0]!;
      const diff = magnitude(dc - previousDc);
      previousDc = dc;
      emit(writer, DC_TABLE, diff.size);
      if (diff.size > 0) writer.write(diff.bits, diff.size);
      let run = 0;
      for (let k = 1; k < 64; k += 1) {
        const value = coefficients[ZIGZAG[k]!]!;
        if (value === 0) {
          run += 1;
          continue;
        }
        while (run > 15) {
          emit(writer, AC_TABLE, 0xf0);
          run -= 16;
        }
        const ac = magnitude(value);
        emit(writer, AC_TABLE, (run << 4) | ac.size);
        writer.write(ac.bits, ac.size);
        run = 0;
      }
      if (run > 0) emit(writer, AC_TABLE, 0x00);
    }
  }

  return Buffer.from([
    0xff,
    0xd8,
    // JFIF 1.1, no density, no thumbnail.
    ...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...segment(0xdb, [0x00, ...ZIGZAG.map((position) => quant[position]!)]),
    ...segment(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]),
    ...segment(0xc4, [0x00, ...DC_COUNTS, ...DC_SYMBOLS, 0x10, ...AC_COUNTS, ...AC_SYMBOLS]),
    ...segment(0xda, [1, 1, 0x00, 0, 63, 0]),
    ...writer.finish(),
    0xff,
    0xd9,
  ]);
}

/** The invoice photo's bytes. */
export function invoiceJpeg(input: InvoiceText): Buffer {
  return encodeGrayJpeg(invoiceRaster(input));
}
