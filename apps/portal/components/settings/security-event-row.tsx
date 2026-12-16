"use client";

import { useTranslations } from "next-intl";
import type { SecurityEventView } from "@guidesk/contracts";
import { displayLocation } from "@/lib/location";
import { eventActor, eventName, outcomeName } from "@/lib/security-events";
import { SettingRow } from "./setting-rows";

/** One entry of the security log: what happened, then when, who, and from where. */
export function SecurityEventRow({
  locale,
  event,
  withActor,
}: {
  locale: string;
  event: SecurityEventView;
  withActor: boolean;
}) {
  const t = useTranslations("settings.log");
  const outcome = outcomeName(t, event.outcome);
  const details = [
    new Date(event.occurredAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }),
    withActor ? eventActor(t, event) : null,
    event.userAgentFamily,
    event.approxLocation ? displayLocation(event.approxLocation) : null,
  ];
  return (
    <SettingRow
      title={eventName(t, event.type)}
      value={details.filter(Boolean).join(" · ")}
      action={outcome ? <span className="badge badge-waiting">{outcome}</span> : null}
    />
  );
}
