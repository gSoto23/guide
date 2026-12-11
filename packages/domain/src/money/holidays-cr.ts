/**
 * Costa Rica's holidays per year (spec 031 FR-021, research D6): every day of article 148 of the
 * Código de Trabajo, mandatory and non-mandatory pay alike, so a host's share is never payable
 * early. Since 2025 none moves to a Monday (Ley 9875 covered 2020–2024).
 *
 * Sources: the MTSS calendar for 2027
 * (https://www.mtss.go.cr/temas-laborales/feriados/feriados_calendario_2027.pdf) and press lists for
 * 2026 and 2027. Every October, check the MTSS's list for the next year and add it here; the
 * collections tick alerts operations from 1 October while it is missing.
 */
export const HOLIDAYS_CR: Readonly<Record<number, readonly string[]>> = {
  2026: [
    "2026-01-01",
    "2026-04-02",
    "2026-04-03",
    "2026-04-11",
    "2026-05-01",
    "2026-07-25",
    "2026-08-02",
    "2026-08-15",
    "2026-08-31",
    "2026-09-15",
    "2026-12-01",
    "2026-12-25",
  ],
  2027: [
    "2027-01-01",
    "2027-03-25",
    "2027-03-26",
    "2027-04-11",
    "2027-05-01",
    "2027-07-25",
    "2027-08-02",
    "2027-08-15",
    "2027-08-31",
    "2027-09-15",
    "2027-12-01",
    "2027-12-25",
  ],
};
