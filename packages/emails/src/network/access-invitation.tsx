import { Button, Heading, Text } from "@react-email/components";
import { BRAND } from "../brand.js";
import { EmailLayout } from "../layout.js";
import type { EmailLocale } from "../locale.js";
import type { Rendered } from "../notice.js";
import { renderEmail } from "../render.js";

export type AccessEmailRole = "owner" | "cashier";

const copy = {
  es: {
    heading: (business: string) => `Ya puedes entrar al panel de ${business}`,
    role: { owner: "Dueño", cashier: "Caja" },
    before: "Te agregaron con el rol de ",
    after: ".",
    does: {
      owner: "Puedes ver todo el panel del comercio.",
      cashier: "Desde el panel puedes registrar las compras de los huéspedes.",
    },
    action: "Entrar al panel",
    signIn:
      "Entra con este mismo correo, con Google o con un código que te enviamos. No necesitas contraseña.",
    ignore: "Si no esperabas este correo, puedes ignorarlo.",
  },
  en: {
    heading: (business: string) => `You can now sign in to the ${business} panel`,
    role: { owner: "Owner", cashier: "Cashier" },
    before: "You were added with the ",
    after: " role.",
    does: {
      owner: "You can see the whole business panel.",
      cashier: "From the panel you can register guests' purchases.",
    },
    action: "Open the panel",
    signIn:
      "Sign in with this same email, with Google or with a code we send you. You don't need a password.",
    ignore: "If you weren't expecting this email, you can ignore it.",
  },
} as const;

/**
 * `network.access_invitation` (spec 045 FR-D01, FR-D02, the founder's design of 2026-12-28): staff
 * added this address to a business's panel. No token: the button is the panel's sign-in page, and
 * the access still follows the email match (spec 029). Sent to the added address only.
 */
export async function renderAccessInvitation(
  locale: EmailLocale,
  details: { businessName: string; role: AccessEmailRole; signInUrl: string },
): Promise<Rendered> {
  const t = copy[locale];
  const heading = t.heading(details.businessName);
  const element = (
    <EmailLayout locale={locale} preview={heading}>
      <Heading as="h1" style={{ fontSize: "20px" }}>
        {heading}
      </Heading>
      <Text>
        {t.before}
        <strong>{t.role[details.role]}</strong>
        {t.after} {t.does[details.role]}
      </Text>
      <Button
        href={details.signInUrl}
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
      <Text style={{ fontSize: "13px", color: BRAND.muted }}>{t.signIn}</Text>
      <Text style={{ fontSize: "13px", color: BRAND.muted }}>{t.ignore}</Text>
    </EmailLayout>
  );
  return { ...(await renderEmail(element)), subject: heading };
}
