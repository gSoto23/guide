"use client";

import { useTranslations } from "next-intl";
import { formatShortDay } from "@/lib/provider/format";
import { useProvider } from "./provider-context";

/**
 * FR-037: «¿Una compra mal registrada? Avísale a Guidesk» opens the business's own mail app to
 * Guidesk's contact address with the purchase's code and date in the subject; Guidesk stores
 * nothing from it. Callers show `reportFallback` when no contact address is configured.
 */
export function ReportLink({
  code,
  deviceTime,
  contactEmail,
  label,
}: {
  code: string;
  deviceTime: string;
  contactEmail: string;
  /** A shorter text where the row already names the purchase (the statement table). */
  label?: string;
}) {
  const t = useTranslations("provider.purchases");
  const { locale, business } = useProvider();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: business.timeZone }).format(
    new Date(deviceTime),
  );
  const subject = t("reportSubject", { code, date: formatShortDay(locale, day) });
  return (
    <a
      className="provider-report"
      href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}`}
    >
      {label ?? t("report")}
    </a>
  );
}
