import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { AREA_NAMESPACES, pickMessages, type Area } from "@/lib/i18n/areas";

/** Sends the browser only this area's messages (spec 042 FR-005); it replaces the root's. */
export async function AreaMessages({ area, children }: { area: Area; children: ReactNode }) {
  const messages = pickMessages(await getMessages(), AREA_NAMESPACES[area]);
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
