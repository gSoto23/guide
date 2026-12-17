# Data model: 038

No table, column, policy or migration changes. What is read:

| Data | From | Who may see it |
|---|---|---|
| Tasks: waiting requests, first expiry, extra's name | `service_request` | Every member, as in Extras |
| Repeated questions | `agent_trace`, `conversation`, `chat_message`, `question_resolution` | Every member, as in Preguntas |
| Guide score and its blocks' | `guide.completeness`, `guide_section.completeness` | Every member |
| Guest's name | `stay.guest_name` | Every member, as in Calendario; on «Compartir», owners and admins |
| Opens of the month | `guide_open_daily` | Every member |
| Earnings and purchases of the month | `host_earning` | Owners and admins (row security and the API) |
| Open sessions | `session`, without `token`, `ip_address`, `device_id_hash` | The person |

## Rules

- **First name**: the first word of `guest_name`; empty names are null.
- **Guide task**: unpublished, or published under 100 %. Unpublished first, then the lowest score,
  then the oldest house.
- **Missing block**: among visible default blocks under 100 %, the lowest score, then the guide's
  order. «entre otros» when there is more than one.
- **Occupied**: a stay with check-in on or before the house's today and checkout after it.
- **Next arrival**: the first check-in after the house's today.
- **Tasks shown**: five, in the spec's order; `rest` counts what is left out.
