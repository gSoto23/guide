"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { GuideView } from "@guidesk/contracts";
import { useWorkspace } from "@/lib/use-workspace";
import { useConfirm } from "@/components/confirm-dialog";

/**
 * «Más» in the builder's header (spec 032b US5): Versiones, Traducciones, Datos protegidos and,
 * for owners and admins of a published guide, Despublicar. A disclosure: Escape or a click outside
 * closes it and the focus goes back to its button.
 */
export function MoreMenu({
  locale,
  propertyId,
  view,
  onUnpublished,
}: {
  locale: string;
  propertyId: string;
  view: GuideView;
  onUnpublished: () => Promise<void>;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const ask = useConfirm();
  const workspace = useWorkspace();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (focus: boolean) => {
      setOpen(false);
      if (focus) button.current?.focus();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const click = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("click", click);
    };
  }, [open]);

  async function unpublish() {
    if (!workspace) return;
    const confirmed = await ask({
      title: t("publish.unpublishConfirm"),
      action: t("builder.unpublish"),
      danger: true,
    });
    if (!confirmed) return;
    setOpen(false);
    setError(null);
    try {
      await workspace.api.post(`/properties/${propertyId}/guide/unpublish`);
      await onUnpublished();
    } catch {
      setError(errors("internal_error"));
    }
  }

  const base = `/${locale}/properties/${propertyId}/guide`;
  return (
    <div className="guide-more">
      <button
        ref={button}
        type="button"
        className="button button-secondary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        {t("builder.more")}
      </button>
      <div ref={panel} id={id} className="guide-more-panel" hidden={!open}>
        <ul>
          <li>
            <Link href={`${base}/versions`}>{t("publish.versions")}</Link>
          </li>
          {view.languages.length > 1 && (
            <li>
              <Link href={`${base}/translations`}>{t("translations.link")}</Link>
            </li>
          )}
          <li>
            <Link href={`${base}/locked-fields`}>
              {t("builder.lockedFields", { count: view.lockedFields.length })}
            </Link>
          </li>
          {view.canEdit && view.status === "published" && (
            <li>
              <button type="button" className="button-link" onClick={() => void unpublish()}>
                {t("builder.unpublish")}
              </button>
            </li>
          )}
        </ul>
      </div>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
