/** Money screens' dates (spec 031): Costa Rica's calendar decides months and payment days. */

/** Today in Costa Rica, `YYYY-MM-DD`. */
export function costaRicaToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(now);
}

/** The month picker: the last `count` closed months, newest first, from Costa Rica's today. */
export function closedMonths(today: string, count = 12): string[] {
  let [year, month] = today.split("-").map(Number) as [number, number];
  const months: string[] = [];
  for (let index = 0; index < count; index += 1) {
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
    months.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return months;
}
