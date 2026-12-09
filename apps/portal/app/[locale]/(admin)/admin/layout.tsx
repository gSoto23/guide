import type { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import { AdminGate } from "@/components/admin/admin-gate";

/** The admin portal (spec 027 US1): staff only, behind the gate, inside the admin frame. */
export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AdminGate locale={locale}>{children}</AdminGate>;
}
