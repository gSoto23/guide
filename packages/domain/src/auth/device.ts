/** A session's browser and system, read from its User-Agent (spec 036a FR-032, research R8). */
export interface DeviceParts {
  browser: string | null;
  os: string | null;
}

const BROWSERS: readonly [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: readonly [RegExp, string][] = [
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/Mac OS X/, "macOS"],
  [/Windows/, "Windows"],
  [/Linux/, "Linux"],
];

function first(table: readonly [RegExp, string][], userAgent: string): string | null {
  return table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

/** Browser and system names (brand names, so not translated), or null when unknown. */
export function deviceParts(userAgent: string | null | undefined): DeviceParts {
  const ua = userAgent ?? "";
  return { browser: first(BROWSERS, ua), os: first(SYSTEMS, ua) };
}
