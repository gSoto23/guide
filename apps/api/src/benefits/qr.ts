import QRCode from "qrcode";
import type { QrData } from "@guidesk/contracts";

/** Quiet zone around the symbol, in modules. */
const MARGIN = 2;

/**
 * A QR code as data (spec 028 research R8): one SVG path of 1 × 1 squares on a `size` grid, built
 * from runs of dark modules in each row. The path uses only `M`, `h`, `V`, `H`, `z`, digits and
 * spaces, so the guide checks it against QR_PATH_PATTERN and never renders markup from the API.
 */
export function qrData(text: string): QrData {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const count = modules.size;
  const parts: string[] = [];
  for (let row = 0; row < count; row++) {
    let col = 0;
    while (col < count) {
      if (!modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < count && modules.get(row, col)) col++;
      const x = start + MARGIN;
      const y = row + MARGIN;
      parts.push(`M${x} ${y}h${col - start}V${y + 1}H${x}z`);
    }
  }
  return { size: count + MARGIN * 2, path: parts.join("") };
}
