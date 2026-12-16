"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import type { PropertyDetail } from "@guidesk/contracts";
import { propertyTabHref } from "@/lib/property-tabs";

/** The guide counts as built from this completeness on (feature 022 clarification). */
const GUIDE_BUILT_AT = 80;

interface Step {
  key: "details" | "calendar" | "guide" | "publish";
  done: boolean;
  optional?: boolean;
  href: string;
  body: string;
}

/**
 * The property's setup steps as cards with their state (feature 022 FR-008, Enso R8): details,
 * calendar (optional), the guide, and publishing. The first step not done carries the main button;
 * once every step is done the card goes away. Once one is done, the list folds into «N de 4 listos»
 * with the next action beside it, and opens on request (spec 036a FR-029).
 */
export function SetupSteps({ locale, property }: { locale: string; property: PropertyDetail }) {
  const t = useTranslations("properties.steps");
  const listId = useId();
  const [open, setOpen] = useState(false);
  const guidePath = `/${locale}/properties/${property.id}/guide`;
  const completeness = property.guide?.completeness ?? 0;
  const published = property.guide?.status === "published";
  const steps: Step[] = [
    {
      key: "details",
      done: property.setupStatus === "ready",
      href: "#property-facts",
      body: t("detailsBody"),
    },
    {
      key: "calendar",
      done: property.calendarStatus !== "none",
      optional: true,
      href: `${propertyTabHref(locale, property.id, "stays")}#calendars-title`,
      body: t("calendarBody"),
    },
    {
      key: "guide",
      done: published || completeness >= GUIDE_BUILT_AT,
      href: guidePath,
      body: t("guideBody", { percent: completeness }),
    },
    { key: "publish", done: published, href: guidePath, body: t("publishBody") },
  ];
  if (steps.every((step) => step.done)) return null;
  const next =
    steps.find((step) => !step.done && !step.optional) ?? steps.find((step) => !step.done);
  const done = steps.filter((step) => step.done).length;
  const folded = done > 0;

  const link = (step: Step, primary: boolean) => {
    const className = primary ? "button button-primary" : "button-link";
    const action = t(`${step.key}Action`);
    return step.href.startsWith("#") ? (
      <a className={className} href={step.href}>
        {action}
      </a>
    ) : (
      <Link className={className} href={step.href}>
        {action}
      </Link>
    );
  };

  return (
    <section className="card setup-steps" aria-labelledby="setup-steps-title">
      <h2 id="setup-steps-title">{t("title")}</h2>
      {folded ? (
        <div className="setup-summary">
          <button
            type="button"
            className="setup-toggle"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
          >
            {t("progress", { done, total: steps.length })}
          </button>
          {next ? link(next, true) : null}
        </div>
      ) : null}
      <ol className="setup-step-list" id={listId} hidden={folded && !open}>
        {steps.map((step, index) => {
          const isNext = step === next;
          return (
            <li
              key={step.key}
              className={`setup-step${step.done ? " is-done" : ""}${isNext ? " is-next" : ""}`}
              aria-current={isNext ? "step" : undefined}
            >
              <span className="setup-step-mark" aria-hidden="true">
                {step.done ? "✓" : index + 1}
              </span>
              <div className="setup-step-body">
                <p>
                  <strong>{t(step.key)}</strong>{" "}
                  <span className={step.done ? "badge badge-success" : "badge"}>
                    {step.done ? t("done") : step.optional ? t("optional") : t("pending")}
                  </span>
                </p>
                <p className="muted">{step.body}</p>
                {!step.done ? link(step, isNext && !folded) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
