# Data Model: Host portal v2, finish (032c)

**No migration.** 032c adds no table, no column and no index, and drops nothing. Every number
and view is read from existing tables. The shapes below are response models and derived values.

## Analytics summary (H13)

Read per request for: workspace, optional house, and a period of 7, 30 or 90 days.

| Field | Source | Rule |
|---|---|---|
| `guideValue.stays` | `stay` | `status = 'active'`, `check_in_date` within the period in the house's time zone |
| `guideValue.staysOpened` | `stay.guide_opened_at` | Of `stays`, those with a first open |
| `guideValue.stayOpens` | `guide_open_daily` | Sum of `opens`, `link_kind = 'stay'`, `day` within the period |
| `guideValue.questions` | `agent_trace` ⋈ `conversation` | Guest questions in the period (today's rule) |
| `guideValue.answered` | same | `questionOutcome(decision) = 'automatic'` (answered or pointer) |
| `guideValue.unanswered` | same | `reason` ∈ keys of `UNANSWERED_TRACE_REASONS` |
| `opensByDay[]` | `guide_open_daily` | `{day, opens}` per local date, both link kinds, zero days filled |
| `network.purchases` | `purchase` ⋈ `benefit_code` ⋈ `stay` (system handle, `workspace_id` filter) | `cancelled_at IS NULL`, `received_at` within the period's Costa Rica days |
| `network.salesCrc` | same | Σ `total_crc` (current, so corrections count) |
| `network.savedCrc` | same | Σ (`total_crc` − guest pays at `guest_discount_bp`), per purchase through the domain money functions |
| `network.earningsCrc` | `host_earning` (request transaction, RLS) | Σ `amount_crc`, `earned_at` within the Costa Rica days. **Only for owner and admin**; absent otherwise |
| `topBusinesses[]` | `purchase` + `business.name` | Up to 5 `{businessId, name, purchases}`, by count desc, then name |
| `topics[]` | today | Current period only |
| `requests` | today | Current period only |

- **Derived on the client**:
  - opens per booking = `stayOpens / stays` («—» when `stays = 0`);
  - answered % = `answered / questions`.
- **House filter**: a house of the caller's workspace, including a removed one, which sets
  `scope.removed`. Any other id is not found.
- **Removed fields**:
  - `views`, `staysOpened` (the top-level field), `comparable` and every `previous`;
  - `questions.escalated`, `escalations[]`, `unanswered` (the top-level field) and `properties[]`.

## Guest page preview (H7)

A `GuestGuide` (the guest page's own contract) built for:
- a house of the caller's workspace;
- `source`: `draft`, `published` or a version number;
- `lang`: es or en.

| Part | Rule |
|---|---|
| Content | The chosen snapshot, built by the same builder as the guest route |
| Facts, Wi-Fi network, access rows, address, map links, health center, extras visibility | Read live from the house, as for guests |
| Locked values | Never present. Labels and field ids only; a public Wi-Fi password is shown as for guests |
| `benefits` | `null` when the guest page would hide the card. Otherwise a fixed sample `CodeState` `{state: "active", code: "EJEMPLO", validUntil: now + 3 days, qr}` |
| Envelope | `source`, `version`, `guidePublished`, `languages`, `language` and `view` (`stay`, `property` or `outside`) |

**View to guest state**:

| View | Guest state | Code slots | Stay card | Out-of-stay note |
|---|---|---|---|---|
| `stay` | `inside` | masked | sample dates | no |
| `property` | `public` | stay-link message | no | no |
| `outside` | `ended` | ended message | no | yes |

The preview never writes. It records no opens, reveals, sessions or replies.

## Unpublished-changes flag

- **`guide.has_unpublished_changes`**:
  - with a published version, it is true when
    `hash(normalize(draftSnapshot)) ≠ hash(normalize(publishedVersion.snapshot))`;
  - with no published version, it is true when `status ≠ 'draft'`.
- **`normalize`** replaces every list's `position` with its rank, so order is compared, not
  position numbers.
- **`shared_block.has_unpublished_changes`** follows the same rule against `published_snapshot`.

## Stored guide score

- `guide.completeness` and `guide_section.completeness` are recomputed in the same transaction
  when:
  - a shared block that a house uses is published, shared, unshared or deleted;
  - a house fact in `FACT_KEYS` changes.

## Block names

- One name per standard block kind and language. The guest catalog `sections.*`, the portal
  `guide.sections.*` and `analytics.topics.*` hold equal strings, and a catalog test checks this.
- Host-named blocks keep their names.
