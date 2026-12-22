"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { check, Icon } from "@guidesk/ui";
import { loadAuthClient } from "@/lib/auth-client";
import { Avatar } from "../avatar";
import { useProvider } from "./provider-context";
import { useQueue } from "./queue-context";

/**
 * The business in the top bar (spec 029 FR-001, FR-005): its name on one line and its category ·
 * zone below, and on a phone the person's initials at the end (spec 039). It opens who is signed
 * in, a list of the person's businesses when there are several, and «Salir», which first warns
 * when purchases still wait on the phone (US4).
 */
export function BusinessSwitcher() {
  const t = useTranslations("provider.shell");
  const router = useRouter();
  const queueText = useTranslations("provider.queue");
  const { locale, accesses, access, business, person, switchBusiness } = useProvider();
  const { waiting, sending, sendNow, clear } = useQueue();
  const [warning, setWarning] = useState(false);
  const category = t(`categories.${business.category}`);
  const place = business.zoneName ? t("place", { category, zone: business.zoneName }) : category;

  async function signOut() {
    await clear().catch(() => undefined);
    await (await loadAuthClient()).signOut();
    router.replace(`/${locale}/provider/sign-in`);
  }

  return (
    <div className="provider-business">
      <button
        type="button"
        className="provider-business-button"
        popoverTarget="provider-business-menu"
      >
        <span className="provider-business-text">
          <span className="provider-business-name truncate-name">{business.name}</span>
          <span className="provider-business-place">{place}</span>
          {/* The name starts with the visible text (WCAG 2.5.3), then says what the button does. */}
          <span className="visually-hidden">{t("switchBusiness")}</span>
        </span>
        <Avatar name={person.name} email={person.email} size={40} />
      </button>
      <div id="provider-business-menu" popover="auto" className="more-menu provider-business-menu">
        <p className="provider-menu-person">
          <span className="truncate-name">{person.name || person.email}</span>
          <span className="muted">{t(`roles.${access.role}`)}</span>
        </p>
        {accesses.length > 1 ? (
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
        ) : null}
        {warning && waiting > 0 ? (
          <div className="provider-signout-warning" role="alert">
            <p>
              <strong>{queueText("signOutTitle")}</strong>
            </p>
            <p>{queueText("signOutBody")}</p>
            <button
              type="button"
              className="button button-primary"
              disabled={sending}
              onClick={() => void sendNow()}
            >
              {sending ? queueText("sending") : queueText("sendNow")}
            </button>
            <button type="button" className="more-item" onClick={() => void signOut()}>
              {queueText("signOutAnyway")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="more-item"
            onClick={() => (waiting > 0 ? setWarning(true) : void signOut())}
          >
            {t("signOut")}
          </button>
        )}
      </div>
    </div>
  );
}
