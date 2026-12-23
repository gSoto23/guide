import type { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import { AdminGate } from "@/components/admin/admin-gate";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { AreaMessages } from "@/components/area-messages";

/**
 * The admin portal (spec 027 US1): staff only, behind the gate, inside the admin frame. The app's
 * own confirmation is mounted here too (spec 035 R2), for the row menus' destructive actions.
 */
export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AreaMessages area="admin">
      <ConfirmProvider>
        <AdminGate locale={locale}>{children}</AdminGate>
      </ConfirmProvider>
    </AreaMessages>
  );
}
