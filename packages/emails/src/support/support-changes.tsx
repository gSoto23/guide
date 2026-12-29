import { Button, Heading, Text } from "@react-email/components";
import { BRAND } from "../brand.js";
import { EmailLayout } from "../layout.js";
import type { EmailLocale } from "../locale.js";
import type { Rendered } from "../notice.js";
import { renderEmail } from "../render.js";

/**
 * Spec 046 FR-C23, FR-C24: Guidesk support changed something in the account. To the workspace's
 * owners, once per access, in their language. It names Guidesk and never the staff member; the
 * reason is plain text (React escapes it). Dates and times come formatted for the reader.
 */
export interface SupportChangesDetails {
  /** «28 de diciembre de 2026». */
  date: string;
  /** «2:10 p. m.». */
  start: string;
  end: string;
  reason: string;
  /** The houses changed, by name (an extra always belongs to a house). */
  houses: string[];
  /** Shared blocks, which belong to no house, changed. */
  shared: boolean;
  securityLogUrl: string;
}

/** The sentences about what changed: the houses, then the shared blocks. */
function changes(
  locale: EmailLocale,
  details: SupportChangesDetails,
  copy: { houses: string; shared: string },
): string {
  const list = new Intl.ListFormat(locale, { type: "conjunction" }).format(details.houses);
  return [
    details.houses.length > 0 ? copy.houses.replace("{houses}", list) : null,
    details.shared ? copy.shared : null,
  ]
    .filter(Boolean)
    .join(" ");
}

const COPY = {
  es: {
    subject: "Guidesk hizo cambios en tu cuenta",
    heading: "Guidesk hizo cambios en tu cuenta",
    body: (d: SupportChangesDetails) =>
      `El equipo de Guidesk entró a tu cuenta el ${d.date}, de ${d.start} a ${d.end}, para darte soporte. Motivo: «${d.reason}».`,
    changes: {
      houses: "Casas con cambios: {houses}.",
      shared: "Cambios en los bloques compartidos.",
    },
    action: "Ver el historial de seguridad",
  },
  en: {
    subject: "Guidesk made changes to your account",
    heading: "Guidesk made changes to your account",
    body: (d: SupportChangesDetails) =>
      `The Guidesk team entered your account on ${d.date}, from ${d.start} to ${d.end}, to give you support. Reason: “${d.reason}”.`,
    changes: {
      houses: "Houses with changes: {houses}.",
      shared: "Changes in the shared blocks.",
    },
    action: "See the security log",
  },
} as const;

/** `support.changes`. */
export async function renderSupportChanges(
  locale: EmailLocale,
  details: SupportChangesDetails,
): Promise<Rendered> {
  const t = COPY[locale];
  const element = (
    <EmailLayout locale={locale} preview={t.heading} security={true}>
      <Heading as="h1" style={{ fontSize: "20px" }}>
        {t.heading}
      </Heading>
      <Text>{t.body(details)}</Text>
      <Text>{changes(locale, details, t.changes)}</Text>
      <Button
        href={details.securityLogUrl}
        style={{
          backgroundColor: BRAND.primary,
          color: "#ffffff",
          padding: "12px 20px",
          borderRadius: "8px",
          fontWeight: 600,
        }}
      >
        {t.action}
      </Button>
    </EmailLayout>
  );
  return { ...(await renderEmail(element)), subject: t.subject };
}
