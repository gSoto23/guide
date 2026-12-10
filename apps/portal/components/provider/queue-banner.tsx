"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQueue } from "./queue-context";

/**
 * «N compras por enviar» on every tab while purchases wait on the phone (spec 029 FR-025), with
 * «Enviar ahora» and a status region that says when one was sent.
 */
export function QueueBanner() {
  const t = useTranslations("provider.queue");
  const { waiting, sending, sent, sendNow } = useQueue();
  const [announce, setAnnounce] = useState("");
  const seen = useRef(sent);

  useEffect(() => {
    if (sent > seen.current) setAnnounce(t("sent"));
    seen.current = sent;
  }, [sent, t]);

  return (
    <>
      {waiting > 0 ? (
        <div className="alert alert-info provider-queue">
          <strong>{t("banner", { count: waiting })}</strong>
          <button
            type="button"
            className="button button-secondary"
            disabled={sending}
            onClick={() => void sendNow()}
          >
            {sending ? t("sending") : t("sendNow")}
          </button>
        </div>
      ) : null}
      <p className="visually-hidden" role="status">
        {announce}
      </p>
    </>
  );
}
