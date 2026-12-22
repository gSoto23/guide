import type { EmailLocale } from "../locale.js";
import { renderNotice, type Rendered } from "../notice.js";

/**
 * Spec 039 «Usuarios»: the master added this address as a Guidesk administrator. No token and no
 * link but the admin portal's address, since access still needs this verified email and a passkey.
 * Sent to the invited address only.
 */
export function renderStaffInvitation(
  locale: EmailLocale,
  details: { adminUrl: string },
): Promise<Rendered> {
  if (locale === "en") {
    return renderNotice(locale, {
      subject: "You were added as a Guidesk administrator",
      heading: "You were added as a Guidesk administrator",
      paragraphs: [
        `Sign in with this email at ${details.adminUrl}.`,
        "The invitation is valid for 7 days. If you weren't expecting it, you can ignore this email.",
      ],
      security: true,
    });
  }
  return renderNotice(locale, {
    subject: "Te agregaron como administrador de Guidesk",
    heading: "Te agregaron como administrador de Guidesk",
    paragraphs: [
      `Entra con este correo en ${details.adminUrl}.`,
      "La invitación vale 7 días. Si no la esperabas, puedes ignorar este correo.",
    ],
    security: true,
  });
}
