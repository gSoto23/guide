import { AsyncLocalStorage } from "node:async_hooks";
import { Injectable, Logger } from "@nestjs/common";
import type { Transaction } from "@guidesk/db";
import { describeError } from "@guidesk/observability";

/** Work that must wait until the request's transaction has committed. */
export type AfterCommitTask = () => Promise<unknown>;

interface RequestScope {
  tx: Transaction;
  afterCommit?: AfterCommitTask[];
  /** Spec 046: the support access the request runs in, when the guard admitted it as support. */
  supportAccessId?: string;
}

const logger = new Logger("RequestDb");

/**
 * Runs the tasks a request queued with `afterCommit`, in order, once its transaction committed.
 * The change is already saved, so a failing task is logged and does not fail the request; each
 * caller keeps a way to recover (a sweep, a retry) for work that never ran.
 */
export async function runAfterCommit(tasks: readonly AfterCommitTask[]): Promise<void> {
  for (const task of tasks) {
    try {
      await task();
    } catch (error) {
      logger.error("after-commit task failed", describeError(error));
    }
  }
}

/**
 * Holds the RLS-scoped transaction of the current request (set by RlsInterceptor). Services use
 * `current()` for tenant data, so every query runs as guidesk_app with the request context.
 */
@Injectable()
export class RequestDb {
  private readonly storage = new AsyncLocalStorage<RequestScope>();

  /** Runs `fn` with `tx`; tasks queued with `afterCommit` go to `afterCommit` when given. */
  run<T>(
    tx: Transaction,
    fn: () => Promise<T>,
    afterCommit?: AfterCommitTask[],
    supportAccessId?: string,
  ): Promise<T> {
    return this.storage.run({ tx, afterCommit, supportAccessId }, fn);
  }

  /** The support access of the current request (spec 046), or undefined outside one. */
  supportAccessId(): string | undefined {
    return this.storage.getStore()?.supportAccessId;
  }

  current(): Transaction {
    const tx = this.storage.getStore()?.tx;
    if (!tx) {
      throw new Error(
        "No RLS transaction: tenant data must be accessed inside a signed-in request",
      );
    }
    return tx;
  }

  /**
   * Queues work for after the commit (spec 027 review): a job the worker must not pick up before
   * the row it reads is saved, or objects to delete only once the row that names them is gone.
   */
  afterCommit(task: AfterCommitTask): void {
    const queue = this.storage.getStore()?.afterCommit;
    if (!queue) throw new Error("No after-commit queue: only signed-in requests can queue work");
    queue.push(task);
  }
}
