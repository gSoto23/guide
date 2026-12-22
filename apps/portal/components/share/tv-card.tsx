"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { check, copy, Icon } from "@guidesk/ui";
import type { ShareTv, TvLinkCopy, TvPairingWindow } from "@guidesk/contracts";
import { wholeTimes } from "@guidesk/domain/time-text";
import { formatMoment } from "@/lib/plan";
import { useStepUp } from "@/lib/use-step-up";
import { useWorkspace } from "@/lib/use-workspace";
import { useConfirm } from "@/components/confirm-dialog";

/** A small drawing of the TV page, so the host sees what the guest will (drawing 6-televisor). */
function TvPreview({ propertyName }: { propertyName: string }) {
  const t = useTranslations("share.tv");
  return (
    <figure className="share-tv-preview" aria-label={t("previewAlt")}>
      <span className="share-tv-preview-logo" aria-hidden="true">
        guidesk
      </span>
      <span className="share-tv-preview-text" aria-hidden="true">
        <span className="share-tv-preview-name">{propertyName}</span>
        <span className="share-tv-preview-title">{t("previewScan")}</span>
      </span>
      <span className="share-tv-preview-qr" aria-hidden="true" />
    </figure>
  );
}

/**
 * «Pantalla del televisor» (spec 040 Part I, FR-I09): the house's TV link, which only a TV should
 * have. Copying, changing and letting another TV connect need a recent sign-in, like a stay link;
 * each connected screen shows when it connected and was last seen, and can be removed.
 */
export function TvCard({
  locale,
  propertyId,
  propertyName,
  tv,
  onChange,
}: {
  locale: string;
  propertyId: string;
  propertyName: string;
  tv: ShareTv;
  onChange: () => Promise<void>;
}) {
  const t = useTranslations("share.tv");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const workspace = useWorkspace();
  const { run, dialog } = useStepUp();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/properties/${propertyId}/share/tv`;
  const instant = (iso: string) => formatMoment(locale, iso);

  async function act<T>(action: () => Promise<T>): Promise<T | undefined> {
    setError(null);
    setNotice(null);
    try {
      return await action();
    } catch {
      setError(errors("internal_error"));
      return undefined;
    }
  }

  async function copyLink() {
    const result = await act(() => run(() => workspace!.api.post<TvLinkCopy>(`${base}/link`)));
    if (!result) return;
    setUrl(result.url);
    await navigator.clipboard?.writeText(result.url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
    await onChange();
  }

  async function replace() {
    const confirmed = await ask({ title: t("replaceConfirm"), action: t("replace"), danger: true });
    if (!confirmed) return;
    const result = await act(() =>
      run(() => workspace!.api.post<TvLinkCopy>(`${base}/link/replace`, { confirm: true })),
    );
    if (!result) return;
    setUrl(result.url);
    setNotice(t("replaced"));
    await onChange();
  }

  async function connect() {
    const result = await act(() =>
      run(() => workspace!.api.post<TvPairingWindow>(`${base}/pairing`)),
    );
    if (result) await onChange();
  }

  async function remove(screenId: string) {
    const confirmed = await ask({ title: t("removeConfirm"), action: t("remove"), danger: true });
    if (!confirmed) return;
    await act(() => workspace!.api.post(`${base}/screens/${screenId}/remove`));
    await onChange();
  }

  const full = tv.screens.length >= tv.limit;
  return (
    <div className="card share-tv">
      <h2>{t("title")}</h2>
      <p className="muted">{t("body")}</p>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      )}
      <div className="share-tv-layout">
        <TvPreview propertyName={propertyName} />
        <div className="share-tv-main">
          {url && (
            <p className="share-url">
              <code>{url.replace(/^https?:\/\//, "")}</code>
            </p>
          )}
          <div className="share-link-actions">
            <button
              type="button"
              className="button button-secondary"
              aria-label={copied ? undefined : t("copyLabel")}
              onClick={copyLink}
            >
              <Icon data={copied ? check : copy} />
              <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
            </button>
            {tv.hasLink && (
              <button
                type="button"
                className="button button-secondary"
                aria-label={t("replaceLabel")}
                onClick={replace}
              >
                {t("replace")}
              </button>
            )}
          </div>
          <ol className="share-tv-steps">
            <li>{t("stepOpen")}</li>
            <li>{t("stepFull")}</li>
          </ol>
          <p className="muted share-tv-image">{t("image")}</p>
          <p className="share-tv-warning">{t("warning")}</p>
        </div>
      </div>
      {tv.hasLink && tv.needsWindow && (
        <div className="share-tv-screens">
          <h3>{t("screens", { count: tv.screens.length, limit: tv.limit })}</h3>
          <ul className="list-plain">
            {tv.screens.map((screen) => {
              const kind = t(screen.kind === "page" ? "page" : "picture");
              const paired = instant(screen.pairedAt);
              return (
                <li key={screen.id} className="share-tv-screen">
                  <span>
                    <strong>{kind}</strong>
                    <span className="muted">
                      {t("paired", { date: paired })} ·{" "}
                      {t("lastSeen", { date: instant(screen.lastSeenAt) })}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={t("removeLabel", { kind, date: paired })}
                    onClick={() => remove(screen.id)}
                  >
                    {t("remove")}
                  </button>
                </li>
              );
            })}
          </ul>
          {full ? (
            <p className="muted">{t("full")}</p>
          ) : tv.pairingOpenUntil ? (
            <p className="alert alert-success" role="status">
              {t("open", {
                time: wholeTimes(
                  new Date(tv.pairingOpenUntil).toLocaleTimeString(locale, { timeStyle: "short" }),
                ),
              })}
            </p>
          ) : (
            <button type="button" className="button button-secondary" onClick={connect}>
              {t("connect")}
            </button>
          )}
        </div>
      )}
      {dialog}
    </div>
  );
}
