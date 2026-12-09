import { z } from "zod";
import type { BookingChannel } from "./guest.js";

/**
 * The in-guide chat (feature 005 contracts/http-api.md, spec 025): guest routes on the guide origin.
 * The assistant answers alone; there are no host replies. No guest contact data anywhere.
 */
const publicIdSchema = z.string().regex(/^[a-z2-7]{26}$/);

export const guestChatQuerySchema = z
  .object({ publicId: publicIdSchema, after: z.coerce.number().int().min(0).optional() })
  .strict();

/** Guest messages are plain text up to this many characters (FR-006). */
export const CHAT_MESSAGE_MAX = 2000;

/** Longer texts pass validation so the API can answer `message_too_long` (contracts/http-api.md). */
export const postChatMessageSchema = z
  .object({
    publicId: publicIdSchema,
    text: z.string().trim().min(1).max(20_000),
    language: z.enum(["es", "en"]),
    clientId: z.uuid(),
  })
  .strict();
export type PostChatMessageBody = z.infer<typeof postChatMessageSchema>;

export type ChatAuthor = "guest" | "assistant";
export type ChatMessageKind = "text" | "holding" | "emergency" | "pointer" | "greeting" | "pause";

export interface ChatSectionRef {
  id: string;
  title: string;
}

export interface GuestChatMessage {
  seq: number;
  author: ChatAuthor;
  kind: ChatMessageKind;
  body: string;
  sections: ChatSectionRef[];
  /** For emergency cards: the local number and the guide's emergency text. */
  emergency?: { number: string | null; text: string | null };
  /** Spec 026 (R3): for hand-offs, where the stay was booked; null without a stay. */
  handoff?: { channel: BookingChannel | null };
  createdAt: string;
}

export interface GuestChat {
  intro: {
    propertyName: string;
    /** The host's chosen name, or null while the workspace still has a default name. */
    hostName: string | null;
    emergencyNumber: string | null;
    /** Message keys of suggested questions (guest catalog `chat.suggestions.*`). */
    suggestions: string[];
    /**
     * Spec 026: the host's enabled WhatsApp number and email, for a direct stay's hand-off, and
     * the urgent phone (falling back to the WhatsApp number) for the emergency card's call.
     */
    contact: { whatsapp: string | null; email: string | null; urgentPhone: string | null };
  };
  conversation: { status: "open" | "needs_host"; pending: boolean } | null;
  messages: GuestChatMessage[];
}

export interface PostChatMessageResponse {
  message: GuestChatMessage;
  pending: boolean;
}

export const NEEDS_HOST_REASONS = [
  "emergency",
  "malfunction",
  "complaint",
  "money",
  "reservation_change",
  "legal",
  "not_confident",
  "check_failed",
  "limit",
  // Feature 011: the month's AI replies are used up.
  "monthly_limit",
  "unavailable",
] as const;
export type NeedsHostReasonValue = (typeof NEEDS_HOST_REASONS)[number];
