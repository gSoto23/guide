"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  GuideSharedBlock,
  GuideView,
  PropertyList,
  SectionView,
  SectionWriteResult,
  SharedBlockProperties,
} from "@guidesk/contracts";
import { formButtonClass } from "@/lib/guide/publish";
import { problemNumber, problemOf, problemString } from "@/lib/properties-api";
import { useWorkspace } from "@/lib/use-workspace";
import { FIXED_KIND } from "./block-list";

interface House {
  id: string;
  name: string;
}

/** The shared block this block shows, if any; a block is shared with one block of its kind. */
export function sharedBlockOf(view: GuideView, section: SectionView): GuideSharedBlock | null {
  if (section.kind === "custom") return null;
  return (
    view.sharedBlocks.find(
      (block) => block.sectionKind === section.kind && block.mode === "inherit",
    ) ?? null
  );
}

/**
 * «Compartir con otras propiedades» (spec 032b US3, FR-011 to FR-015): a standard block other than
 * «Bienvenida y check-in» is shared with chosen houses, or with all of them and new ones. A shared
 * block says how many houses show it, lets the host change the houses, or keep a copy only for
 * this house. Owners and admins only.
 */
export function SharedBlockControl({
  propertyId,
  view,
  section,
  onWrite,
  onReload,
}: {
  propertyId: string;
  view: GuideView;
  section: SectionView;
  onWrite: (result: SectionWriteResult) => void;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("guide.sharing");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const id = useId();
  const shared = sharedBlockOf(view, section);
  const copy = view.sharedBlocks.find(
    (block) => block.sectionKind === section.kind && block.mode === "override",
  );
  const [houses, setHouses] = useState<House[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set([propertyId]));
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!open || !workspace) return;
    let active = true;
    const load = async () => {
      // Every house of the account, a page at a time (FR-009).
      const active_: House[] = [];
      let cursor: string | null = null;
      do {
        const query = new URLSearchParams({ limit: "100" });
        if (cursor) query.set("cursor", cursor);
        const page: PropertyList = await workspace.api.get<PropertyList>(`/properties?${query}`);
        for (const item of page.items) {
          if (item.status === "active") active_.push({ id: item.id, name: item.name });
        }
        cursor = page.nextCursor;
      } while (cursor);
      if (shared) {
        const reach = await workspace.api.get<SharedBlockProperties>(
          `/shared-blocks/${shared.id}/properties`,
        );
        if (!active) return;
        setChosen(new Set([propertyId, ...reach.inherit.map((entry) => entry.propertyId)]));
        setAll(reach.allProperties);
      }
      if (active) setHouses(active_);
    };
    setLoadFailed(false);
    load().catch(() => active && setLoadFailed(true));
    return () => {
      active = false;
    };
  }, [open, workspace, shared, propertyId]);

  if (!workspace || !view.canEdit || section.kind === "custom" || section.kind === FIXED_KIND) {
    return null;
  }

  function toggle(houseId: string, on: boolean) {
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(houseId);
      else next.delete(houseId);
      return next;
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!workspace) return;
    setBusy(true);
    setError(null);
    // «Todas las casas, también las nuevas» ticks every house.
    const propertyIds = all && houses ? houses.map((house) => house.id) : [...chosen];
    try {
      if (shared) {
        await workspace.api.put(`/shared-blocks/${shared.id}/properties`, {
          propertyIds,
          allProperties: all,
        });
      } else {
        onWrite(
          await workspace.api.post<SectionWriteResult>(
            `/properties/${propertyId}/guide/sections/${section.id}/share`,
            { revision: section.revision, propertyIds, allProperties: all },
          ),
        );
      }
      setOpen(false);
      await onReload();
    } catch (caught) {
      const problem = problemOf(caught);
      const reason = problemString(problem, "reason");
      setError(
        problem?.code === "not_shareable" && reason === "locked_field"
          ? t("lockedField")
          : problem?.code === "shared_block_limit"
            ? t("limit", { limit: problemNumber(problem, "limit") ?? 50 })
            : problem?.code && errors.has(problem.code)
              ? errors(problem.code)
              : errors("internal_error"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function makeCopy() {
    if (!workspace || !shared) return;
    setBusy(true);
    setError(null);
    try {
      onWrite(
        await workspace.api.post<SectionWriteResult>(
          `/properties/${propertyId}/guide/shared-blocks/${shared.id}/override`,
        ),
      );
      await onReload();
    } catch {
      setError(errors("internal_error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shared-control">
      {shared ? (
        <p className="shared-line">
          <strong>{t("sharedWith", { count: shared.houses })}</strong>
        </p>
      ) : (
        <label className="switch-row">
          <input
            type="checkbox"
            role="switch"
            checked={open}
            aria-controls={open ? `${id}-houses` : undefined}
            onChange={(event) => setOpen(event.target.checked)}
          />
          {t("toggle")}
        </label>
      )}
      {copy && !shared && <p className="muted">{t("ownCopy", { name: copy.name })}</p>}
      {shared && !open && (
        <p className="actions">
          <button type="button" className="button button-secondary" onClick={() => setOpen(true)}>
            {t("chooseHouses")}
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => void makeCopy()}
          >
            {t("makeCopy")}
          </button>
        </p>
      )}
      {open && (
        <form id={`${id}-houses`} onSubmit={(event) => void save(event)}>
          <fieldset>
            <legend>{t("houses")}</legend>
            {houses === null ? (
              <p className="muted">{t("loading")}</p>
            ) : (
              houses.map((house) => (
                <label key={house.id} className="check-row">
                  <input
                    type="checkbox"
                    checked={all || chosen.has(house.id)}
                    disabled={all || house.id === propertyId}
                    onChange={(event) => toggle(house.id, event.target.checked)}
                  />
                  {house.id === propertyId ? t("thisHouse", { name: house.name }) : house.name}
                </label>
              ))
            )}
            <label className="check-row">
              <input
                type="checkbox"
                checked={all}
                onChange={(event) => setAll(event.target.checked)}
              />
              {t("allHouses")}
            </label>
          </fieldset>
          <p className="actions">
            <button type="submit" className={formButtonClass(view)} disabled={busy || !houses}>
              {shared ? t("saveHouses") : t("share")}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setOpen(false)}
            >
              {t("cancel")}
            </button>
          </p>
        </form>
      )}
      {(error || loadFailed) && (
        <p className="alert alert-error" role="alert">
          {error ?? errors("internal_error")}
        </p>
      )}
    </div>
  );
}
