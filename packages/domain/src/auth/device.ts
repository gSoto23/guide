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

/** The label stored with a session and in the security log, in English: «Chrome on macOS». */
export function deviceLabel({ browser, os }: DeviceParts): string {
  return `${browser ?? "Browser"} on ${os ?? "unknown OS"}`;
}

/** The names in a stored label, so the page can say it in its own language (spec 038 FR-059). */
export function labelParts(label: string | null | undefined): DeviceParts {
  const [browser = "", os = ""] = (label ?? "").split(" on ");
  const known = (table: readonly [RegExp, string][], name: string) =>
    table.some(([, value]) => value === name) ? name : null;
  return { browser: known(BROWSERS, browser), os: known(SYSTEMS, os) };
}

/** Browser and system names (brand names, so not translated), or null when unknown. */
export function deviceParts(userAgent: string | null | undefined): DeviceParts {
  const ua = userAgent ?? "";
  return { browser: first(BROWSERS, ua), os: first(SYSTEMS, ua) };
}
