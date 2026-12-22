# API contract: 038

Base: `/api/v1`. Amounts are whole colones; days are `YYYY-MM-DD`.

## 1. `GET /workspaces/{workspaceId}/home` (any member; changes spec 032a's)

```ts
interface HomeSummary {
  date: string;
  tiles: {
    arrivingToday: number;
    nextArrival: string | null;              // the first day after today with an arrival
    pendingRequests: number;
    firstExpiry: HomeExpiry | null;
    pendingQuestions: number;
    distinctQuestions: number;
    generatedThisMonthCrc?: number;          // owner, admin
    purchasesThisMonth?: number;             // owner, admin
  };
  movements: {
    day: "today" | "tomorrow"; date: string; kind: "arrives" | "leaves"; stayId: string;
    propertyId: string; propertyName: string; guestName: string | null; guests: number | null;
    channel: string; mayBeBlock: boolean;
  }[];
  nextDay: { date: string; stays: number; houses: number;
             everyHouse: boolean;            // one arrival in each house of the workspace
             propertyName: string | null     // when only one house has arrivals
           } | null;
  todos: (                                   // five at most, in order
    | { kind: "approve_requests"; count: number; extraName: string | null;
        firstExpiry: HomeExpiry | null }     // extraName: when they all ask for the same one
    | { kind: "answer_question"; traceId: string; text: string; count: number; houses: number;
        propertyName: string | null }        // the house, when only one asks
    | { kind: "finish_guide"; propertyId: string; propertyName: string; published: boolean;
        completeness: number; missing: SectionKind | null; moreMissing: boolean }
    | { kind: "add_payout_details" }
  )[];
  rest: { questions: number; guides: number; payout: boolean };
  timeline: {
    rows: { propertyId: string; propertyName: string;
            stays: { stayId: string; checkInDate: string; checkoutDate: string;
                     guestName: string | null; guests: number | null; channel: string;
                     mayBeBlock: boolean }[] }[];
    moreHouses: number;
  };
  houses: { propertyId: string; name: string; cover: { url: string; smallUrl: string | null } | null;
            published: boolean; completeness: number; today: string;
            occupiedUntil: string | null; nextArrival: string | null; opensThisMonth: number }[];
  steps: { key: FirstStep; done: boolean }[];
}

// `together`: every waiting request expires in that same minute.
interface HomeExpiry { at: string; timeZone: string; together: boolean }
```

`guestName` is the first name, cut on the server. `houses[].today` is that house's own day, and
`opensThisMonth` counts that house's own calendar month, as its Resumen does. A question's row opens
Preguntas at that question (`/questions?question={traceId}`).

`?lang=es|en` picks the extra's name. An invitado's answer has no `generatedThisMonthCrc`, no
`purchasesThisMonth`, no `add_payout_details` and `rest.payout: false`.

## 2. `GET /workspaces/{workspaceId}/properties/{propertyId}/share`

Each item of `stays` (owners and admins only) gains `guestName: string | null`. Nothing else changes.

## 3. Guest API: a business

`GuestBenefitsBusiness` gains `map: { googleUrl, wazeUrl, uberUrl: string | null } | null`.
`links.directions` stays for this release, with the Google Maps address: while a deploy is under way,
the guide's earlier version still reads it. It goes in the next one (removed by spec 040).

## 4. Open sessions (the auditor's table, approved 2026-12-16)

| Route | Identity step | Answer |
|---|---|---|
| `GET /me/sessions` | No | `{ sessions: [{ id, current, browser, os, approxLocation, lastActiveAt }] }` |
| `DELETE /me/sessions/{sessionId}` | Yes (10 minutes) | 204; 422 for an id that isn't a UUID; 404 `not_found` for an unknown, closed or another person's; 409 `conflict` for the current one |
| `DELETE /me/sessions` | Yes (10 minutes) | 204; every session but the current one |

The list has the caller's sessions that still work (not expired, and 30 days old at most), this one
first, then by last activity, with `cache-control: no-store`. Closing writes `session.revoked` or
`sessions.revoked_all` in the security log, only when something closed.

The library's `/list-sessions`, `/revoke-session`, `/revoke-sessions` and `/revoke-other-sessions`
answer 404.
