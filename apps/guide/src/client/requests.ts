/**
 * One of the stay's extra requests and what its card says (feature 008 research R6), kept pure so
 * it can be tested without a browser. Spec 025 FR-011: the guide shows a request's status only,
 * never a payment step. Spec 026 FR-012, FR-013: the status reads Pendiente, Aprobado or Rechazado
 * with the host's reason, and a waiting request can reopen its WhatsApp or email message.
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
  channel: "whatsapp" | "email" | null;
  /** The prefilled message's link, built by the API; only for a waiting request. */
  channelUrl: string | null;
  createdAt: string;
}

export interface RequestCard {
  status: string;
  /** The host's reason code and note, when the host declined or cancelled; else empty. */
  reason: string;
  /** "Nothing was charged" for the statuses that have one; else empty. */
  note: string;
  /** Only a waiting request can be cancelled, and only while the stay can still request. */
  cancellable: boolean;
  /** «Abrir WhatsApp de nuevo» or «Abrir el email de nuevo», for a waiting request. */
  reopen: { href: string; label: string } | null;
}

/** Only links the API builds for these channels may open from a card. */
function safeChannelUrl(request: ExtraRequest): string | null {
  const url = request.channelUrl;
  if (!url) return null;
  if (request.channel === "whatsapp" && url.startsWith("https://wa.me/")) return url;
  if (request.channel === "email" && url.startsWith("mailto:")) return url;
  return null;
}

export function requestCard(
  request: ExtraRequest,
  canRequest: boolean,
  text: (key: string) => string,
): RequestCard {
  const href = request.status === "waiting" ? safeChannelUrl(request) : null;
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
    reopen: href ? { href, label: text(`extras.reopen.${request.channel}`) } : null,
  };
}

/**
 * The link under the extras page's title (V1 FD 9), «1 pedido pendiente»: the stay's requests and
 * bookings still waiting for an answer, or empty when nothing waits.
 */
export function pendingLabel(
  requests: readonly Pick<ExtraRequest, "status">[],
  bookings: readonly { status: string }[],
  text: (key: string, values?: Record<string, number>) => string,
): string {
  const orders = requests.filter((request) => request.status === "waiting").length;
  const reserved = bookings.filter(
    (booking) => booking.status === "pending" || booking.status === "proposed",
  ).length;
  const count = orders + reserved;
  if (count === 0) return "";
  if (orders > 0 && reserved > 0) return text("extras.pending.both", { count });
  const kind = orders > 0 ? "request" : "booking";
  return text(`extras.pending.${kind}${count === 1 ? "One" : "Other"}`, { count });
}

/** Where the browser goes after a saved request: the API's WhatsApp or email link, if safe. */
export function channelTarget(request: ExtraRequest): string | null {
  return safeChannelUrl(request);
}
