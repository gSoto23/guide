import { PgBoss } from "pg-boss";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDb, sqlExecutor, type DbHandle } from "@guidesk/db";

/**
 * Review S3 of PR #97: the money jobs queue their emails through pg-boss inside their own
 * transaction, so a job exists only when the transaction that made it commits.
 */
const QUEUE = "test.transactional-queue";
let handle: DbHandle;
let boss: PgBoss;

beforeAll(async () => {
  handle = createDb(inject("databaseUrl"), { max: 2 });
  boss = new PgBoss(inject("databaseUrl"));
  await boss.start();
  await boss.createQueue(QUEUE);
});

afterAll(async () => {
  await boss.stop({ graceful: false });
  await handle.pool.end();
});

describe("sqlExecutor", () => {
  it("binds each placeholder, repeated or not, as one parameter", async () => {
    const { rows } = await sqlExecutor(handle.db).executeSql(
      "SELECT $1::int + $1::int AS twice, $2::text AS word, $3::jsonb AS data",
      [2, "dos", JSON.stringify({ list: [1, 2] })],
    );
    expect(rows).toEqual([{ twice: 4, word: "dos", data: { list: [1, 2] } }]);
    await expect(sqlExecutor(handle.db).executeSql("SELECT $2::int", [1])).rejects.toThrow(
      "No value for placeholder $2",
    );
  });

  it("makes a pg-boss job commit or roll back with the transaction that sent it", async () => {
    let lost: string | null = null;
    await expect(
      handle.db.transaction(async (tx) => {
        lost = await boss.send(
          QUEUE,
          { to: "dueno@example.com", list: [1, 2] },
          { db: sqlExecutor(tx), retryLimit: 5, retryDelay: 30, retryBackoff: true },
        );
        throw new Error("crash after queueing");
      }),
    ).rejects.toThrow("crash after queueing");
    expect(lost).not.toBeNull();
    expect(await boss.getJobById(QUEUE, lost!)).toBeNull();

    const kept = await handle.db.transaction((tx) =>
      boss.send(QUEUE, { to: "dueno@example.com", list: [3] }, { db: sqlExecutor(tx) }),
    );
    const job = await boss.getJobById<{ to: string; list: number[] }>(QUEUE, kept!);
    expect(job?.data).toEqual({ to: "dueno@example.com", list: [3] });
  });
});
