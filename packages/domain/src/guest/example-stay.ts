/**
 * The stage's public example stay (spec 039, design D5 and the auditor's review of 2026-12-22): its
 * link is on the public home, so anyone can open it. Its limits live here, in one place, because the
 * founder may still change them; the API and the worker read them from here.
 */
export const EXAMPLE_STAY = {
  /** New device sessions per network address (an IPv6 address by its /64) per hour. */
  devicesPerNetworkHour: 10,
  /** A device's session and its cookie last this long; the daily purge deletes older ones. */
  sessionHours: 24,
  /** Chat messages per device (its chat cookie) per day, on top of the chat's own limits. */
  chatMessagesPerDevice: 5,
  /** Chat messages per day for the whole stay, on top of the chat's own limits. */
  chatMessagesPerStay: 30,
} as const;

/** The chat's fixed answer past either daily cap: no model call, and no reply counted. */
export const EXAMPLE_STAY_CHAT_LIMIT_TEXT: Record<"es" | "en", string> = {
  es: "La guía de ejemplo ya respondió muchas preguntas hoy. Vuelve mañana.",
  en: "The example guide has answered a lot of questions today. Come back tomorrow.",
};
