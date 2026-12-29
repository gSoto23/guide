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
  /** The houses changed, by name; empty when only shared content changed. */
  houses: string[];
  securityLogUrl: string;
}

const COPY = {
  es: {
    subject: "Guidesk hizo cambios en tu cuenta",
    heading: "Guidesk hizo cambios en tu cuenta",
    body: (d: SupportChangesDetails) =>
      `El equipo de Guidesk entró a tu cuenta el ${d.date}, de ${d.start} a ${d.end}, para darte soporte. Motivo: «${d.reason}».`,
    changed: (houses: string[]) =>
      houses.length > 0
        ? `Cambió: ${new Intl.ListFormat("es", { type: "conjunction" }).format(houses)}.`
        : "Cambió contenido compartido de tu cuenta.",
    action: "Ver el historial de seguridad",
  },
  en: {
    subject: "Guidesk made changes to your account",
    heading: "Guidesk made changes to your account",
    body: (d: SupportChangesDetails) =>
      `The Guidesk team entered your account on ${d.date}, from ${d.start} to ${d.end}, to give you support. Reason: “${d.reason}”.`,
    changed: (houses: string[]) =>
      houses.length > 0
        ? `It changed: ${new Intl.ListFormat("en", { type: "conjunction" }).format(houses)}.`
        : "It changed shared content in your account.",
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
      <Text>{t.changed(details.houses)}</Text>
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
