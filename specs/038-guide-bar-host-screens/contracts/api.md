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
    firstExpiry: { at: string; timeZone: string } | null;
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
  nextDay: { date: string; stays: number; houses: number; everyHouse: boolean;
             propertyName: string | null } | null;
  todos: (                                   // five at most, in order
    | { kind: "approve_requests"; count: number; extraName: string | null;
        firstExpiry: { at: string; timeZone: string } | null }
    | { kind: "answer_question"; traceId: string; text: string; count: number; houses: number }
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
  houses: { propertyId: string; name: string; cover: { url: string; smallUrl?: string } | null;
            published: boolean; completeness: number; today: string;
            occupiedUntil: string | null; nextArrival: string | null; opensThisMonth: number }[];
  steps: { key: FirstStep; done: boolean }[];
}
```

`?lang=es|en` picks the extra's name. An invitado's answer has no `generatedThisMonthCrc`, no
`purchasesThisMonth`, no `add_payout_details` and `rest.payout: false`.

## 2. `GET /workspaces/{workspaceId}/properties/{propertyId}/share`

Each item of `stays` (owners and admins only) gains `guestName: string | null`. Nothing else changes.

## 3. Guest API: a business

`GuestBenefitsBusiness` gains `map: { googleUrl, wazeUrl, uberUrl: string | null } | null` and loses
`links.directions`.

## 4. Open sessions *(waits for the auditor's OK)*

| Route | Identity step | Answer |
|---|---|---|
| `GET /me/sessions` | No | `{ sessions: [{ id, current, browser, os, deviceLabel, approxLocation, lastActiveAt }] }` |
| `DELETE /me/sessions/{sessionId}` | Yes (10 minutes) | 204; 404 unknown or another person's; 409 the current one |
| `DELETE /me/sessions` | Yes (10 minutes) | 204; every session but the current one |

The library's `/list-sessions`, `/revoke-session`, `/revoke-sessions` and `/revoke-other-sessions`
are disabled.
