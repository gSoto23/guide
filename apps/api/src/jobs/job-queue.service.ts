import { describeError } from "@guidesk/observability";
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { PgBoss } from "pg-boss";
import { queueOptions } from "@guidesk/domain";
import { API_CONFIG, type ApiConfig } from "../config/config.js";

export interface SendOptions {
  retryLimit?: number;
  /** Seconds between retries. */
  retryDelay?: number;
  retryBackoff?: boolean;
  /** Higher runs first, for example "Refresh now" ahead of scheduled refreshes. */
  priority?: number;
  singletonKey?: string;
  expireInSeconds?: number;
  /** Seconds to wait before the job may start, for example until the request has committed. */
  startAfter?: number;
}

/** The parts of pg-boss the queue uses; tests replace it with a fake. */
export interface JobBoss {
  createQueue(name: string, options?: { policy?: string; deadLetter?: string }): Promise<unknown>;
  send(name: string, data: object, options?: SendOptions): Promise<string | null>;
}

/** Sending jobs to the worker (T027, decision 2). */
export class JobQueue {
  private readonly queues = new Set<string>();

  constructor(private readonly boss: JobBoss) {}

  private async ensureQueue(queue: string): Promise<void> {
    if (this.queues.has(queue)) return;
    const options = queueOptions(queue);
    if (options.deadLetter) await this.boss.createQueue(options.deadLetter);
    await this.boss.createQueue(queue, options);
    this.queues.add(queue);
  }

  /** Queues a job. Returns its ID, or null when a singleton job is already queued. */
  async send(queue: string, data: object, options: SendOptions = {}): Promise<string | null> {
    await this.ensureQueue(queue);
    return this.boss.send(queue, data, options);
  }
}

/** pg-boss for the API: the email outbox and feature 002 jobs share one client. */
@Injectable()
export class JobQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("JobQueue");
  private boss: PgBoss | undefined;
  private queue: JobQueue | undefined;

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async onModuleInit(): Promise<void> {
    const boss = new PgBoss(this.config.DATABASE_URL);
    boss.on("error", (error: unknown) => this.logger.error("pg-boss error", describeError(error)));
    await boss.start();
    this.boss = boss;
    this.queue = new JobQueue(boss as unknown as JobBoss);
  }

  async onModuleDestroy(): Promise<void> {
    await this.boss?.stop({ graceful: false });
  }

  private started(): JobQueue {
    if (!this.queue) throw new Error("job queue not started");
    return this.queue;
  }

  send(queue: string, data: object, options?: SendOptions): Promise<string | null> {
    return this.started().send(queue, data, options);
  }

  /** Whether a job with this singleton key is waiting to run: queued, or due for a retry. */
  async isQueued(queue: string, singletonKey: string): Promise<boolean> {
    if (!this.boss) throw new Error("job queue not started");
    const result = await this.boss.getDb().executeSql(
      `SELECT 1 FROM pgboss.job
        WHERE name = $1 AND singleton_key = $2 AND state IN ('created', 'retry')
        LIMIT 1`,
      [queue, singletonKey],
    );
    return result.rows.length > 0;
  }

  /**
   * Queues a job that must start now, such as "Refresh now" (SC-006). On a `stately` queue, a
   * job already waiting under the same singleton key refuses the new one: a scheduled refresh,
   * which the schedulers spread over up to 10 minutes. That waiting job is then moved forward to
   * start now with this priority, so the host is never held behind the schedule.
   */
  async sendNow(
    queue: string,
    data: object,
    options: SendOptions & { singletonKey: string; priority: number },
  ): Promise<void> {
    const id = await this.send(queue, data, options);
    if (id || !this.boss) return;
    await this.boss.getDb().executeSql(
      `UPDATE pgboss.job
          SET start_after = least(start_after, now() + make_interval(secs => $3::int)),
              priority = greatest(priority, $4::int)
        WHERE name = $1 AND singleton_key = $2 AND state IN ('created', 'retry')`,
      [queue, options.singletonKey, options.startAfter ?? 0, options.priority],
    );
  }
}
