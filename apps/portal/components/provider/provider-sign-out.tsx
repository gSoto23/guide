"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { loadAuthClient } from "@/lib/auth-client";
import { Avatar } from "../avatar";
import { useProvider } from "./provider-context";
import { useQueue } from "./queue-context";

/**
 * «Cerrar sesión» in the business panel (spec 041 FR-018): in the sidebar's foot from 1024 px and
 * in the account menu on a phone. When purchases still wait on the phone it says so first and
 * offers to send them (spec 029 US4).
 */
export function ProviderSignOut({ className }: { className: string }) {
  const common = useTranslations("common");
  const queueText = useTranslations("provider.queue");
  const router = useRouter();
  const { locale } = useProvider();
  const { waiting, sending, sendNow, clear } = useQueue();
  const [warning, setWarning] = useState(false);

  async function signOut() {
    await clear().catch(() => undefined);
    await (await loadAuthClient()).signOut();
    router.replace(`/${locale}/provider/sign-in`);
  }

  if (warning && waiting > 0) {
    return (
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
        <button type="button" className={className} onClick={() => void signOut()}>
          {queueText("signOutAnyway")}
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => (waiting > 0 ? setWarning(true) : void signOut())}
    >
      {common("signOut")}
    </button>
  );
}

/**
 * The person's initials at the end of the phone's top bar (spec 041 FR-018): they open who is
 * signed in, with which role, and «Cerrar sesión». From 1024 px the sidebar's foot shows the same.
 */
export function ProviderAccountMenu() {
  const t = useTranslations("provider.shell");
  const { person, access } = useProvider();
  return (
    <div className="provider-account">
      <button
        type="button"
        className="provider-account-button"
        popoverTarget="provider-account-menu"
        aria-label={t("account")}
      >
        <Avatar name={person.name} email={person.email} size={40} />
      </button>
      <div id="provider-account-menu" popover="auto" className="more-menu provider-account-menu">
        <p className="provider-menu-person">
          <span className="truncate-name">{person.name || person.email}</span>
          <span className="muted">{t(`roles.${access.role}`)}</span>
        </p>
        <ProviderSignOut className="more-item more-item-button" />
      </div>
    </div>
  );
}
