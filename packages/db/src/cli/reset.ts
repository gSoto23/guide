import { createDb, databaseUrlFromParts } from "../client.js";
import { resetStage, StageResetError, stageToReset } from "../stage-reset.js";

/**
 * Empties a test stage (spec 039 US3, research R7), so the seed can fill it:
 * `pnpm --filter @guidesk/db reset -- --stage <name> --keep <email> [--dry-run]`
 * The stage typed must be the one it runs on (`local` on a laptop); production is refused. One
 * account stays, the verified staff account given by `--keep`. On AWS:
 * `scripts/aws-task.sh <stage> reset --stage <stage> --keep <email> [--dry-run]`. It prints table
 * names and row counts only, never the email. Exit 1: wrong arguments; exit 3: refused.
 */
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const USAGE = "Usage:\n  reset -- --stage <name> --keep <email> [--dry-run]";
const dryRun = args.includes("--dry-run");

let stage: string;
try {
  stage = stageToReset(option("stage"), process.env);
} catch (error) {
  if (!(error instanceof StageResetError)) throw error;
  console.error(`${error.message}\n${USAGE}`);
  process.exit(error.exitCode);
}
const url = process.env.DATABASE_URL ?? databaseUrlFromParts(process.env);
if (!url) {
  console.error(
    "DATABASE_URL, or DATABASE_HOST, DATABASE_NAME, DATABASE_USER, and DATABASE_PASSWORD, are required",
  );
  process.exit(1);
}
const handle = createDb(url, { max: 1 });
try {
  const counts = await resetStage(handle.db, { keepEmail: option("keep") ?? "", dryRun });
  const width = Math.max(...counts.map((entry) => entry.table.length));
  const rows = counts.reduce((sum, entry) => sum + entry.rows, 0);
  console.warn(
    [
      dryRun
        ? `Dry run on ${stage}: nothing changed. The reset would delete ${rows} rows:`
        : `Reset ${stage}: deleted ${rows} rows; one account, the admin log and the settings kept:`,
      ...counts
        .filter((entry) => entry.rows > 0)
        .map((entry) => `  ${entry.table.padEnd(width)} ${entry.rows}`),
    ].join("\n"),
  );
} catch (error) {
  if (!(error instanceof StageResetError)) throw error;
  console.error(`${error.message}\n${USAGE}`);
  process.exitCode = error.exitCode;
} finally {
  await handle.pool.end();
}
