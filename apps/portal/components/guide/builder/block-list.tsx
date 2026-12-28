"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import type { GuideView, SectionView, SectionWriteResult } from "@guidesk/contracts";
import { Icon, sectionIconData } from "@guidesk/ui";
import { sectionTitle } from "@/lib/guide/labels";
import { formButtonClass } from "@/lib/guide/publish";
import { problemOf } from "@/lib/properties-api";
import { useOnline } from "@/lib/use-online";
import { inOrder, useSortable } from "@/lib/use-sortable";
import { useWorkspace } from "@/lib/use-workspace";

/** «Bienvenida y check-in»: always first, never moved, hidden or shared (spec 032b R3). */
export const FIXED_KIND = "arrival";

/**
 * The block's photo, else its first photo, as a small thumbnail (spec 032b R2): its smallest stored
 * size, 640 px on the long side.
 */
function thumbnailOf(section: SectionView): string | null {
  const media =
    section.cover ?? section.items.find((item) => item.kind === "image" && item.media)?.media;
  return media?.urls.small ?? media?.urls.large ?? null;
}

/**
 * The builder's block list (spec 032b FR-003, FR-004): «Bienvenida y check-in» first without a
 * handle, the others ordered by dragging or with the keyboard (feature 022), each with its
 * thumbnail, name and what it lacks, then «+ Agregar bloque».
 */
export function BlockList({
  locale,
  propertyId,
  view,
  openId,
  onChoose,
  onView,
}: {
  locale: string;
  propertyId: string;
  view: GuideView;
  openId: string | null;
  /** True when the builder opened the block in place, so the link must not navigate. */
  onChoose: (sectionId: string) => boolean;
  onView: (view: GuideView) => void;
}) {
  const t = useTranslations("guide");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const online = useOnline();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const base = `/${locale}/properties/${propertyId}/guide`;
  const fixed = view.sections.find((section) => section.kind === FIXED_KIND);
  const movable = useMemo(
    () => view.sections.filter((section) => section.kind !== FIXED_KIND),
    [view.sections],
  );
  const reorder = useCallback(
    async (order: string[]) => {
      if (!workspace) return;
      setError(null);
      try {
        onView(
          await workspace.api.put<GuideView>(`/properties/${propertyId}/guide/sections/order`, {
            sectionIds: fixed ? [fixed.id, ...order] : order,
          }),
        );
      } catch {
        setError(errors("internal_error"));
      }
    },
    [workspace, propertyId, fixed, onView, errors],
  );
  const messages = useMemo(
    () => ({
      movedTo: (position: number, total: number) => t("editor.movedTo", { position, total }),
      cancelled: t("editor.moveCancelled"),
    }),
    [t],
  );
  const sortable = useSortable({
    ids: movable.map((section) => section.id),
    disabled: !view.canEdit || !online,
    onMove: reorder,
    messages,
  });

  async function addBlock(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !name.trim()) return;
    setError(null);
    try {
      const result = await workspace.api.post<SectionWriteResult>(
        `/properties/${propertyId}/guide/sections`,
        { title: { [view.mainLanguage]: name.trim() } },
        { idempotent: true },
      );
      onView({ ...view, sections: [...view.sections, result.section] });
      setAdding(false);
      setName("");
      if (!onChoose(result.section.id)) router.push(`${base}/sections/${result.section.id}`);
    } catch (caught) {
      const code = problemOf(caught)?.code;
      setError(errors(code === "section_limit" ? "section_limit" : "internal_error"));
    }
  }

  const ordered = inOrder(movable, () => true, sortable.order);
  const canOrder = view.canEdit && ordered.length > 1;

  function row(section: SectionView, isFixed: boolean) {
    const name = sectionTitle(t, section, locale);
    const thumbnail = thumbnailOf(section);
    const missing = section.hidden
      ? 0
      : view.missingTopics.filter((topic) => topic.sectionKind === section.kind).length;
    const shared = view.sharedBlocks.find(
      (block) => block.sectionKind === section.kind && block.mode === "inherit",
    );
    const hints = [
      isFixed ? t("builder.fixed") : null,
      section.hidden ? t("builder.hidden") : null,
      missing > 0 ? t("builder.missing", { count: missing }) : null,
      section.status === "needs_review" ? t("builder.needsReview") : null,
      shared ? t("builder.shared", { count: shared.houses }) : null,
    ].filter(Boolean);
    const follow = (event: MouseEvent<HTMLAnchorElement>) => {
      if (onChoose(section.id)) event.preventDefault();
    };
    return (
      <li
        key={section.id}
        className={sortable.draggingId === section.id ? "block-row is-dragging" : "block-row"}
        {...(isFixed ? {} : { ref: sortable.itemRef(section.id) })}
      >
        {canOrder && !isFixed && (
          <button
            type="button"
            className="drag-handle"
            aria-label={t("editor.dragHandle", { name })}
            aria-describedby="block-drag-help"
            title={t("editor.dragHelp")}
            {...sortable.handleProps(section.id)}
          >
            <span aria-hidden="true">⠿</span>
          </button>
        )}
        <Link
          className="block-link"
          href={`${base}/sections/${section.id}`}
          onClick={follow}
          {...(section.id === openId ? { "aria-current": "true" as const } : {})}
        >
          <span className="block-thumb" aria-hidden="true">
            {thumbnail ? (
              // A signed URL that expires, shown as a plain image. Decorative and 48 px, so it
              // waits for the page's layout and never competes with its scripts (spec 042 FR-014).
              <img
                src={thumbnail}
                alt=""
                width={48}
                height={48}
                loading="lazy"
                decoding="async"
                fetchPriority="low"
              />
            ) : (
              <Icon data={sectionIconData(section.kind)} />
            )}
          </span>
          <span className="block-text">
            <strong>{name}</strong>
            {hints.length > 0 && <span className="block-hint">{hints.join(" · ")}</span>}
          </span>
        </Link>
      </li>
    );
  }

  return (
    <nav className="block-pane" aria-labelledby="blocks-title">
      <h2 id="blocks-title" className="block-pane-title">
        {t("builder.blocks")}
        {canOrder && <span className="muted"> · {t("builder.dragToOrder")}</span>}
      </h2>
      {canOrder && (
        <p id="block-drag-help" className="visually-hidden">
          {t("editor.dragHelp")}
        </p>
      )}
      <p className="visually-hidden" aria-live="polite">
        {sortable.announcement}
      </p>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      <ol className="block-list">
        {fixed && row(fixed, true)}
        {ordered.map((section) => row(section, false))}
      </ol>
      {view.canEdit &&
        (adding ? (
          <form onSubmit={addBlock} className="block-add-form">
            <label htmlFor="new-block-name">{t("builder.blockName")}</label>
            <input
              id="new-block-name"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <div className="actions">
              <button type="submit" className={formButtonClass(view)} disabled={!online}>
                {t("builder.create")}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setAdding(false)}
              >
                {t("builder.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="button button-quiet block-add"
            onClick={() => setAdding(true)}
          >
            {t("builder.addBlock")}
          </button>
        ))}
    </nav>
  );
}
