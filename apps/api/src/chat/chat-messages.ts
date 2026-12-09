import type { ChatSectionRef, GuestChatMessage } from "@guidesk/contracts";

/** A stored chat message as the guest routes read it (data model §1). */
export interface StoredChatMessage {
  id: string;
  seq: number;
  author: "guest" | "assistant";
  kind: "text" | "holding" | "emergency" | "pointer" | "greeting" | "pause";
  body: string;
  payload: Record<string, unknown> | null;
  createdAt: Date;
}

function payloadSections(payload: Record<string, unknown> | null): ChatSectionRef[] {
  const sections = payload?.sections;
  if (!Array.isArray(sections)) return [];
  return sections.filter(
    (section): section is ChatSectionRef =>
      typeof section === "object" &&
      section !== null &&
      typeof (section as ChatSectionRef).id === "string" &&
      typeof (section as ChatSectionRef).title === "string",
  );
}

export function toGuestMessage(row: StoredChatMessage): GuestChatMessage {
  const message: GuestChatMessage = {
    seq: row.seq,
    author: row.author,
    kind: row.kind,
    body: row.body,
    sections: payloadSections(row.payload),
    createdAt: row.createdAt.toISOString(),
  };
  if (row.kind === "emergency") {
    const emergency = (row.payload?.emergency ?? {}) as { number?: unknown; text?: unknown };
    message.emergency = {
      number: typeof emergency.number === "string" ? emergency.number : null,
      text: typeof emergency.text === "string" ? emergency.text : null,
    };
  }
  return message;
}
