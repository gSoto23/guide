/**
 * One of the stay's extra requests and what its card says (feature 008 research R6), kept pure so
 * it can be tested without a browser. Spec 025 FR-011: the guide shows a request's status only,
 * never a payment step.
 */
export interface ExtraRequest {
  id: string;
  extraId: string | null;
  name: string;
  price: number;
  currency: string;
  requestedDate: string | null;
  requestedTime: string | null;
  quantity: number;
  status: string;
  reasonCode: string | null;
  reasonText: string | null;
}

export interface RequestCard {
  status: string;
  /** The host's reason code and note, when the host declined or cancelled; else empty. */
  reason: string;
  /** "Nothing was charged" for the statuses that have one; else empty. */
  note: string;
  /** Only a waiting request can be cancelled, and only while the stay can still request. */
  cancellable: boolean;
}

export function requestCard(
  request: ExtraRequest,
  canRequest: boolean,
  text: (key: string) => string,
): RequestCard {
  return {
    status: text(`extras.status.${request.status}`),
    reason: [
      request.reasonCode ? text(`extras.reasons.${request.reasonCode}`) : "",
      request.reasonText ?? "",
    ]
      .filter(Boolean)
      .join(" "),
    note: text(`extras.statusNote.${request.status}`),
    cancellable: request.status === "waiting" && canRequest,
  };
}
