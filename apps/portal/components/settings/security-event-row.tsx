"use client";

import { useTranslations } from "next-intl";
import type { SecurityEventView } from "@guidesk/contracts";
import { labelParts } from "@guidesk/domain";
import { useDeviceName } from "@/lib/device-name";
import { displayLocation } from "@/lib/location";
import { eventActor, eventName, outcomeName, recentMoment } from "@/lib/security-events";
import { SettingRow } from "./setting-rows";

/**
 * One entry of the security log: what happened, then when, who, and from where. In Seguridad
 * (`short`) equal entries in a row are one, with how many times, and the day is short; the log itself
 * keeps every one, with its full date.
 */
export function SecurityEventRow({
  locale,
  event,
  count = 1,
  orMore = false,
  short = false,
  you,
  withActor,
}: {
  locale: string;
  event: SecurityEventView;
  count?: number;
  orMore?: boolean;
  short?: boolean;
  /** The reader's email, whose own events say «Tú». */
  you?: string;
  withActor: boolean;
}) {
  const t = useTranslations("settings.log");
  const nameOf = useDeviceName();
  const outcome = outcomeName(t, event.outcome);
  const details = [
    short
      ? recentMoment(locale, event.occurredAt)
      : new Date(event.occurredAt).toLocaleString(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }),
    count > 1 ? t(orMore ? "timesOrMore" : "times", { count }) : null,
    withActor ? (you && event.actor?.email === you ? t("you") : eventActor(t, event)) : null,
    event.userAgentFamily ? nameOf(labelParts(event.userAgentFamily)) : null,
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
