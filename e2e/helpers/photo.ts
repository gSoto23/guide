import type { Page } from "@playwright/test";

/**
 * A real JPEG drawn in the page (a sky, a sun, and a house front), as an upload buffer: 800 × 500,
 * or that drawing scaled to `width` with its proportions.
 */
export async function drawnPhoto(page: Page, width = 800): Promise<Buffer> {
  const dataUrl = await page.evaluate((wide) => {
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = Math.round((wide * 500) / 800);
    const g = canvas.getContext("2d");
    if (!g) throw new Error("No 2D canvas in this browser");
    g.scale(wide / 800, wide / 800);
    g.fillStyle = "#7fb8d8";
    g.fillRect(0, 0, 800, 500);
    g.fillStyle = "#f5bc4c";
    g.beginPath();
    g.arc(640, 110, 55, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fbf3e6";
    g.fillRect(220, 210, 360, 200);
    g.fillStyle = "#b4452a";
    g.fillRect(370, 300, 60, 110);
    return canvas.toDataURL("image/jpeg", 0.85);
  }, width);
  const [, base64 = ""] = dataUrl.split(",");
  return Buffer.from(base64, "base64");
}
