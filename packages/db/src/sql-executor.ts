import { sql, type SQL } from "drizzle-orm";
import type { Database } from "./client.js";
import type { Transaction } from "./rls.js";

/** The shape pg-boss accepts as `db` to run its statements on a connection we own. */
export interface SqlExecutor {
  executeSql(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

const PLACEHOLDER = /\$(\d+)/g;

/**
 * Runs `$1`-style statements through a Drizzle handle, so a job queued with pg-boss's
 * `{ db: sqlExecutor(tx) }` commits or rolls back with the transaction that made it (review S3 of
 * PR #97). Each placeholder becomes one bound parameter; the values go to the driver unchanged.
 */
export function sqlExecutor(db: Database | Transaction): SqlExecutor {
  return {
    async executeSql(text, values = []) {
      const chunks: SQL[] = [];
      let last = 0;
      for (const match of text.matchAll(PLACEHOLDER)) {
        const index = Number(match[1]) - 1;
        if (index < 0 || index >= values.length) {
          throw new RangeError(`No value for placeholder ${match[0]}`);
        }
        chunks.push(sql.raw(text.slice(last, match.index)), sql`${sql.param(values[index])}`);
        last = match.index + match[0].length;
      }
      chunks.push(sql.raw(text.slice(last)));
      const result = await db.execute(sql.join(chunks));
      return { rows: result.rows };
    },
  };
}
