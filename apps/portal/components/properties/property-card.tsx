import Link from "next/link";
import { useTranslations } from "next-intl";
import type { PlanProperty, PropertySummary } from "@guidesk/contracts";
import { house, Icon } from "@guidesk/ui";
import { guideUnfinished, type PhotoLoading } from "@/lib/property-grid";

/**
 * One house in the grid (spec 032a FR-010): cover, name, zone and the guide's state, «Guía
 * publicada» or «Guía al N %»; houses still to confirm or with missing facts say so. Those who
 * manage the account also see the house's plan as a pill (spec 034a FR-010).
 */
export function PropertyCard({
  locale,
  item,
  plan,
  photo = "later",
}: {
  locale: string;
  item: PropertySummary;
  plan?: PlanProperty["plan"];
  /** Whether the photo is on the page's first screen (spec 042 FR-013). */
  photo?: PhotoLoading;
}) {
  const t = useTranslations("properties");
  const plans = useTranslations("plan");
  const unfinished = guideUnfinished(item);
  return (
    <Link className="property-row property-card" href={`/${locale}/properties/${item.id}`}>
      {item.cover ? (
        <img
          className="property-thumb"
          src={item.cover.smallUrl ?? item.cover.url}
          alt=""
          width={640}
          height={360}
          loading={photo === "later" ? "lazy" : "eager"}
          fetchPriority={photo === "first" ? "high" : "auto"}
        />
      ) : (
        <span className="property-thumb property-thumb-empty" aria-hidden="true">
          <Icon data={house} size={28} />
        </span>
      )}
      <strong>{item.name}</strong>
      {item.zone ? <span className="muted">{item.zone}</span> : null}
      <span className="property-meta">
        <span className={`badge ${unfinished ? "badge-waiting" : "badge-success"}`}>
          {unfinished
            ? t("list.guide.progress", { score: item.guide?.completeness ?? 0 })
            : t("list.guide.published")}
        </span>
        {plan ? <span className="badge badge-neutral">{plans(`names.${plan}`)}</span> : null}
        {item.setupStatus === "ready" ? null : (
          <span className="badge">{t(`setupStatus.${item.setupStatus}`)}</span>
        )}
      </span>
      {item.setupStatus === "needs_details" && item.missingFacts.length > 0 ? (
        <span className="muted property-missing">
          {t("detail.missing", {
            facts: item.missingFacts.map((fact) => t(`factNames.${fact}`)).join(", "),
          })}
        </span>
      ) : null}
    </Link>
  );
}
