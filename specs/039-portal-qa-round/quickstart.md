# Quickstart: 039

Local database from the repo's docker-compose; synthetic accounts only.

1. Sign in once in the local portal with the account that will be the master administrator, verify
   it in Mailpit, and make it the master: `pnpm --filter @guidesk/db staff:master -- --email <you>`.
2. Seed: `pnpm --filter @guidesk/api seed -- --host <host> --business <business>`. Either account
   is created when missing. It prints the stage, the houses and the counts, never an email.
3. Empty the stage before seeding again with spec 040's reset (`pnpm --filter @guidesk/worker reset
   …`, see the README).
4. On AWS the coordinator runs both, in this order: `scripts/aws-task.sh <stage> reset …`, then
   `scripts/aws-task.sh <stage> seed --host … --business …`.
