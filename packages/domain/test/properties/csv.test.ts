import { describe, expect, it } from "vitest";
import { findCrDistrict, matchCrDistrict } from "../../src/properties/cr-divisions.js";
import {
  CSV_COLUMNS,
  CSV_HEADERS,
  csvCodeStatus,
  csvErrorFileRows,
  csvIssueText,
  csvRowSummary,
  csvTemplateRows,
  flagCsvDuplicates,
  isBlankCsvRow,
  neutralizeCell,
  parseTimeOfDay,
  readCsvHeader,
  validateCsvRow,
  type CsvCells,
  type CsvDistrictMatcher,
} from "../../src/properties/csv.js";

/** A complete, valid row in canonical columns. All data is fictional. */
const complete: CsvCells = {
  name: "Casa Colibrí",
  addressLine1: "Calle Ficticia 123",
  city: "Sámara",
  region: "Guanacaste",
  postalCode: "50205",
  country: "CR",
  timeZone: "America/Costa_Rica",
  checkInTime: "15:00",
  checkoutTime: "11:00",
  maxGuests: "4",
  guideLanguages: "es, en",
  /** Spec 028 FR-008a: every row needs the house's location. */
  mapLink: "9.8800, -85.5300",
};

/** The columns of a file written before spec 026, in its order. */
const OLD_COLUMNS = [
  "name",
  "addressLine1",
  "addressUnit",
  "city",
  "region",
  "postalCode",
  "country",
  "timeZone",
  "checkInTime",
  "checkoutTime",
  "maxGuests",
  "guideLanguages",
  "calendarUrl",
];

const codes = (issues: readonly { column?: string; code: string }[]) =>
  issues.map((issue) => `${issue.column ?? "-"}:${issue.code}`);

describe("header aliases (FR-037)", () => {
  it("maps Spanish headers without case or accents, and detects Spanish", () => {
    const result = readCsvHeader([
      "NOMBRE",
      "Calle y numero",
      "unidad",
      "Ciudad",
      "Provincia",
      "Código Postal",
      "pais",
      "Zona Horaria",
      "Hora de Entrada",
      "Hora de salida",
      "Maximo de huespedes",
      "Idiomas de la guía",
      "Enlace del calendario (iCal)",
    ]);
    expect(result).toEqual({ ok: true, language: "es", columns: OLD_COLUMNS });
  });

  it("maps English headers, and detects English", () => {
    const result = readCsvHeader([
      "Name",
      "Street and number",
      "Unit",
      "City",
      "State or region",
      "Postal code",
      "Country",
      "Time zone",
      "Check-in time",
      "Check-out time",
      "Max guests",
      "Guide languages",
      "Calendar link",
    ]);
    expect(result).toEqual({ ok: true, language: "en", columns: OLD_COLUMNS });
  });

  it("ignores unknown columns, such as the error file's row and reason columns", () => {
    const result = readCsvHeader(["Fila", "Errores", "Nombre", "Notas"]);
    expect(result).toEqual({ ok: true, language: "es", columns: [null, null, "name", null] });
  });

  it("needs a name column", () => {
    expect(readCsvHeader(["Ciudad", "País"])).toEqual({ ok: false, error: "missing_name_column" });
  });

  it("refuses a column given twice", () => {
    expect(readCsvHeader(["Nombre", "Name"])).toEqual({ ok: false, error: "duplicate_column" });
  });

  it("reads both templates back", () => {
    for (const language of ["es", "en"] as const) {
      const rows = csvTemplateRows(language);
      const header = rows.find((row) => !row[0]!.startsWith("#"))!;
      expect(header).toEqual(CSV_COLUMNS.map((column) => CSV_HEADERS[language][column]));
      expect(readCsvHeader(header)).toEqual({ ok: true, language, columns: [...CSV_COLUMNS] });
    }
  });
});

describe("the template (FR-037)", () => {
  it("has instructions and one example row, all ignored when read back", () => {
    const rows = csvTemplateRows("es");
    const comments = rows.filter((row) => row[0]!.startsWith("#"));
    // Instructions, then the example row, which starts with "#" so it is never created.
    expect(comments.length).toBeGreaterThanOrEqual(3);
    const example = rows.at(-1)!;
    expect(example[0]).toMatch(/^# /);
    expect(example).toHaveLength(CSV_COLUMNS.length);
    expect(rows.flat().join(" ")).toMatch(/Los códigos se guardan cifrados/);
    expect(csvTemplateRows("en").flat().join(" ")).toMatch(/Codes are stored encrypted/);
  });
});

describe("row validation (FR-039)", () => {
  it("accepts a complete row and normalizes it", () => {
    const row = validateCsvRow(2, complete, "es");
    expect(row.errors).toEqual([]);
    expect(row.warnings).toEqual([]);
    expect(row.creatable).toBe(true);
    expect(row.facts).toEqual({
      name: "Casa Colibrí",
      addressLine1: "Calle Ficticia 123",
      addressUnit: null,
      city: "Sámara",
      region: "Guanacaste",
      postalCode: "50205",
      country: "CR",
      timeZone: "America/Costa_Rica",
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 4,
      guideLanguages: ["es", "en"],
    });
  });

  it("collects every error of a row, by column and code", () => {
    const row = validateCsvRow(
      7,
      {
        ...complete,
        country: "Narnia",
        checkInTime: "tarde",
        maxGuests: "cuatro",
        guideLanguages: "fr",
      },
      "es",
    );
    expect(codes(row.errors)).toEqual([
      "country:invalid_country",
      "checkInTime:invalid_time",
      "maxGuests:invalid_guests",
      "guideLanguages:invalid_language",
    ]);
    expect(row.creatable).toBe(false);
    // The values typed are kept for the error file.
    expect(row.values).toMatchObject({ country: "Narnia", checkInTime: "tarde" });
  });

  it("requires the name, and checks lengths", () => {
    const row = validateCsvRow(3, { ...complete, name: "", city: "x".repeat(121) }, "es");
    expect(codes(row.errors)).toEqual(["name:required", "city:too_long"]);
  });

  it("creates a row with missing facts, which will need details, and says so", () => {
    const row = validateCsvRow(
      4,
      { name: "Cabina Norte", country: "CR", mapLink: "9.88,-85.53" },
      "es",
    );
    expect(row.errors).toEqual([]);
    expect(row.creatable).toBe(true);
    expect(codes(row.warnings)).toEqual([
      "addressLine1:missing",
      "city:missing",
      "checkInTime:missing",
      "checkoutTime:missing",
      "maxGuests:missing",
    ]);
    // The time zone comes from the country, and the languages from the file's language.
    expect(row.facts.timeZone).toBe("America/Costa_Rica");
    expect(row.facts.guideLanguages).toEqual(["es", "en"]);
    expect(validateCsvRow(4, { name: "North Cabin" }, "en").facts.guideLanguages).toEqual([
      "en",
      "es",
    ]);
  });

  it("reads countries by code or by name in Spanish or English", () => {
    for (const [value, code] of [
      ["cr", "CR"],
      ["Costa Rica", "CR"],
      ["España", "ES"],
      ["mexico", "MX"],
      ["United States", "US"],
    ] as const) {
      expect(
        validateCsvRow(2, { ...complete, country: value, timeZone: "" }, "es").facts.country,
      ).toBe(code);
    }
  });

  it("reads times the way spreadsheets write them", () => {
    expect(parseTimeOfDay("15:00")).toBe("15:00");
    expect(parseTimeOfDay("9:30")).toBe("09:30");
    expect(parseTimeOfDay("11:00:00")).toBe("11:00");
    expect(parseTimeOfDay("3 pm")).toBe("15:00");
    expect(parseTimeOfDay("3:30 p.m.")).toBe("15:30");
    expect(parseTimeOfDay("12 am")).toBe("00:00");
    expect(parseTimeOfDay("15h")).toBe("15:00");
    expect(parseTimeOfDay("15.30")).toBe("15:30");
    expect(parseTimeOfDay("25:00")).toBeNull();
    expect(parseTimeOfDay("13 pm")).toBeNull();
    expect(parseTimeOfDay("mediodía")).toBeNull();
  });

  it("reads a cell full of spaces in linear time", () => {
    const started = performance.now();
    expect(parseTimeOfDay(`15:${" ".repeat(50_000)}x`)).toBeNull();
    // Spaces are dropped before matching, so this is still 3 pm.
    expect(parseTimeOfDay(`3${" \t".repeat(50_000)}pm`)).toBe("15:00");
    expect(performance.now() - started).toBeLessThan(200);
  });

  it("validates time zones (FR-002)", () => {
    expect(
      validateCsvRow(2, { ...complete, timeZone: "america/costa_rica" }, "es").facts.timeZone,
    ).toBe("America/Costa_Rica");
    const unknown = validateCsvRow(2, { ...complete, timeZone: "Mars/Olympus" }, "es");
    expect(codes(unknown.errors)).toEqual(["timeZone:invalid_time_zone"]);
    // A zone of another country is a warning, as in the form.
    const other = validateCsvRow(2, { ...complete, timeZone: "Europe/Madrid" }, "es");
    expect(other.errors).toEqual([]);
    expect(codes(other.warnings)).toEqual(["timeZone:time_zone_mismatch"]);
    // No zone and a country with several: the host chooses later.
    const several = validateCsvRow(
      2,
      { ...complete, country: "US", city: "Pueblo Ficticio", timeZone: "" },
      "en",
    );
    expect(several.facts.timeZone).toBeNull();
    expect(codes(several.warnings)).toEqual(["timeZone:missing"]);
  });

  it("validates maximum guests from 1 to 50", () => {
    for (const value of ["0", "51", "4.5", "-2"]) {
      expect(codes(validateCsvRow(2, { ...complete, maxGuests: value }, "es").errors)).toEqual([
        "maxGuests:invalid_guests",
      ]);
    }
    expect(validateCsvRow(2, { ...complete, maxGuests: "12" }, "es").facts.maxGuests).toBe(12);
  });

  it("reads guide languages by code or by name", () => {
    const read = (value: string) =>
      validateCsvRow(2, { ...complete, guideLanguages: value }, "es").facts.guideLanguages;
    expect(read("en")).toEqual(["en"]);
    expect(read("Español; Inglés")).toEqual(["es", "en"]);
    expect(read("english / spanish")).toEqual(["en", "es"]);
    expect(read("es, es")).toEqual(["es"]);
  });

  it("checks the calendar link's syntax only, and keeps it out of the values", () => {
    const link = "https://www.airbnb.com/calendar/ical/123.ics?s=fictional";
    const row = validateCsvRow(2, { ...complete, calendarUrl: link }, "es");
    expect(row.errors).toEqual([]);
    expect(row.calendarUrl).toBe(link);
    expect(Object.values(row.values)).not.toContain(link);

    for (const bad of ["http://example.com/cal.ics", "calendario de airbnb", "ftp://x.test/a"]) {
      const invalid = validateCsvRow(2, { ...complete, calendarUrl: bad }, "es");
      expect(codes(invalid.errors)).toEqual(["calendarUrl:invalid_calendar_link"]);
      // The row can still be created, without the link (FR-042).
      expect(invalid.creatable).toBe(true);
      expect(invalid.calendarUrl).toBeNull();
      expect(Object.values(invalid.values)).not.toContain(bad);
    }
  });

  it("treats a row of blank cells as blank", () => {
    expect(isBlankCsvRow({ name: " ", city: "" })).toBe(true);
    expect(isBlankCsvRow({ city: "Sámara" })).toBe(false);
  });
});

describe("duplicate warnings (FR-040)", () => {
  it("flags rows that repeat an earlier row, and rows matching an existing property", () => {
    const rows = [
      validateCsvRow(2, complete, "es"),
      validateCsvRow(3, { ...complete, name: "Casa Colibrí 2" }, "es"),
      validateCsvRow(
        4,
        { ...complete, name: "Torre Mar 4B", addressLine1: "Avenida Ficticia 9" },
        "es",
      ),
      validateCsvRow(5, { name: "Cabina sin dirección", mapLink: "9.88,-85.53" }, "es"),
      validateCsvRow(6, { name: "cabina SIN direccion", mapLink: "9.88,-85.53" }, "es"),
      validateCsvRow(
        7,
        { ...complete, name: "Villa Nueva", addressLine1: "Camino Ficticio 1" },
        "es",
      ),
    ];
    const flagged = flagCsvDuplicates(rows, [
      { name: "Torre Mar 4B", addressKey: null },
      { name: "Otra", addressKey: "camino ficticio 1||samara|cr" },
    ]);
    const warningsOf = (row: number) =>
      flagged.find((item) => item.rowNumber === row)!.warnings.filter((w) => w.code !== "missing");
    expect(warningsOf(2)).toEqual([]);
    expect(warningsOf(3)).toEqual([{ column: "addressLine1", code: "duplicate_row", row: 2 }]);
    expect(warningsOf(4)).toEqual([{ column: "name", code: "existing_property" }]);
    expect(warningsOf(5)).toEqual([]);
    expect(warningsOf(6)).toEqual([{ column: "name", code: "duplicate_row", row: 5 }]);
    expect(warningsOf(7)).toEqual([{ column: "addressLine1", code: "existing_property" }]);
    // Warnings never block a row.
    expect(flagged.every((row) => row.creatable)).toBe(true);
  });
});

describe("formula cells in downloads (FR-041, AC-SEC-006)", () => {
  it("prefixes cells that start with a formula character", () => {
    expect(neutralizeCell('=HYPERLINK("https://evil.example")')).toBe(
      `'=HYPERLINK("https://evil.example")`,
    );
    for (const lead of ["=", "+", "-", "@", "\t", "\r"]) {
      expect(neutralizeCell(`${lead}1`)).toBe(`'${lead}1`);
    }
    expect(neutralizeCell("Casa Colibrí")).toBe("Casa Colibrí");
    expect(neutralizeCell("")).toBe("");
  });

  it("writes an error file with localized reasons, neutralized cells, and no calendar links", () => {
    const formula = validateCsvRow(
      9,
      { ...complete, name: '=HYPERLINK("https://evil.example")', country: "Narnia" },
      "es",
    );
    const linkRejected = {
      rowNumber: 12,
      values: validateCsvRow(12, complete, "es").values,
      errors: [{ column: "calendarUrl" as const, code: "calendar_rejected" }],
    };
    const rows = csvErrorFileRows([formula, linkRejected], "es");
    const header = rows.find((row) => !row[0]!.startsWith("#"))!;
    expect(header.slice(0, 2)).toEqual(["Fila", "Errores"]);
    expect(header.slice(2)).toEqual(CSV_COLUMNS.map((column) => CSV_HEADERS.es[column]));
    const data = rows.slice(rows.indexOf(header) + 1);
    expect(data).toHaveLength(2);
    expect(data[0]![0]).toBe("9");
    expect(data[0]![1]).toBe("País: país no reconocido");
    expect(data[0]![2]).toBe(`'=HYPERLINK("https://evil.example")`);
    expect(data[1]![1]).toMatch(/^Enlace del calendario \(iCal\): /);
    const calendarIndex = header.indexOf(CSV_HEADERS.es.calendarUrl);
    expect(data.map((row) => row[calendarIndex])).toEqual(["", ""]);
    // Every cell is neutralized, the instructions included.
    for (const cell of rows.flat()) expect(cell).not.toMatch(/^[=+\-@\t\r]/);
    expect(rows.slice(0, rows.indexOf(header)).flat().join(" ")).toMatch(/calendario/i);
  });

  it("explains each reason in the host's language", () => {
    expect(csvIssueText({ column: "timeZone", code: "invalid_time_zone" }, "es")).toBe(
      "Zona horaria: zona horaria no reconocida",
    );
    expect(csvIssueText({ column: "timeZone", code: "invalid_time_zone" }, "en")).toBe(
      "Time zone: time zone not recognized",
    );
  });
});

describe("access, address and map columns (spec 026 T082, research R13)", () => {
  const matchDistrict: CsvDistrictMatcher = (province, canton, district) => {
    const code = matchCrDistrict(province, canton, district);
    return code ? findCrDistrict(code) : undefined;
  };
  const house: CsvCells = { name: "Casa Colibrí", country: "CR", mapLink: "9.88,-85.53" };

  it("reads the new headers in Spanish and English", () => {
    for (const language of ["es", "en"] as const) {
      const header = (
        ["district", "accessMethod", "gateCode", "lockboxCode", "mapLink"] as const
      ).map((column) => CSV_HEADERS[language][column]);
      expect(readCsvHeader(["Nombre", ...header])).toMatchObject({
        ok: true,
        columns: ["name", "district", "accessMethod", "gateCode", "lockboxCode", "mapLink"],
      });
    }
    expect(readCsvHeader(["Nombre", "Provincia", "Cantón", "Otras señas"])).toMatchObject({
      columns: ["name", "region", "city", "addressLine1"],
    });
  });

  it("reads the method in Spanish or English and keeps only the codes it uses, never in values", () => {
    const both = validateCsvRow(
      2,
      { ...house, accessMethod: "Portón y caja", gateCode: "4417", lockboxCode: " 2580 " },
      "es",
    );
    expect(both.house.accessMethod).toBe("gate_keybox");
    expect(both.codes).toEqual({ gate: "4417", lockbox: "2580" });
    expect(both.values.accessMethod).toBe("gate_keybox");
    expect(JSON.stringify(both.values)).not.toMatch(/4417|2580/);
    expect(csvCodeStatus(both)).toBe("ready");
    for (const [written, method] of [
      ["caja de llaves", "keybox"],
      ["KEYBOX", "keybox"],
      ["Recepción", "reception"],
      ["in person", "in_person"],
      ["gate", "gate"],
    ] as const) {
      expect(validateCsvRow(2, { ...house, accessMethod: written }, "en").house.accessMethod).toBe(
        method,
      );
    }
  });

  it("creates the house without a missing code, and says so", () => {
    const row = validateCsvRow(3, { ...house, accessMethod: "portón", lockboxCode: "2580" }, "es");
    expect(row.creatable).toBe(true);
    expect(row.codes).toEqual({ gate: null, lockbox: null });
    expect(codes(row.warnings).filter((issue) => issue.includes("code"))).toEqual([
      "gateCode:code_missing",
      "lockboxCode:code_not_used",
    ]);
    expect(csvCodeStatus(row)).toBe("created_without_code");
    const reception = validateCsvRow(4, { ...house, accessMethod: "recepción" }, "es");
    expect(csvCodeStatus(reception)).toBe("not_needed");
    const bad = validateCsvRow(5, { ...house, accessMethod: "ventana" }, "es");
    expect(codes(bad.errors)).toEqual(["accessMethod:invalid_access_method"]);
    expect(bad.creatable).toBe(true);
    const long = validateCsvRow(
      6,
      { ...house, accessMethod: "caja", lockboxCode: "9".repeat(201) },
      "es",
    );
    expect(codes(long.errors)).toEqual(["lockboxCode:too_long"]);
    expect(long.codes.lockbox).toBeNull();
    expect(csvCodeStatus(long)).toBe("created_without_code");
  });

  it("matches the distrito without accents or case, with the official names and postal code", () => {
    const row = validateCsvRow(
      2,
      { name: "Casa Colibrí", region: "san jose", city: "SAN JOSE", district: "zapote" },
      "es",
      matchDistrict,
    );
    expect(row.house.districtCode).toBe("10105");
    expect(row.facts).toMatchObject({
      region: "San José",
      city: "San José",
      postalCode: "10105",
      country: "CR",
    });
    expect(row.values).toMatchObject({ district: "Zapote", postalCode: "10105" });
    expect(row.warnings.map((issue) => issue.code)).not.toContain("unknown_district");
    const typed = validateCsvRow(
      2,
      { ...house, region: "San José", city: "San José", district: "Zapote", postalCode: "10101" },
      "es",
      matchDistrict,
    );
    expect(typed.facts.postalCode).toBe("10101");
  });

  it("says a distrito is only for Costa Rica on a row from another country", () => {
    const row = validateCsvRow(
      2,
      { ...house, country: "PA", city: "Bocas del Toro", region: "", district: "Zapote" },
      "es",
      matchDistrict,
    );
    expect(row.house.districtCode).toBeNull();
    expect(codes(row.warnings)).toContain("district:district_not_used");
    expect(codes(row.warnings)).not.toContain("district:unknown_district");
  });

  it("keeps an unknown distrito as a warning; a missing or unreadable map link blocks the row", () => {
    const row = validateCsvRow(
      2,
      {
        ...house,
        region: "Cartago",
        city: "Paraíso",
        district: "Zapote",
        mapLink: "https://maps.app.goo.gl/abc123",
      },
      "es",
      matchDistrict,
    );
    // Spec 028 FR-008a: the location is required, so an unreadable link is an error on the row.
    expect(row.creatable).toBe(false);
    expect(row.house).toEqual({ accessMethod: null, districtCode: null, pin: null });
    expect(codes(row.warnings)).toContain("district:unknown_district");
    expect(codes(row.errors)).toEqual(["mapLink:link_not_understood"]);
    expect(row.values.mapLink).toBeUndefined();
    const { mapLink: _unused, ...withoutLink } = house;
    const missing = validateCsvRow(2, withoutLink, "es");
    expect(missing.creatable).toBe(false);
    expect(codes(missing.errors)).toEqual(["mapLink:pin_required"]);
    expect(csvIssueText(missing.errors[0]!, "es")).toContain("falta la ubicación");
    // Audit S1: a malformed escape in one cell is an issue on that row, not a thrown error.
    const broken = validateCsvRow(
      2,
      { ...house, mapLink: "https://www.google.com/maps/place/%E0%A4%A/@9.9,-84.1,14z" },
      "es",
    );
    expect(broken.creatable).toBe(false);
    expect(codes(broken.errors)).toContain("mapLink:link_not_understood");
    const pinned = validateCsvRow(2, { ...house, mapLink: "9.8800, -85.5300" }, "es");
    expect(pinned.house.pin).toEqual({ latitude: 9.88, longitude: -85.53 });
    expect(pinned.values.mapLink).toBe("9.8800, -85.5300");
  });

  it("validates the stored values again to the same house (the import step)", () => {
    const first = validateCsvRow(
      2,
      {
        ...house,
        region: "Guanacaste",
        city: "Nicoya",
        district: "samara",
        accessMethod: "caja",
        mapLink: "9.88,-85.53",
      },
      "es",
      matchDistrict,
    );
    const again = validateCsvRow(2, first.values, "es", matchDistrict);
    expect(again.house).toEqual(first.house);
    expect(again.facts).toEqual(first.facts);
  });

  it("never writes a code in the error file", () => {
    const row = validateCsvRow(
      7,
      { accessMethod: "caja", lockboxCode: "2580", gateCode: "4417" },
      "es",
    );
    expect(row.creatable).toBe(false);
    const file = csvErrorFileRows(
      [
        {
          rowNumber: 7,
          values: { ...row.values, gateCode: "4417", lockboxCode: "2580" } as never,
          errors: row.errors,
        },
      ],
      "es",
    );
    const header = file.find((line) => line[0] === "Fila")!;
    const data = file.at(-1)!;
    expect(data[header.indexOf("Código de portón")]).toBe("");
    expect(data[header.indexOf("Código de caja")]).toBe("");
    expect(file.flat().join(" ")).not.toMatch(/4417|2580/);
  });
});

/** Spec 032b US6 (T026): Wi-Fi and house rules in the template, the review and the error file. */
describe("Wi-Fi and house rules (spec 032b)", () => {
  it("reads the new headers in Spanish and English, with their aliases", () => {
    for (const language of ["es", "en"] as const) {
      const result = readCsvHeader([
        CSV_HEADERS[language].name,
        CSV_HEADERS[language].wifiNetwork,
        CSV_HEADERS[language].wifiPassword,
        CSV_HEADERS[language].houseRules,
      ]);
      expect(result).toMatchObject({
        ok: true,
        columns: ["name", "wifiNetwork", "wifiPassword", "houseRules"],
      });
    }
    expect(readCsvHeader(["Nombre", "WiFi", "Clave WiFi", "Reglas"])).toMatchObject({
      columns: ["name", "wifiNetwork", "wifiPassword", "houseRules"],
    });
  });

  it("keeps the network and the rules, and the password apart from the values", () => {
    const row = validateCsvRow(
      2,
      {
        ...complete,
        wifiNetwork: "CasaColibri",
        wifiPassword: "playa-azul-77",
        houseRules: "No se permiten fiestas.",
      },
      "es",
    );
    expect(row.errors).toEqual([]);
    expect(row.creatable).toBe(true);
    expect(row.values.wifiNetwork).toBe("CasaColibri");
    expect(row.values.houseRules).toBe("No se permiten fiestas.");
    expect(row.wifiPassword).toBe("playa-azul-77");
    expect(JSON.stringify(row.values)).not.toContain("playa-azul-77");
  });

  it("creates the house without a value that fails, and says why", () => {
    const row = validateCsvRow(
      3,
      {
        ...complete,
        wifiNetwork: "x".repeat(65),
        wifiPassword: "y".repeat(201),
        houseRules: "El código de la caja es 4417.",
      },
      "es",
    );
    expect(row.creatable).toBe(true);
    expect(row.wifiPassword).toBeNull();
    expect(row.values.houseRules).toBeUndefined();
    expect(codes(row.errors)).toEqual([
      "wifiNetwork:too_long",
      "wifiPassword:too_long",
      "houseRules:rules_have_code",
    ]);
    expect(csvIssueText(row.errors[2]!, "es")).toMatch(
      /^Normas de la casa: parece tener un código/,
    );
  });

  it("sums up a row for the review: Wi-Fi, times and the code", () => {
    const ready = validateCsvRow(
      2,
      { ...complete, wifiNetwork: "CasaColibri", accessMethod: "caja", lockboxCode: "2580" },
      "es",
    );
    expect(csvRowSummary(ready)).toEqual({
      wifiNetwork: "CasaColibri",
      checkInTime: "15:00",
      checkoutTime: "11:00",
      code: "ready",
    });
    const missing = validateCsvRow(3, { ...complete, accessMethod: "caja" }, "es");
    expect(csvRowSummary(missing)).toEqual({
      wifiNetwork: null,
      checkInTime: "15:00",
      checkoutTime: "11:00",
      code: "created_without_code",
    });
    const wrong = validateCsvRow(4, { ...complete, checkInTime: "tarde" }, "es");
    expect(csvRowSummary(wrong).checkInTime).toBeNull();
  });

  it("never writes a Wi-Fi password in the error file", () => {
    const row = validateCsvRow(
      7,
      { wifiNetwork: "CasaColibri", wifiPassword: "playa-azul-77" },
      "es",
    );
    expect(row.creatable).toBe(false);
    const file = csvErrorFileRows(
      [
        {
          rowNumber: 7,
          values: { ...row.values, wifiPassword: "playa-azul-77" } as never,
          errors: row.errors,
        },
      ],
      "es",
    );
    const header = file.find((line) => line[0] === "Fila")!;
    const data = file.at(-1)!;
    expect(data[header.indexOf("Red Wi-Fi")]).toBe("CasaColibri");
    expect(data[header.indexOf("Contraseña de Wi-Fi")]).toBe("");
    expect(file.flat().join(" ")).not.toContain("playa-azul-77");
  });

  it("explains the new columns in the template", () => {
    expect(csvTemplateRows("es").flat().join(" ")).toMatch(/La contraseña se guarda cifrada/);
    expect(csvTemplateRows("en").flat().join(" ")).toMatch(/The password is stored encrypted/);
  });
});
