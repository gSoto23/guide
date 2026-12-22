"use client";

import { useTranslations } from "next-intl";
import { check, chevronDown, Icon } from "@guidesk/ui";
import { useProvider } from "./provider-context";

/**
 * The business in the top bar (spec 029 FR-001, FR-005): its name on one line and its category ·
 * zone below. Only a person with several businesses gets a button, with a chevron, that lists them
 * (spec 041 FR-019); sign-out lives in the account menu and the sidebar's foot.
 */
export function BusinessSwitcher() {
  const t = useTranslations("provider.shell");
  const { accesses, access, business, switchBusiness } = useProvider();
  const category = t(`categories.${business.category}`);
  const place = business.zoneName ? t("place", { category, zone: business.zoneName }) : category;
  const several = accesses.length > 1;
  const text = (
    <span className="provider-business-text">
      <span className="provider-business-name truncate-name">{business.name}</span>
      <span className="provider-business-place">{place}</span>
      {/* The name starts with the visible text (WCAG 2.5.3), then says what the button does. */}
      {several ? <span className="visually-hidden">{t("switchBusiness")}</span> : null}
    </span>
  );
  if (!several) return <div className="provider-business">{text}</div>;
  return (
    <div className="provider-business">
      <button
        type="button"
        className="provider-business-button"
        popoverTarget="provider-business-menu"
      >
        {text}
        <Icon data={chevronDown} size={20} />
      </button>
      <div id="provider-business-menu" popover="auto" className="more-menu provider-business-menu">
        <ul aria-label={t("switchBusiness")}>
          {accesses.map((item) => (
            <li key={item.businessId}>
              <button
                type="button"
                className="more-item"
                aria-current={item.businessId === access.businessId ? "true" : undefined}
                onClick={(event) => {
                  event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                  if (item.businessId !== access.businessId) switchBusiness(item.businessId);
                }}
              >
                {item.businessId === access.businessId ? <Icon data={check} size={18} /> : null}
                <span className="truncate-name">{item.businessName}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
