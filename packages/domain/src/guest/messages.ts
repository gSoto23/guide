/**
 * Plain-text messages the host pastes into the OTA thread (feature 004 FR-038 to FR-040, research
 * R14). They carry the essentials so the guide stays optional (PC-01, PC-02), never ask guests to
 * book or pay outside the platform (PC-06), and carry no guest data except the guest's name in
 * the stay message's greeting when the host saved one (feature 018 FR-021): the host sends it in
 * the booking's own thread. The guest guide itself never shows the name (feature 004 FR-028).
 */
export type MessageLanguage = "es" | "en";

export interface TemplateInput {
  propertyName: string;
  propertyLink: string;
}

/**
 * Spec 040 FR-H11: the name of Airbnb's «Confirmation code» detail, as the message carries it right
 * after `?r=`. The host replaces it with the detail from Airbnb's menu, which puts the booking's
 * code (HM + 8) in the link of every message it sends.
 */
export const AIRBNB_CODE_FIELD: Record<MessageLanguage, string> = {
  es: "Código de confirmación",
  en: "Confirmation code",
};

/** The house link as the Airbnb message carries it, ending in Airbnb's code detail. */
function reservationLink(language: MessageLanguage, propertyLink: string): string {
  return `${propertyLink}?r=${AIRBNB_CODE_FIELD[language]}`;
}

const TEMPLATE: Record<MessageLanguage, (input: TemplateInput) => string> = {
  es: ({ propertyName, propertyLink }) =>
    [
      `¡Hola! Gracias por reservar ${propertyName}.`,
      `Esta es tu guía, con la llegada, el Wi-Fi y todo lo de la casa: ${reservationLink("es", propertyLink)}`,
      "Se abre en el navegador, sin descargar nada.",
    ].join("\n\n"),
  en: ({ propertyName, propertyLink }) =>
    [
      `Hi! Thanks for booking ${propertyName}.`,
      `Here is your guide, with arrival, Wi-Fi and everything about the house: ${reservationLink("en", propertyLink)}`,
      "It opens in your browser, with nothing to download.",
    ].join("\n\n"),
};

/**
 * Spec 040 FR-H11: Airbnb's automated message, the same for every booking: the house link with the
 * booking's code opens that stay's guide.
 */
export function scheduledMessageTemplate(language: MessageLanguage, input: TemplateInput): string {
  return TEMPLATE[language](input);
}

export interface StayMessageInput {
  propertyName: string;
  stayLink: string;
  checkInDate: string;
  checkoutDate: string;
  checkInTime: string | null;
  checkoutTime: string | null;
  address: string | null;
  /** The published Arrival section as plain text, locked fields already resolved or labeled. */
  arrival: string | null;
  /** The published Wi-Fi section as plain text, locked fields already resolved or labeled. */
  wifi: string | null;
  confirmationCode: string | null;
  /** Feature 018: the guest's name the host saved on the stay, for the greeting. */
  guestName?: string | null;
}

function formatDate(date: string, language: MessageLanguage): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(language === "es" ? "es-CR" : "en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}

/**
 * How a locked field reads in a message without values (FR-040): the guide's own «••••» and where
 * to see it, so the host's sentence still reads («El código es •••• (está en tu enlace de
 * estadía).») whatever the field. Its label in place of the value read as the code itself
 * (spec 041 FR-022).
 */
export function lockedFieldPlaceholder(language: MessageLanguage): string {
  return language === "es" ? "•••• (está en tu enlace de estadía)" : "•••• (in your stay link)";
}

/** The ready-to-paste message for one stay (FR-039). */
export function stayMessage(language: MessageLanguage, input: StayMessageInput): string {
  const es = language === "es";
  const checkIn = `${formatDate(input.checkInDate, language)}${input.checkInTime ? `, ${input.checkInTime}` : ""}`;
  const checkout = `${formatDate(input.checkoutDate, language)}${input.checkoutTime ? `, ${input.checkoutTime}` : ""}`;
  const name = input.guestName?.trim();
  const parts: string[] = [
    es
      ? `¡Hola${name ? `, ${name}` : ""}! Todo listo para tu estadía en ${input.propertyName}.`
      : `Hi${name ? ` ${name}` : ""}! Everything is ready for your stay at ${input.propertyName}.`,
    es ? `Llegada: ${checkIn}\nSalida: ${checkout}` : `Check-in: ${checkIn}\nCheckout: ${checkout}`,
  ];
  if (input.address) parts.push(es ? `Dirección: ${input.address}` : `Address: ${input.address}`);
  if (input.arrival) parts.push(`${es ? "Cómo llegar y entrar" : "Getting in"}:\n${input.arrival}`);
  if (input.wifi) parts.push(`Wi-Fi:\n${input.wifi}`);
  parts.push(
    es
      ? `Tu guía de la casa, con los códigos de acceso durante tu estadía: ${input.stayLink}`
      : `Your house guide, with the access codes during your stay: ${input.stayLink}`,
  );
  if (input.confirmationCode) {
    parts.push(
      es
        ? `Código de confirmación para ver los códigos: ${input.confirmationCode}`
        : `Confirmation code to show the access codes: ${input.confirmationCode}`,
    );
  }
  parts.push(
    es
      ? "Usar la guía es opcional: todo lo esencial está en este mensaje. Escríbenos aquí si necesitas algo."
      : "Using the guide is optional: everything essential is in this message. Message us here if you need anything.",
  );
  return parts.join("\n\n");
}

interface TextNode {
  type: string;
  text?: string;
  attrs?: { fieldId?: string; start?: number };
  content?: TextNode[];
}

/**
 * A guide document as plain text for a message (FR-039): paragraphs and headings on their own
 * lines, list items with bullets or numbers, and each locked field as `field(id)` returns it.
 */
export function documentText(doc: unknown, field: (fieldId: string) => string): string {
  const root = doc as TextNode | null;
  if (!root || root.type !== "doc") return "";
  const inline = (nodes: TextNode[] | undefined): string =>
    (nodes ?? [])
      .map((node) => {
        if (node.type === "text") return node.text ?? "";
        if (node.type === "hardBreak") return "\n";
        if (node.type === "lockedField" && node.attrs?.fieldId) return field(node.attrs.fieldId);
        return "";
      })
      .join("");
  const blocks = (nodes: TextNode[] | undefined, depth: number): string[] =>
    (nodes ?? []).flatMap((node) => {
      if (node.type === "paragraph" || node.type === "heading") {
        const text = inline(node.content).trim();
        return text ? [text] : [];
      }
      if (node.type === "bulletList" || node.type === "orderedList") {
        const start = node.attrs?.start ?? 1;
        return (node.content ?? []).flatMap((item, index) => {
          const marker = node.type === "bulletList" ? "•" : `${start + index}.`;
          const [first = "", ...rest] = blocks(item.content, depth + 1);
          return [`${"  ".repeat(depth)}${marker} ${first}`, ...rest];
        });
      }
      return [];
    });
  return blocks(root.content, 0).join("\n");
}
