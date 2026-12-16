import Link from "next/link";
import { useTranslations } from "next-intl";
import type { GuideView, PropertyDetail } from "@guidesk/contracts";
import { topicName } from "@/lib/guide/labels";

/**
 * What a published guide still needs, in one notice (founder 2026-12-16): the topics it lacks, the
 * changes guests don't see yet, or both. A complete guide with nothing to publish has no notice.
 */
export function GuideNotice({
  locale,
  property,
  guide,
  canManage,
}: {
  locale: string;
  property: PropertyDetail;
  /** Null when its read failed: the score still says whether something is missing. */
  guide: GuideView | null;
  canManage: boolean;
}) {
  const t = useTranslations("properties.summary.notice");
  const g = useTranslations("guide");
  const state = property.guide;
  if (state?.status !== "published") return null;
  const topics = (guide?.missingTopics ?? [])
    .slice(0, 3)
    .map((topic) => topicName(g, topic.topicId));
  const incomplete = guide ? topics.length > 0 : state.completeness < 100;
  // Opening the guide is what brings this up to date, so the property read beside it can lag.
  const changes = (guide ?? state).hasUnpublishedChanges;
  if (!incomplete && !changes) return null;
  const lines = [
    topics.length > 0
      ? t("missing", {
          topics: new Intl.ListFormat(locale, { type: "conjunction" }).format(topics),
        })
      : null,
    changes ? t(incomplete ? "alsoChanges" : "changesBody") : null,
  ].filter(Boolean);
  return (
    <section className="guide-notice" aria-labelledby="guide-notice-title">
      <div>
        <h2 id="guide-notice-title">
          {incomplete ? t("incomplete", { percent: state.completeness }) : t("changes")}
        </h2>
        {lines.length > 0 ? <p>{lines.join(" ")}</p> : null}
      </div>
      <Link
        className={`button ${canManage ? "button-primary" : "button-secondary"}`}
        href={`/${locale}/properties/${property.id}/guide`}
      >
        {canManage ? t(incomplete ? "complete" : "publish") : g("review.open")}
      </Link>
    </section>
  );
}
