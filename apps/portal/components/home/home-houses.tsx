import Link from "next/link";
import { useTranslations } from "next-intl";
import type { HomeSummary } from "@guidesk/contracts";
import { house as houseIcon, Icon } from "@guidesk/ui";
import { relativeDay, shortMonth, shortWeekday } from "@/lib/home";

type House = HomeSummary["houses"][number];

/**
 * «Tus casas» (spec 038 FR-018): six houses at most, in Propiedades' order, each with its photo (or
 * Propiedades' band without one), its guide's state, until when it is occupied or who comes next,
 * and the month's opens.
 */
export function HomeHouses({ locale, houses }: { locale: string; houses: House[] }) {
  const t = useTranslations("home");
  const stay = (item: House): string => {
    const day = item.occupiedUntil ?? item.nextArrival;
    if (!day) return t("houses.free");
    return t(item.occupiedUntil ? "houses.occupied" : "houses.next", {
      day: relativeDay(day, item.today),
      date: shortWeekday(locale, day),
    });
  };
  return (
    <section className="home-houses" aria-labelledby="home-houses">
      <div className="screen-card-head">
        <h2 id="home-houses">{t("houses.title")}</h2>
        <Link href={`/${locale}/properties`}>{t("houses.all")}</Link>
      </div>
      <ul className="home-house-grid">
        {houses.map((item) => {
          const complete = item.published && item.completeness === 100;
          return (
            <li key={item.propertyId}>
              <Link className="home-house" href={`/${locale}/properties/${item.propertyId}`}>
                {item.cover ? (
                  <img
                    className="home-house-photo"
                    src={item.cover.smallUrl ?? item.cover.url}
                    alt=""
                    width={640}
                    height={360}
                    loading="lazy"
                  />
                ) : (
                  <span className="home-house-photo property-thumb-empty" aria-hidden="true">
                    <Icon data={houseIcon} size={28} />
                  </span>
                )}
                <span className="home-house-text">
                  <span className="home-house-name">
                    <strong>{item.name}</strong>
                    <span className={`badge ${complete ? "badge-success" : "badge-waiting"}`}>
                      {complete
                        ? t("houses.complete")
                        : item.published
                          ? t("houses.progress", { score: item.completeness })
                          : t("houses.unpublished")}
                    </span>
                  </span>
                  <span className="home-task-detail home-house-facts">
                    <span>{stay(item)}</span>{" "}
                    <span>
                      {t("houses.opens", {
                        count: item.opensThisMonth,
                        month: shortMonth(locale, item.today),
                      })}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
