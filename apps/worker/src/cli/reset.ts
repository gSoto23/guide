import {
  LocalPrefixSweeper,
  S3PrefixSweeper,
  SWEPT_PREFIXES,
  type BucketVersioning,
  type PrefixSweeper,
  type SweptPrefix,
} from "@guidesk/integrations";
import { createDb } from "@guidesk/db";
import {
  closeEnough,
  confirmationText,
  parseConfirmation,
  resetStage,
  StageResetError,
  stageToReset,
  type Confirmation,
} from "@guidesk/db/stage-reset";
import { loadConfig } from "../config.js";

/**
 * Empties a test stage (spec 040 Part C), so the seed can fill it. Locally:
 *   pnpm --filter @guidesk/worker reset -- --stage local --keep-sha256 <hex> --dry-run
 *   pnpm --filter @guidesk/worker reset -- --stage local --keep-sha256 <hex> --confirm <text>
 * On AWS, as a one-off task of the worker while the worker service runs no task:
 *   scripts/aws-task.sh <stage> reset --stage <stage> --keep-sha256 <hex> --dry-run
 * `<hex>` is the SHA-256 of the kept account's email in lower case, so the email never reaches
 * AWS's records of the command. The dry run counts rows, queued jobs and files, says whether a
 * bucket keeps old versions, and prints the `--confirm` text. The real run recounts and refuses
 * when either count moved by more than 10 % or 50. It prints table names, prefixes and counts only.
 * Exit 1: wrong arguments; exit 3: refused.
 */
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const USAGE =
  "Usage:\n  reset -- --stage <name> --keep-sha256 <hex> (--dry-run | --confirm <stage>-<rows>-<objects>)";
const dryRun = args.includes("--dry-run");

function fail(error: unknown): never {
  if (!(error instanceof StageResetError)) throw error;
  console.error(`${error.message}\n${USAGE}`);
  process.exit(error.exitCode);
}

let stage: string;
let confirmation: Confirmation | null = null;
try {
  stage = stageToReset(option("stage"), process.env);
  if (dryRun === (option("confirm") !== undefined)) {
    throw new StageResetError("Give either --dry-run or --confirm.", 1);
  }
  if (!dryRun) confirmation = parseConfirmation(option("confirm"), stage);
} catch (error) {
  fail(error);
}

const config = loadConfig(process.env);
const storage = config.integrations.storage;
/** Each swept prefix with its bucket's sweeper: raw uploads and transcripts, then media. */
const sweepers: [SweptPrefix, PrefixSweeper, string][] = SWEPT_PREFIXES.map((prefix) => {
  if (storage.mode === "local")
    return [prefix, new LocalPrefixSweeper({ dir: storage.dir }), "local"];
  const bucket = prefix === "media/" ? storage.mediaBucket : storage.bucket;
  return [prefix, new S3PrefixSweeper({ bucket }), prefix === "media/" ? "media" : "uploads"];
});

const objects: { prefix: SweptPrefix; count: number }[] = [];
for (const [prefix, sweeper] of sweepers) {
  objects.push({ prefix, count: await sweeper.count(prefix) });
}
const versioning = new Map<string, BucketVersioning>();
for (const [, sweeper, bucket] of sweepers) {
  if (!versioning.has(bucket)) versioning.set(bucket, await sweeper.versioning());
}
const objectTotal = objects.reduce((sum, entry) => sum + entry.count, 0);

const handle = createDb(config.databaseUrl, { max: 1 });
let reset: Awaited<ReturnType<typeof resetStage>>;
try {
  reset = await resetStage(handle.db, {
    keepSha256: option("keep-sha256") ?? "",
    dryRun,
    approve: (counted) => {
      if (!confirmation) return;
      const rows = counted.tables.reduce((sum, entry) => sum + entry.rows, 0) + counted.jobs;
      if (
        !closeEnough(confirmation.rows, rows) ||
        !closeEnough(confirmation.objects, objectTotal)
      ) {
        throw new StageResetError(
          `The counts moved since the dry run (now ${rows} rows and ${objectTotal} files): nothing was deleted. Run the dry run again.`,
          3,
        );
      }
    },
  });
} catch (error) {
  await handle.pool.end();
  fail(error);
}
await handle.pool.end();

const rows = reset.tables.reduce((sum, entry) => sum + entry.rows, 0) + reset.jobs;
const width = Math.max(...reset.tables.map((entry) => entry.table.length), 12);
const lines = [
  dryRun
    ? `Dry run on ${stage}: nothing changed. The reset would delete ${rows} rows and ${objectTotal} files:`
    : `Reset ${stage}: deleted ${rows} rows; one account, the admin log and the settings kept:`,
  ...reset.tables
    .filter((entry) => entry.rows > 0)
    .map((entry) => `  ${entry.table.padEnd(width)} ${entry.rows}`),
  `  ${"queued jobs".padEnd(width)} ${reset.jobs}`,
];
if (dryRun) {
  lines.push(
    "Files:",
    ...objects.map((entry) => `  ${entry.prefix.padEnd(width)} ${entry.count}`),
    "Old versions of deleted files:",
    ...[...versioning].map(([bucket, state]) => `  ${bucket.padEnd(width)} ${state}`),
    `To delete, run again with --confirm ${confirmationText({ stage, rows, objects: objectTotal })}`,
  );
  console.warn(lines.join("\n"));
} else {
  console.warn(lines.join("\n"));
  // After the commit: a run that stops here is finished by running the reset again.
  for (const [prefix, sweeper] of sweepers) {
    const deleted = await sweeper.deleteAll(prefix);
    console.warn(`  ${prefix.padEnd(width)} ${deleted} files deleted`);
  }
}
