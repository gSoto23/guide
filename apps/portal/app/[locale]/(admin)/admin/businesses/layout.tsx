import type { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import { BusinessesShell } from "@/components/admin/businesses-shell";

/** «Comercios y ofertas» (spec 027 US2): the list beside the selected business from 1024 px. */
export default async function BusinessesLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BusinessesShell locale={locale}>{children}</BusinessesShell>;
}
