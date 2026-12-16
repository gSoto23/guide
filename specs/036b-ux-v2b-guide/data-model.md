# Data model: UX V2b, part 2 (036b)

No migration. Every new field is additive in an API response and read from data already stored.

## Guest guide (`packages/contracts`, guest guide response)

- **Photo**: today `{ url, smallUrl, alt, … }`. It gains `width` and `height`, the stored pixels of
  the large variant. The small variant's width follows from the 640 px box (`smallWidthOf`), and a
  small original is not enlarged, so the widths can be less than 1600 and 640. They are used for
  `srcset` descriptors and the image box.

## Guest Benefits (`packages/contracts/src/benefits.ts`)

- **Network photo**: today `{ url, alt }`. It gains `smallUrl`, `width` and `height`, from
  `network_image`'s variants and stored width and height.
- **Business detail**: it gains:
  - `addressLines: string[]`, the printed address: the address line, then district, canton and
    province, from `printHouseAddress`;
  - `hoursSummary`:
    - `groups: { days: Weekday[]; ranges: { open: "HH:MM"; close: "HH:MM" }[] | "closed" }[]`;
    - `next: { kind: "opens" | "closes"; day: "today" | "tomorrow" | Weekday; time: "HH:MM" } |
      null`;
    - computed in the house's time zone by `summarizeHours` (`packages/domain`), with `null` when
      the business has no hours.
- **List count**: no new field. The count line sums `groups[].total` (FR-002).

## Guide routes (`apps/guide`)

- `GET /g/{id}/{lang}/benefits?r=&c=&p=&part=list` returns only the HTML of
  `section[data-benefits-list]`, with the same checks and cache header as the full page. An
  unknown `part` is ignored.
- `GET /g/{id}/{lang}/arrival` is the «Llegada» page, with the check-in, Wi-Fi and «Cómo llegar»
  parts at `#checkin`, `#wifi` and `#directions`. It has the same link, session and reveal rules as
  the home, and it redirects home when none of the three parts has content.
- Icons are served at `/assets/{name}.{hash}.{ext}` (immutable). The fixed `/icons/{name}` names
  stay for old manifests, revalidated on every use.

## Arrival summary (`packages/guest-ui`, computed, not stored)

`arrivalSummaries(guide, t)` returns up to three rows, `{ id: "checkin" | "wifi" | "directions";
title; summary }`, by FR-033. A summary is built only from the times, the access method names, the
network name, the zone and the address's first line. It never uses a code or a password.
