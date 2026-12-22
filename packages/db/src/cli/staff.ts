import { createDb, databaseUrlFromParts } from "../client.js";
import { setMaster, setStaff, StaffAdminError } from "../staff-admin.js";

/**
 * The founder's staff commands (spec 027 research R1):
 * `pnpm --filter @guidesk/db staff:grant -- --email <address>`
 * `pnpm --filter @guidesk/db staff:revoke -- --email <address>`
 * `pnpm --filter @guidesk/db staff:master -- --email <address>` (spec 039: the one administrator
 * who adds and removes the others on «Usuarios»; the previous master stays an administrator)
 * Runs with the migration user's privileges, outside the portal and the API. Locally it reads
 * DATABASE_URL; on AWS (`scripts/aws-task.sh <stage> staff grant|revoke|master …`) the connection
 * arrives in parts. Exit 4: no account with that email. Exit 5: revoking the master. Exit 6: the
 * future master's email isn't verified.
 */
const [command, ...args] = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const USAGE =
  "Usage:\n  staff:grant -- --email <address>\n  staff:revoke -- --email <address>\n  staff:master -- --email <address>";

if (command !== "grant" && command !== "revoke" && command !== "master") {
  console.error(USAGE);
  process.exit(1);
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
  const email = option("email") ?? "";
  const result =
    command === "master"
      ? await setMaster(handle.db, email)
      : await setStaff(handle.db, email, command === "grant");
  const state = { grant: "is staff", revoke: "is not staff", master: "is the master" }[command];
  console.warn(`${result.name} ${state}${result.changed ? "" : " already"}.`);
} catch (error) {
  if (!(error instanceof StaffAdminError)) throw error;
  console.error(`${error.message}\n${USAGE}`);
  process.exitCode = error.exitCode;
} finally {
  await handle.pool.end();
}
