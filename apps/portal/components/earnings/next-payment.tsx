import { useTranslations } from "next-intl";
import type { HostEarnings } from "@guidesk/contracts";
import { MIN_PAYOUT_CRC } from "@/lib/earnings";
import { formatColones, formatLongDay } from "@/lib/provider/format";

/**
 * Spec 035 FR-026 (R8): under the minimum, the built-up balance reads as one line, «₡2 200
 * acumulados · se paga al llegar a ₡5 000», over a bar towards the minimum; above it, the date.
 */
export function NextPayment({
  locale,
  next,
}: {
  locale: string;
  next: HostEarnings["tiles"]["next"];
}) {
  const t = useTranslations("earnings.tiles");
  const minimum = formatColones(locale, MIN_PAYOUT_CRC);
  if (!next) return <>{t("nextNone")}</>;
  if (!next.rollsOver) return <>{t("nextOn", { date: formatLongDay(locale, next.payoutOn) })}</>;
  return (
    <>
      {t("nextRolls", { minimum })}
      <progress
        className="earnings-progress"
        max={MIN_PAYOUT_CRC}
        value={Math.min(next.amountCrc, MIN_PAYOUT_CRC)}
        aria-label={t("progress", { minimum })}
      />
    </>
  );
}
