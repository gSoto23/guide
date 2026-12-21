# Quickstart: 039

Local database from the repo's docker-compose; synthetic accounts only.

1. Make three accounts in the local portal (host, business, staff), verify their emails in Mailpit,
   and make the staff one staff: `pnpm --filter @guidesk/db staff:grant -- --email <staff>`.
2. Seed: `pnpm --filter @guidesk/api seed -- --host <host> --business <business> --staff <staff>`.
   It prints the stage, the houses and the counts.
3. Reset, keeping accounts: `pnpm --filter @guidesk/db reset -- --stage local`.
   Everything too: `pnpm --filter @guidesk/db reset -- --stage local --accounts`.
4. On AWS (never staging until the founder confirms the reset's scope):
   `scripts/aws-task.sh <stage> reset --stage <stage>` and
   `scripts/aws-task.sh <stage> seed --host … --business … --staff …`.
