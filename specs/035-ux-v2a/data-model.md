# Data model: UX V2a (035)

No migration and no new column.

## Question key (computed)

`question_key(body)`: lower case; á à â ä → a, é è ê ë → e, í ì î ï → i, ó ò ô ö → o, ú ù û ü → u,
ñ → n, ç → c; every run of punctuation (including ¿ ¡) and whitespace becomes one space; trimmed.
The same function exists in SQL (`translate` + `regexp_replace`) and in
`packages/domain/src/questions/key.ts`, with a test that both agree on a fixed list.

A **question group** is the account's pending questions (no `question_resolution`, younger than
90 days, in active houses) with the same key. A question with no text is its own group.

## The reply month

- `monthBounds(now)`: `start` = the 1st of the Costa Rica month at 00:00 −06:00; `resetsAt` = the
  next month's 1st at 00:00 −06:00.
- `chat_usage_daily.day`: from the deploy, the Costa Rica date of the reply. Rows written before
  keep their UTC date (V2a-3). The month's replies are the rows with `day` from the Costa Rica
  month's first date.
- Daily limit keys (`assistant-test:{workspace}:{date}` and the guide AI and extraction counts) use
  the Costa Rica date; their reset is the next Costa Rica midnight.

## «Incluir demo»

Uses the existing `demo` flags: `business.demo`, `workspace.demo`, `business_statement.demo`,
`host_earning.demo`, `payout_batch.demo`, `payout.demo`, `purchase.demo`. No change.
