"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { loadAuthClient } from "@/lib/auth-client";

/** «Cerrar sesión» (spec 035 FR-019): in Seguridad and in the host and admin «Más» menus. */
export function SignOutButton({
  locale,
  className,
  label,
}: {
  locale: string;
  className: string;
  /** Says why to sign out here; «Cerrar sesión» when left out. */
  label?: string;
}) {
  const common = useTranslations("common");
  const router = useRouter();
  async function signOut() {
    await (await loadAuthClient()).signOut();
    router.replace(`/${locale}/sign-in`);
  }
  return (
    <button type="button" className={className} onClick={() => void signOut()}>
      {label ?? common("signOut")}
    </button>
  );
}
