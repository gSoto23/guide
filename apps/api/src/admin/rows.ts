/**
 * The one row an `INSERT … RETURNING`, an update by primary key or the settings row gives back.
 * Its absence is a bug, not a request error, so it throws a plain error (a 500).
 */
export function onlyRow<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new Error("expected one row");
  return row;
}
