/**
 * Writes src/properties/cr-divisions-data.ts from data/cr-divisions.csv (spec 026, research R11).
 * Run with `pnpm --filter @guidesk/domain cr:generate` after updating the CSV from the Instituto
 * Geográfico Nacional's district layer; `test/properties/cr-divisions.test.ts` fails when the two
 * files differ.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderCrDivisions } from "./cr-divisions-render.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const csv = readFileSync(`${root}data/cr-divisions.csv`, "utf8");
writeFileSync(`${root}src/properties/cr-divisions-data.ts`, renderCrDivisions(csv));
console.warn("Wrote src/properties/cr-divisions-data.ts");
