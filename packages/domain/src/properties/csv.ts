import {
  defaultGuideLanguages,
  normalizeAddressKey,
  REQUIRED_FACTS,
  TIME_OF_DAY,
  type CoreFacts,
  type GuideLanguage,
} from "./core-facts.js";
import { readMapLink } from "../maps/read-link.js";
import { ACCESS_METHODS, requiredCodes, type AccessMethod, type CardCode } from "./house-data.js";
import { containsRestrictedValue } from "./restricted-values.js";
import { COUNTRY_ZONES } from "./time-zone-data.js";
import { isKnownTimeZone, suggestTimeZone, timeZoneMatchesCountry } from "./time-zones.js";

/**
 * CSV import rules (feature 002 US5, FR-037 to FR-042, research R10): the template, header
 * aliases, row validation, duplicate warnings, and the error file. Parsing the bytes happens in
 * the sandbox's file processor; this module only sees cells.
 *
 * Calendar links and access codes are restricted: a row's link and codes are returned apart from
 * its values, so they are never stored with them, and the error file leaves their columns empty.
 *
 * Spec 026 (research R13): the Costa Rica address reuses `region` (provincia), `city` (cantón)
 * and `addressLine1` (otras señas), and adds the distrito; the access method, its codes and a
 * map link or coordinates for the pin are new columns.
 *
 * Spec 032b (research R10): the Wi-Fi network, its password (restricted, like the codes) and the
 * house rules are new columns, so a house starts with its guide's basics.
 */
export const CSV_COLUMNS = [
  "name",
  "region",
  "city",
  "district",
  "addressLine1",
  "addressUnit",
  "postalCode",
  "country",
  "timeZone",
  "checkInTime",
  "checkoutTime",
  "maxGuests",
  "guideLanguages",
  "accessMethod",
  "gateCode",
  "lockboxCode",
  "wifiNetwork",
  "wifiPassword",
  "houseRules",
  "mapLink",
  "calendarUrl",
] as const;
export type CsvColumn = (typeof CSV_COLUMNS)[number];
/** The columns never kept with a row's values. */
type CsvRestrictedColumn = "calendarUrl" | "gateCode" | "lockboxCode" | "wifiPassword";
export type CsvValueColumn = Exclude<CsvColumn, CsvRestrictedColumn>;
export type CsvLanguage = "es" | "en";

/** Up to 500 data rows and 2 MB per file (FR-038). */
export const CSV_MAX_DATA_ROWS = 500;
export const CSV_MAX_BYTES = 2 * 1024 * 1024;

/** Cells of one row by column, as typed. */
export type CsvCells = Partial<Record<CsvColumn, string>>;

/** An error or warning about a row: the column, the code, and for duplicates the first row. */
export interface CsvIssue {
  column?: CsvColumn;
  code: string;
  row?: number;
}

export const CSV_HEADERS: Record<CsvLanguage, Record<CsvColumn, string>> = {
  es: {
    name: "Nombre",
    region: "Provincia",
    city: "Cantón",
    district: "Distrito",
    addressLine1: "Otras señas",
    addressUnit: "Unidad",
    postalCode: "Código postal",
    country: "País",
    timeZone: "Zona horaria",
    checkInTime: "Hora de entrada",
    checkoutTime: "Hora de salida",
    maxGuests: "Máximo de huéspedes",
    guideLanguages: "Idiomas de la guía",
    accessMethod: "Método de acceso",
    gateCode: "Código de portón",
    lockboxCode: "Código de caja",
    wifiNetwork: "Red Wi-Fi",
    wifiPassword: "Contraseña de Wi-Fi",
    houseRules: "Normas de la casa",
    mapLink: "Enlace del mapa o coordenadas",
    calendarUrl: "Enlace del calendario (iCal)",
  },
  en: {
    name: "Name",
    region: "Province or state",
    city: "Canton or city",
    district: "District",
    addressLine1: "Address details",
    addressUnit: "Unit",
    postalCode: "Postal code",
    country: "Country",
    timeZone: "Time zone",
    checkInTime: "Check-in time",
    checkoutTime: "Checkout time",
    maxGuests: "Maximum guests",
    guideLanguages: "Guide languages",
    accessMethod: "Access method",
    gateCode: "Gate code",
    lockboxCode: "Lockbox code",
    wifiNetwork: "Wi-Fi network",
    wifiPassword: "Wi-Fi password",
    houseRules: "House rules",
    mapLink: "Map link or coordinates",
    calendarUrl: "Calendar link (iCal)",
  },
};

/** More header names a spreadsheet may use, besides the template's own (FR-037). */
const MORE_ALIASES: Record<CsvColumn, Record<CsvLanguage, readonly string[]>> = {
  name: { es: ["nombre de la propiedad", "propiedad"], en: ["property name", "property"] },
  addressLine1: {
    es: ["calle y numero", "calle", "direccion", "direccion linea 1", "senas"],
    en: ["street and number", "street", "street line", "address", "address line 1"],
  },
  addressUnit: {
    es: ["apartamento", "apto", "numero de unidad"],
    en: ["apartment", "apt", "suite", "address line 2"],
  },
  city: { es: ["ciudad", "localidad"], en: ["city", "town", "canton"] },
  region: {
    es: ["provincia o region", "region", "estado", "departamento"],
    en: ["state or region", "state", "region", "province", "county"],
  },
  district: { es: [], en: [] },
  postalCode: { es: ["cp"], en: ["zip", "zip code", "postcode"] },
  country: { es: [], en: [] },
  timeZone: { es: [], en: ["timezone"] },
  checkInTime: {
    es: ["entrada", "hora de llegada", "check in"],
    en: ["check in", "checkin", "checkin time", "arrival time"],
  },
  checkoutTime: {
    es: ["salida", "check out"],
    en: ["checkout", "check out", "check out time", "departure time"],
  },
  maxGuests: {
    es: ["huespedes", "capacidad", "personas"],
    en: ["max guests", "guests", "capacity"],
  },
  guideLanguages: { es: ["idiomas", "idioma"], en: ["languages", "language"] },
  accessMethod: { es: ["acceso", "tipo de acceso"], en: ["access", "check in method"] },
  gateCode: { es: ["codigo del porton"], en: [] },
  lockboxCode: {
    es: ["codigo de caja de llaves", "codigo de la caja"],
    en: ["keybox code", "key box code"],
  },
  wifiNetwork: {
    es: ["wifi", "red wifi", "red", "nombre de la red", "ssid"],
    en: ["wifi", "wifi name", "network", "network name", "ssid"],
  },
  wifiPassword: {
    es: ["clave wifi", "clave de wifi", "contrasena wifi", "contrasena"],
    en: ["wifi key", "password"],
  },
  houseRules: {
    es: ["normas", "reglas", "reglas de la casa"],
    en: ["rules"],
  },
  mapLink: {
    es: ["enlace del mapa", "mapa", "coordenadas", "ubicacion"],
    en: ["map link", "map", "coordinates", "location"],
  },
  calendarUrl: {
    es: ["enlace del calendario", "calendario", "enlace ical", "ical"],
    en: ["calendar link", "calendar", "ical link", "ical url", "ical"],
  },
};

/** Lowercase, without accents, punctuation runs, or extra spaces. */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

/** Folded header name → its column and the languages it belongs to. */
let headerIndex: Map<string, { column: CsvColumn; languages: Set<CsvLanguage> }> | null = null;

function headers() {
  if (headerIndex) return headerIndex;
  const index = new Map<string, { column: CsvColumn; languages: Set<CsvLanguage> }>();
  const add = (name: string, column: CsvColumn, language: CsvLanguage) => {
    const key = fold(name);
    const entry = index.get(key) ?? { column, languages: new Set<CsvLanguage>() };
    entry.languages.add(language);
    index.set(key, entry);
  };
  for (const column of CSV_COLUMNS) {
    for (const language of ["es", "en"] as const) {
      add(CSV_HEADERS[language][column], column, language);
      for (const alias of MORE_ALIASES[column][language]) add(alias, column, language);
    }
    // The canonical key, as an export from another tool might use it.
    add(column, column, "en");
  }
  headerIndex = index;
  return index;
}

export type CsvHeaderResult =
  | { ok: true; columns: (CsvColumn | null)[]; language: CsvLanguage }
  | { ok: false; error: "missing_name_column" | "duplicate_column" };

/**
 * Maps a header row to columns, matching Spanish and English names without case or accents
 * (FR-037). Unknown columns are ignored. The file's language is the one most headers are in,
 * Spanish on a tie; it decides the default guide languages of rows that leave them blank.
 */
export function readCsvHeader(header: readonly string[]): CsvHeaderResult {
  const index = headers();
  const columns: (CsvColumn | null)[] = [];
  const seen = new Set<CsvColumn>();
  let spanish = 0;
  let english = 0;
  for (const cell of header) {
    const entry = index.get(fold(cell));
    if (!entry) {
      columns.push(null);
      continue;
    }
    if (seen.has(entry.column)) return { ok: false, error: "duplicate_column" };
    seen.add(entry.column);
    columns.push(entry.column);
    if (entry.languages.has("es")) spanish += 1;
    if (entry.languages.has("en")) english += 1;
  }
  if (!seen.has("name")) return { ok: false, error: "missing_name_column" };
  return { ok: true, columns, language: english > spanish ? "en" : "es" };
}

/** A row's cells by column, trimmed; columns the header did not map are dropped. */
export function csvCells(row: readonly string[], columns: readonly (CsvColumn | null)[]): CsvCells {
  const cells: CsvCells = {};
  columns.forEach((column, position) => {
    if (column) cells[column] = (row[position] ?? "").trim();
  });
  return cells;
}

export function isBlankCsvRow(cells: CsvCells): boolean {
  return Object.values(cells).every((value) => !value || value.trim() === "");
}

// --- values ---

const MAX_LENGTHS: Partial<Record<CsvColumn, number>> = {
  name: 120,
  addressLine1: 200,
  addressUnit: 100,
  city: 120,
  region: 120,
  postalCode: 20,
  // The property's Wi-Fi network (spec 026) and listing content's text (spec 025).
  wifiNetwork: 64,
  houseRules: 20_000,
};

/** Country names in Spanish and English → ISO code, built on first use. */
let countryIndex: Map<string, string> | null = null;

function countries(): Map<string, string> {
  if (countryIndex) return countryIndex;
  const index = new Map<string, string>();
  const names = ["es", "en"].map((locale) => new Intl.DisplayNames([locale], { type: "region" }));
  for (const code of Object.keys(COUNTRY_ZONES)) {
    for (const display of names) {
      const name = display.of(code);
      if (name && name !== code) index.set(fold(name), code);
    }
  }
  for (const [alias, code] of [
    ["usa", "US"],
    ["eeuu", "US"],
    ["ee uu", "US"],
    ["uk", "GB"],
  ] as const) {
    index.set(alias, code);
  }
  countryIndex = index;
  return index;
}

/** An ISO 3166-1 alpha-2 code, from a code in any case or a country name. */
export function parseCountry(value: string): string | null {
  const trimmed = value.trim();
  if (/^[A-Za-z]{2}$/.test(trimmed)) {
    const code = trimmed.toUpperCase();
    return COUNTRY_ZONES[code] ? code : null;
  }
  return countries().get(fold(trimmed)) ?? null;
}

const ZONE_SHAPE = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){1,2}$|^UTC$/i;

/** The canonical IANA name of a zone written in any case, or null for an unknown zone. */
export function parseTimeZone(value: string): string | null {
  const trimmed = value.trim();
  if (!ZONE_SHAPE.test(trimmed)) return null;
  try {
    const zone = new Intl.DateTimeFormat("en", { timeZone: trimmed }).resolvedOptions().timeZone;
    return isKnownTimeZone(zone) && ZONE_SHAPE.test(zone) ? zone : null;
  } catch {
    return null;
  }
}

/**
 * A time once its spaces are removed. No two parts can match the same characters, so it runs in
 * linear time on any cell (CodeQL js/polynomial-redos).
 */
const TIME_WRITTEN = /^(\d{1,2})(?:[:.h](\d{2})?)?(?::(\d{2}))?(?:(a|p)\.?m\.?)?$/i;
/** Longer than any way of writing a time, such as `12:30:00p.m.`. */
const TIME_MAX_LENGTH = 12;

/**
 * A time as `HH:MM` from the ways spreadsheets and people write it: `15:00`, `9:30`, `11:00:00`,
 * `3 pm`, `3:30 p.m.`, `15h`, or `15.30`. Null when it is not a time of day.
 */
export function parseTimeOfDay(value: string): string | null {
  const compact = value.replace(/\s+/g, "");
  if (compact.length > TIME_MAX_LENGTH) return null;
  const match = TIME_WRITTEN.exec(compact);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] === undefined ? 0 : Number(match[2]);
  const meridiem = match[4]?.toLowerCase();
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (meridiem === "p" ? 12 : 0);
  }
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return TIME_OF_DAY.test(time) ? time : null;
}

const LANGUAGE_WORDS: Record<string, GuideLanguage> = {
  es: "es",
  esp: "es",
  spa: "es",
  espanol: "es",
  castellano: "es",
  spanish: "es",
  en: "en",
  eng: "en",
  ingles: "en",
  english: "en",
};
const LANGUAGE_JOINERS = new Set(["y", "e", "and"]);

/** Guide languages from codes or names, in the order written; null when one is unknown. */
export function parseGuideLanguages(value: string): GuideLanguage[] | null {
  const languages: GuideLanguage[] = [];
  for (const word of fold(value).split(" ")) {
    if (!word || LANGUAGE_JOINERS.has(word)) continue;
    const language = LANGUAGE_WORDS[word];
    if (!language) return null;
    if (!languages.includes(language)) languages.push(language);
  }
  return languages.length > 0 ? languages : null;
}

/** Spec 026 (R13): the five access methods in Spanish and English, folded. */
const ACCESS_METHOD_WORDS: Record<string, AccessMethod> = {
  "caja de llaves": "keybox",
  caja: "keybox",
  keybox: "keybox",
  lockbox: "keybox",
  "key box": "keybox",
  porton: "gate",
  gate: "gate",
  "porton y caja": "gate_keybox",
  "porton y caja de llaves": "gate_keybox",
  "gate and keybox": "gate_keybox",
  "gate and lockbox": "gate_keybox",
  "en persona": "in_person",
  "in person": "in_person",
  recepcion: "reception",
  reception: "reception",
  "front desk": "reception",
};

/** An access method from its name in either language or its stored key; null when unknown. */
function parseAccessMethod(value: string): AccessMethod | null {
  if ((ACCESS_METHODS as readonly string[]).includes(value)) return value as AccessMethod;
  return ACCESS_METHOD_WORDS[fold(value)] ?? null;
}

/** True for an `https:` link of at most 2,048 characters; nothing is fetched (FR-042). */
export function isCalendarLinkFormat(value: string): boolean {
  if (value.length > 2048 || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

// --- rows ---

/** A distrito found by its names, with the official names (spec 026, research R13). */
export interface CsvDistrict {
  province: { name: string };
  canton: { name: string };
  district: { code: string; name: string };
}

/**
 * Finds a Costa Rica distrito by provincia, cantón and distrito names. Injected by the worker
 * from `@guidesk/domain/cr-divisions`, so this module stays free of the division data.
 */
export type CsvDistrictMatcher = (
  province: string,
  canton: string,
  district: string,
) => CsvDistrict | undefined;

/** Errors in these columns leave the row creatable, without that value (FR-042, R13). */
const NON_BLOCKING = new Set<CsvColumn | undefined>([
  "calendarUrl",
  "accessMethod",
  "gateCode",
  "lockboxCode",
  "wifiNetwork",
  "wifiPassword",
  "houseRules",
]);

const CODE_COLUMNS: readonly [CardCode, "gateCode" | "lockboxCode"][] = [
  ["gate", "gateCode"],
  ["lockbox", "lockboxCode"],
];

/** A locked field's value holds at most 200 characters. */
const CODE_MAX_LENGTH = 200;
const MAP_LINK_MAX_LENGTH = 2048;

export interface CsvRow {
  rowNumber: number;
  /**
   * The values to keep, never the calendar link or a code: normalized when valid (country code,
   * `HH:MM`, zone, languages, method, official division names), as typed otherwise, so the error
   * file shows what the host wrote.
   */
  values: Partial<Record<CsvValueColumn, string>>;
  /** The link, only when its format is valid; stored encrypted apart from the values. */
  calendarUrl: string | null;
  /** The codes the access method uses; stored encrypted apart from the values (R13). */
  codes: Record<CardCode, string | null>;
  /** Spec 032b: the Wi-Fi password; stored encrypted apart from the values, like the codes. */
  wifiPassword: string | null;
  /** Spec 026: the house data the row sets besides the facts. */
  house: {
    accessMethod: AccessMethod | null;
    districtCode: string | null;
    pin: { latitude: number; longitude: number } | null;
  };
  /** Facts from the valid values; a blank zone is suggested from the country and city. */
  facts: CoreFacts;
  errors: CsvIssue[];
  warnings: CsvIssue[];
  /** No error outside the link, method and code columns: the row can be created (FR-040). */
  creatable: boolean;
}

/**
 * Validates one row (FR-039): every column is checked and every error kept, never just the
 * first. Only a missing name blocks the row by itself; other missing facts are warnings, and the
 * property is created needing details. An invalid calendar link, access method or code is an
 * error for that column only (FR-042, R13); an unknown distrito is a warning. Spec 028 FR-008a: every
 * row needs the house's location, so a missing or unreadable map link blocks the row.
 */
export function validateCsvRow(
  rowNumber: number,
  cells: CsvCells,
  language: CsvLanguage,
  matchDistrict?: CsvDistrictMatcher,
): CsvRow {
  const errors: CsvIssue[] = [];
  const warnings: CsvIssue[] = [];
  const values: Partial<Record<CsvValueColumn, string>> = {};
  const facts: CoreFacts = {
    name: null,
    addressLine1: null,
    addressUnit: null,
    city: null,
    region: null,
    postalCode: null,
    country: null,
    timeZone: null,
    checkInTime: null,
    checkoutTime: null,
    maxGuests: null,
    guideLanguages: null,
  };
  const failed = new Set<CsvColumn>();
  const fail = (column: CsvColumn, code: string) => {
    errors.push({ column, code });
    failed.add(column);
  };
  const cell = (column: CsvColumn) => (cells[column] ?? "").trim();

  for (const column of [
    "name",
    "addressLine1",
    "addressUnit",
    "city",
    "region",
    "postalCode",
  ] as const) {
    const value = cell(column);
    if (!value) {
      if (column === "name") fail(column, "required");
      continue;
    }
    values[column] = value;
    if (value.length > MAX_LENGTHS[column]!) fail(column, "too_long");
    else facts[column] = value;
  }

  const country = cell("country");
  if (country) {
    const code = parseCountry(country);
    values.country = code ?? country;
    if (code) facts.country = code;
    else fail("country", "invalid_country");
  }

  // Spec 026 (R13): the distrito by name sets the official names and, when blank, the postal
  // code; a Costa Rica row needs no country.
  let districtCode: string | null = null;
  const districtName = cell("district");
  if (districtName) {
    // Kept for the review and the error file, capped like the other names (an unknown distrito
    // only warns, so a long cell never fails the row).
    values.district = districtName.slice(0, MAX_LENGTHS.city);
    const match =
      !failed.has("country") && (!facts.country || facts.country === "CR")
        ? matchDistrict?.(facts.region ?? "", facts.city ?? "", districtName)
        : undefined;
    if (match) {
      districtCode = match.district.code;
      values.district = match.district.name;
      facts.region = values.region = match.province.name;
      facts.city = values.city = match.canton.name;
      if (!facts.postalCode && !failed.has("postalCode")) {
        facts.postalCode = values.postalCode = match.district.code;
      }
      if (!facts.country) facts.country = values.country = "CR";
    } else if (failed.has("country") || (facts.country && facts.country !== "CR")) {
      // Distritos are a Costa Rica address detail: elsewhere the cell is not saved.
      warnings.push({ column: "district", code: "district_not_used" });
    } else {
      warnings.push({ column: "district", code: "unknown_district" });
    }
  }

  const zone = cell("timeZone");
  if (zone) {
    const parsed = parseTimeZone(zone);
    values.timeZone = parsed ?? zone;
    if (!parsed) fail("timeZone", "invalid_time_zone");
    else {
      facts.timeZone = parsed;
      if (facts.country && !timeZoneMatchesCountry(parsed, facts.country)) {
        warnings.push({ column: "timeZone", code: "time_zone_mismatch" });
      }
    }
  } else if (facts.country) {
    facts.timeZone = suggestTimeZone(facts.country, facts.city).suggested;
    if (facts.timeZone) values.timeZone = facts.timeZone;
  }

  for (const column of ["checkInTime", "checkoutTime"] as const) {
    const value = cell(column);
    if (!value) continue;
    const time = parseTimeOfDay(value);
    values[column] = time ?? value;
    if (time) facts[column] = time;
    else fail(column, "invalid_time");
  }

  const guests = cell("maxGuests");
  if (guests) {
    const count = /^\d{1,3}$/.test(guests) ? Number(guests) : NaN;
    values.maxGuests = guests;
    if (count >= 1 && count <= 50) facts.maxGuests = count;
    else fail("maxGuests", "invalid_guests");
  }

  const written = cell("guideLanguages");
  const languages = written ? parseGuideLanguages(written) : defaultGuideLanguages(language);
  if (languages) {
    facts.guideLanguages = languages;
    values.guideLanguages = languages.join(", ");
  } else {
    values.guideLanguages = written;
    fail("guideLanguages", "invalid_language");
  }

  const link = cell("calendarUrl");
  let calendarUrl: string | null = null;
  if (link) {
    if (isCalendarLinkFormat(link)) calendarUrl = link;
    else fail("calendarUrl", "invalid_calendar_link");
  }

  // Spec 026 (R13): the access method and the codes it uses; a missing code is a warning, and
  // the house is created without it.
  const methodCell = cell("accessMethod");
  const accessMethod = methodCell ? parseAccessMethod(methodCell) : null;
  if (methodCell) {
    values.accessMethod = accessMethod ?? methodCell.slice(0, 40);
    if (!accessMethod) fail("accessMethod", "invalid_access_method");
  }
  const needed = requiredCodes(accessMethod);
  const codes: Record<CardCode, string | null> = { gate: null, lockbox: null };
  for (const [code, column] of CODE_COLUMNS) {
    const value = cell(column);
    if (!value) {
      if (needed.includes(code)) warnings.push({ column, code: "code_missing" });
    } else if (!needed.includes(code)) {
      warnings.push({ column, code: "code_not_used" });
    } else if (value.length > CODE_MAX_LENGTH) {
      fail(column, "too_long");
    } else {
      codes[code] = value;
    }
  }

  // Spec 032b (R10): the Wi-Fi and the rules; each one failing leaves the house without it.
  const network = cell("wifiNetwork");
  if (network) {
    values.wifiNetwork = network;
    if (network.length > MAX_LENGTHS.wifiNetwork!) fail("wifiNetwork", "too_long");
  }
  const password = cell("wifiPassword");
  let wifiPassword: string | null = null;
  if (password) {
    if (password.length > CODE_MAX_LENGTH) fail("wifiPassword", "too_long");
    else wifiPassword = password;
  }
  const rules = cell("houseRules");
  if (rules) {
    // Codes belong in protected fields, never in listing content (spec 025 FR-013). Flagged text
    // is not kept, so it reaches neither the row's stored values nor the error file.
    if (containsRestrictedValue(rules)) fail("houseRules", "rules_have_code");
    else {
      values.houseRules = rules.slice(0, MAX_LENGTHS.houseRules!);
      if (rules.length > MAX_LENGTHS.houseRules!) fail("houseRules", "too_long");
    }
  }

  const mapLink = cell("mapLink");
  let pin: CsvRow["house"]["pin"] = null;
  if (mapLink) {
    const read = mapLink.length <= MAP_LINK_MAX_LENGTH ? readMapLink(mapLink) : null;
    if (read) {
      values.mapLink = mapLink;
      pin = { latitude: read.latitude, longitude: read.longitude };
    } else {
      fail("mapLink", "link_not_understood");
    }
  } else {
    fail("mapLink", "pin_required");
  }

  for (const fact of REQUIRED_FACTS) {
    if (fact === "name" || failed.has(fact)) continue;
    const value = facts[fact];
    if (value === null || value === undefined) warnings.push({ column: fact, code: "missing" });
  }

  return {
    rowNumber,
    values,
    calendarUrl,
    codes,
    wifiPassword,
    house: { accessMethod, districtCode, pin },
    facts,
    errors,
    warnings,
    creatable: errors.every((error) => NON_BLOCKING.has(error.column)),
  };
}

/**
 * The review's «Código» column (spec 026, R13): `ready` when the method's codes came in the
 * file, `created_without_code` when one is missing or unusable, `not_needed` otherwise. Read
 * from the stored values and issues, since the API never reads the encrypted codes.
 */
export type CsvCodeStatus = "ready" | "created_without_code" | "not_needed";

export function csvCodeStatus(item: {
  values: Partial<Record<string, string>> | null;
  errors: readonly CsvIssue[];
  warnings: readonly CsvIssue[];
}): CsvCodeStatus {
  const method = parseAccessMethod(item.values?.accessMethod ?? "");
  if (requiredCodes(method).length === 0) return "not_needed";
  const missing = [...item.errors, ...item.warnings].some(
    (issue) =>
      (issue.column === "gateCode" || issue.column === "lockboxCode") &&
      (issue.code === "code_missing" ||
        issue.code === "too_long" ||
        issue.code === "code_not_saved"),
  );
  return missing ? "created_without_code" : "ready";
}

/**
 * One row of the file review (spec 032b US6): Wi-Fi (the network, or null for «Falta»), the
 * times and the «Código» column, from the stored values and issues.
 */
export interface CsvRowSummary {
  wifiNetwork: string | null;
  checkInTime: string | null;
  checkoutTime: string | null;
  code: CsvCodeStatus;
}

export function csvRowSummary(item: {
  values: Partial<Record<string, string>> | null;
  errors: readonly CsvIssue[];
  warnings: readonly CsvIssue[];
}): CsvRowSummary {
  const failed = (column: CsvColumn) => item.errors.some((issue) => issue.column === column);
  const kept = (column: "wifiNetwork" | "checkInTime" | "checkoutTime") =>
    failed(column) ? null : (item.values?.[column] ?? null);
  return {
    wifiNetwork: kept("wifiNetwork"),
    checkInTime: kept("checkInTime"),
    checkoutTime: kept("checkoutTime"),
    code: csvCodeStatus(item),
  };
}

/** What makes two rows the same property: the address when known, else the name. */
function sameness(facts: CoreFacts): { column: CsvColumn; key: string } | null {
  const address = normalizeAddressKey(facts);
  if (address) return { column: "addressLine1", key: `address:${address}` };
  const name = fold(facts.name ?? "");
  return name ? { column: "name", key: `name:${name}` } : null;
}

/**
 * Flags rows that repeat an earlier row of the file, and rows matching a property the workspace
 * already has by address or by name (FR-040). Warnings never block a row.
 */
export function flagCsvDuplicates<Row extends Pick<CsvRow, "rowNumber" | "facts" | "warnings">>(
  rows: readonly Row[],
  existing: readonly { name: string; addressKey: string | null }[],
): Row[] {
  const existingAddresses = new Set(existing.map((item) => item.addressKey).filter(Boolean));
  const existingNames = new Set(existing.map((item) => fold(item.name)));
  const firstRow = new Map<string, number>();
  return rows.map((row) => {
    const warnings = [...row.warnings];
    const address = normalizeAddressKey(row.facts);
    const name = fold(row.facts.name ?? "");
    if (address && existingAddresses.has(address)) {
      warnings.push({ column: "addressLine1", code: "existing_property" });
    } else if (name && existingNames.has(name)) {
      warnings.push({ column: "name", code: "existing_property" });
    }
    const same = sameness(row.facts);
    if (same) {
      const first = firstRow.get(same.key);
      if (first === undefined) firstRow.set(same.key, row.rowNumber);
      else warnings.push({ column: same.column, code: "duplicate_row", row: first });
    }
    return { ...row, warnings };
  });
}

// --- downloads ---

/**
 * Prefixes a cell that a spreadsheet would read as a formula with `'` (FR-041, AC-SEC-006):
 * cells starting with `=`, `+`, `-`, `@`, tab, or carriage return.
 */
export function neutralizeCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** Semicolons for Spanish, which spreadsheets in Spanish expect; commas for English. */
export function csvDelimiter(language: CsvLanguage): ";" | "," {
  return language === "es" ? ";" : ",";
}

const TEMPLATE_INSTRUCTIONS: Record<CsvLanguage, readonly string[]> = {
  es: [
    "# Guidesk: plantilla para crear propiedades. Usa una fila por casa.",
    "# Las filas que empiezan con # se ignoran, como esta y el ejemplo de abajo.",
    "# Obligatorios: el nombre y la ubicación (enlace del mapa o coordenadas). Si falta otro dato, la propiedad queda con datos pendientes y lo completas después.",
    "# Dirección: provincia, cantón y distrito como en la lista oficial; el código postal sale del distrito si lo dejas vacío.",
    "# Método de acceso: caja de llaves, portón, portón y caja, en persona o recepción. Los códigos se guardan cifrados y solo se ven en la casa, tras confirmar que eres tú. En Excel, formatea las columnas de códigos como texto para no perder un cero inicial (0458).",
    "# Wi-Fi: el nombre de la red y su contraseña. La contraseña se guarda cifrada, como los códigos. Normas de la casa: el texto que verán los huéspedes, sin códigos.",
    "# Enlace del mapa: el enlace completo de Google Maps o Waze, o las coordenadas (9.87, -85.55).",
    "# País: código de 2 letras (CR) o nombre. Horas: 15:00. Idiomas: es, en o ambos. Zona horaria: por ejemplo America/Costa_Rica; si la dejas vacía, la sugerimos.",
    "# Enlace del calendario (opcional): el enlace https para exportar el calendario (iCal) de tu canal.",
    "# Hasta 500 filas y 2 MB. Guarda el archivo como CSV UTF-8.",
  ],
  en: [
    "# Guidesk: template for creating properties. Use one row per house.",
    "# Rows that start with # are ignored, like this one and the example below.",
    "# Required: the name and the location (map link or coordinates). If anything else is missing, the property is created needing details, which you fill in later.",
    "# Costa Rica address: province, canton and district as in the official list; a blank postal code comes from the district.",
    "# Access method: keybox, gate, gate and keybox, in person, or reception. Codes are stored encrypted and shown only on the house, after you confirm it's you. In Excel, format the code columns as text so a leading zero (0458) isn't lost.",
    "# Wi-Fi: the network's name and its password. The password is stored encrypted, like the codes. House rules: the text guests will read, without codes.",
    "# Map link: the full Google Maps or Waze link, or the coordinates (9.87, -85.55).",
    "# Country: 2-letter code (US) or name. Times: 15:00. Languages: en, es, or both. Time zone: for example America/New_York; leave it blank and we suggest one.",
    "# Calendar link (optional): your channel's https calendar export (iCal) link.",
    "# Up to 500 rows and 2 MB. Save the file as CSV UTF-8.",
  ],
};

const TEMPLATE_EXAMPLES: Record<CsvLanguage, Record<CsvColumn, string>> = {
  es: {
    name: "# Casa Colibrí (ejemplo)",
    region: "Guanacaste",
    city: "Nicoya",
    district: "Sámara",
    addressLine1: "200 m al norte de la plaza, casa azul",
    addressUnit: "",
    postalCode: "",
    country: "CR",
    timeZone: "America/Costa_Rica",
    checkInTime: "15:00",
    checkoutTime: "11:00",
    maxGuests: "4",
    guideLanguages: "es, en",
    accessMethod: "caja de llaves",
    gateCode: "",
    lockboxCode: "",
    wifiNetwork: "CasaColibri",
    wifiPassword: "",
    houseRules: "No se permiten fiestas. Silencio después de las 10 p. m.",
    mapLink: "9.8800, -85.5300",
    calendarUrl: "",
  },
  en: {
    name: "# Hummingbird House (example)",
    region: "Guanacaste",
    city: "Nicoya",
    district: "Sámara",
    addressLine1: "200 m north of the square, blue house",
    addressUnit: "",
    postalCode: "",
    country: "CR",
    timeZone: "America/Costa_Rica",
    checkInTime: "15:00",
    checkoutTime: "11:00",
    maxGuests: "4",
    guideLanguages: "en, es",
    accessMethod: "keybox",
    gateCode: "",
    lockboxCode: "",
    wifiNetwork: "Hummingbird",
    wifiPassword: "",
    houseRules: "No parties. Quiet hours after 10 p.m.",
    mapLink: "9.8800, -85.5300",
    calendarUrl: "",
  },
};

/**
 * The template's rows (FR-037, research R10): instructions as `#` rows, the header, and one
 * example row that also starts with `#`, so a template uploaded unchanged creates nothing.
 */
export function csvTemplateRows(language: CsvLanguage): string[][] {
  return [
    ...TEMPLATE_INSTRUCTIONS[language].map((line) => [line]),
    CSV_COLUMNS.map((column) => CSV_HEADERS[language][column]),
    CSV_COLUMNS.map((column) => TEMPLATE_EXAMPLES[language][column]),
  ];
}

const REASONS: Record<CsvLanguage, Record<string, string>> = {
  es: {
    required: "falta este dato",
    too_long: "es demasiado largo",
    invalid_country: "país no reconocido",
    invalid_time_zone: "zona horaria no reconocida",
    invalid_time: "usa una hora como 15:00",
    invalid_guests: "usa un número entero del 1 al 50",
    invalid_language: "usa es, en o ambos",
    invalid_calendar_link: "el enlace debe empezar con https://",
    calendar_rejected: "no pudimos leer este calendario, agrégalo desde la propiedad",
    missing: "falta, la propiedad quedará con datos pendientes",
    duplicate_row: "repite la fila {row}",
    existing_property: "ya tienes una propiedad igual",
    time_zone_mismatch: "la zona horaria no es de ese país",
    invalid_access_method: "usa caja de llaves, portón, portón y caja, en persona o recepción",
    code_missing: "falta el código, la casa se crea sin él",
    code_not_saved: "no pudimos guardar el código, la casa se crea sin él",
    code_not_used: "el método de acceso no usa este código, no se guarda",
    unknown_district: "no está en la lista oficial, la dirección se guarda sin distrito",
    district_not_used: "el distrito solo se usa en Costa Rica, no se guarda",
    link_not_understood: "pega el enlace completo de Google Maps o Waze, o las coordenadas",
    pin_required: "falta la ubicación: pega el enlace del mapa o las coordenadas de la casa",
    rules_have_code:
      "parece tener un código: guárdalo en los datos protegidos. Las normas no se guardan",
    other: "revisa este dato",
  },
  en: {
    required: "this is required",
    too_long: "too long",
    invalid_country: "country not recognized",
    invalid_time_zone: "time zone not recognized",
    invalid_time: "use a time like 15:00",
    invalid_guests: "use a whole number from 1 to 50",
    invalid_language: "use en, es, or both",
    invalid_calendar_link: "the link must start with https://",
    calendar_rejected: "we couldn't read this calendar. Add it from the property",
    missing: "missing, so the property will need details",
    duplicate_row: "repeats row {row}",
    existing_property: "you already have a property like this",
    time_zone_mismatch: "the time zone isn't in that country",
    invalid_access_method: "use keybox, gate, gate and keybox, in person, or reception",
    code_missing: "the code is missing, so the house is created without it",
    code_not_saved: "we couldn't save the code, so the house is created without it",
    code_not_used: "the access method doesn't use this code, so it isn't saved",
    unknown_district: "not in the official list, so the address is saved without a district",
    district_not_used: "a district is only used in Costa Rica, so it isn't saved",
    link_not_understood: "paste the full Google Maps or Waze link, or the coordinates",
    pin_required: "the location is missing: paste the house's map link or coordinates",
    rules_have_code:
      "it seems to hold a code: keep it in the protected data. The rules aren't saved",
    other: "check this value",
  },
};

/** "Column: reason" in the host's language, for the error file. */
export function csvIssueText(issue: CsvIssue, language: CsvLanguage): string {
  const reason = (REASONS[language][issue.code] ?? REASONS[language].other!).replace(
    "{row}",
    String(issue.row ?? ""),
  );
  return issue.column ? `${CSV_HEADERS[language][issue.column]}: ${reason}` : reason;
}

const RESTRICTED_COLUMNS = new Set<CsvColumn>([
  "calendarUrl",
  "gateCode",
  "lockboxCode",
  "wifiPassword",
]);

const ERROR_FILE_TEXT: Record<CsvLanguage, { row: string; errors: string; notes: string[] }> = {
  es: {
    row: "Fila",
    errors: "Errores",
    notes: [
      "# Guidesk: filas con errores. Corrígelas aquí y sube este archivo de nuevo; las columnas Fila y Errores se ignoran.",
      "# Por seguridad, los enlaces del calendario, los códigos y las contraseñas de Wi-Fi no se incluyen: vuelve a escribirlos.",
    ],
  },
  en: {
    row: "Row",
    errors: "Errors",
    notes: [
      "# Guidesk: rows with errors. Fix them here and upload this file again; the Row and Errors columns are ignored.",
      "# For your security, calendar links, codes and Wi-Fi passwords are not included: type them again.",
    ],
  },
};

/**
 * The error file's rows (FR-039, FR-041, FR-042): every row with an error, its row number, its
 * reasons in the host's language, and its values with the calendar link and the codes left empty
 * (spec 026, R13). Every cell is neutralized.
 */
export function csvErrorFileRows(
  items: readonly {
    rowNumber: number;
    values: Partial<Record<CsvColumn, string>> | null;
    errors: readonly CsvIssue[];
  }[],
  language: CsvLanguage,
): string[][] {
  const text = ERROR_FILE_TEXT[language];
  const rows: string[][] = [
    ...text.notes.map((line) => [line]),
    [text.row, text.errors, ...CSV_COLUMNS.map((column) => CSV_HEADERS[language][column])],
  ];
  const withErrors = [...items]
    .filter((item) => item.errors.length > 0)
    .sort((a, b) => a.rowNumber - b.rowNumber);
  for (const item of withErrors) {
    rows.push([
      String(item.rowNumber),
      item.errors.map((issue) => csvIssueText(issue, language)).join("; "),
      ...CSV_COLUMNS.map((column) =>
        RESTRICTED_COLUMNS.has(column) ? "" : (item.values?.[column] ?? ""),
      ),
    ]);
  }
  return rows.map((row) => row.map(neutralizeCell));
}
