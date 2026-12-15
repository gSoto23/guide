import { useTranslations } from "next-intl";

/** What the marks on the bars mean (spec 036a FR-005), under the timeline and the month grid. */
export function CalendarLegend() {
  const t = useTranslations("calendar");
  const items: [string, string][] = [
    ["✓", t("markLink")],
    ["◷", t("legend.waiting")],
    ["+", t("legend.extras")],
    ["?", t("mayBeBlock")],
    ["✕", t("cancelled")],
  ];
  return (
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
  );
}
