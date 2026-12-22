import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { AreaMessages } from "@/components/area-messages";
import { routing } from "@/i18n/routing";
import "../globals.css";

// Portal screens are never indexed; the public pages (feature 014) opt in with their own metadata.
export const metadata: Metadata = {
  title: "Guidesk",
  robots: { index: false, follow: false },
};

// Light theme only (feature 024): one theme color, and forced dark themes leave the pages alone.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "only light",
  themeColor: "#f2f2f7",
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  // Reading the request makes every page render per request, so Next.js can add the CSP nonce
  // from proxy.ts to its scripts (SEC-11, T103).
  await headers();

  return (
    <html lang={locale}>
      <body>
        <AreaMessages area="public">{children}</AreaMessages>
      </body>
    </html>
  );
}
