"use client";

import { useTranslations } from "next-intl";
import { loadAuthClient } from "@/lib/auth-client";
import { leaveSignedOut } from "@/lib/full-load";

/**
 * «Cerrar sesión» (spec 035 FR-019): in Seguridad and in the host and admin «Más» menus, and from
 * 1024 px in the sidebar's foot (spec 041 FR-017).
 */
export function SignOutButton({ locale, className }: { locale: string; className: string }) {
  const common = useTranslations("common");
  async function signOut() {
    await (await loadAuthClient()).signOut();
    leaveSignedOut(`/${locale}/sign-in`);
  }
  return (
    <button type="button" className={className} onClick={() => void signOut()}>
      {common("signOut")}
    </button>
  );
}
