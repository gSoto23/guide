import { useTranslations } from "next-intl";
import { PlatformMark } from "@guidesk/ui";

/** A stay's channel in the portal's language: stays added by hand carry "Direct". */
export function channelName(t: ReturnType<typeof useTranslations>, channel: string): string {
  return channel === "Direct" ? t("direct") : channel;
}

/**
 * What the platforms' marks and the marks on the bars mean (spec 036a FR-005; spec 040 item 16),
 * under the timeline and the month grid. Vrbo, direct stays and every other channel share the
 * neutral mark, so they share one entry; the bars always carry the platform's name too.
 */
export function CalendarLegend() {
  const t = useTranslations("calendar");
  const platforms: [string, string][] = [
    ["Airbnb", "Airbnb"],
    ["Booking.com", "Booking.com"],
    ["", t("legend.others")],
  ];
  const items: [string, string][] = [
    ["✓", t("markLink")],
    ["◷", t("legend.waiting")],
    ["+", t("legend.extras")],
    ["?", t("mayBeBlock")],
    ["✕", t("cancelled")],
  ];
  return (
    <div className="calendar-legends">
      <ul className="calendar-legend" aria-label={t("legend.platforms")}>
        {platforms.map(([channel, label]) => (
          <li key={label}>
            <PlatformMark channel={channel} />
            {label}
          </li>
        ))}
      </ul>
      <ul className="calendar-legend" aria-label={t("legend.title")}>
        {items.map(([symbol, label]) => (
          <li key={label}>
            <span className="calendar-mark" aria-hidden="true">
              {symbol}
            </span>
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
