"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { SouvenirList, SouvenirShop, SouvenirView } from "@guidesk/contracts";
import { formatColones } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { focusSoon } from "@/lib/admin/focus";
import { uploadNetworkImage } from "@/lib/admin/network-image";
import { Modal } from "../modal";
import {
  souvenirBody,
  souvenirGroups,
  souvenirForm,
  souvenirFormErrors,
  type SouvenirErrors,
  type SouvenirField,
  type SouvenirFormState,
} from "@/lib/admin/souvenirs";
import { useSubmissionKey } from "@/lib/admin/submission-key";
import { problemOf } from "@/lib/properties-api";
import { Icon, plus } from "@guidesk/ui";
import { PageHeader } from "../shell/page-header";
import { useAdminAccessCheck, useAdminWrite } from "./admin-actions";
import { AdminFilters } from "./admin-filters";

/** «Nuevo souvenir», or «Agregar a esta tienda» with its shop chosen, or a souvenir to edit. */
type Editing = { kind: "new"; shopId?: string } | { kind: "edit"; souvenir: SouvenirView };
type StateFilter = "all" | "active" | "paused";
const STATE_FILTERS: readonly StateFilter[] = ["all", "active", "paused"];

/** The souvenir form, as an inline dialog (spec 027 US5, FR-028). */
function SouvenirForm({
  editing,
  shops,
  onSaved,
  onCancel,
  onConflict,
}: {
  editing: Editing;
  shops: SouvenirShop[];
  onSaved: (message: string) => void;
  onCancel: () => void;
  onConflict: () => void;
}) {
  const t = useTranslations("admin.souvenirs");
  const photos = useTranslations("admin.businesses.photos");
  const errorsT = useTranslations("errors");
  const write = useAdminWrite();
  const submission = useSubmissionKey();
  const id = useId();
  const current = editing.kind === "edit" ? editing.souvenir : null;
  const [form, setForm] = useState<SouvenirFormState>(() =>
    souvenirForm(current, (editing.kind === "new" ? editing.shopId : null) ?? shops[0]?.id ?? ""),
  );
  const [errors, setErrors] = useState<SouvenirErrors>({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Photos uploaded in this form and not saved yet: removed when replaced or cancelled. */
  const unsaved = useRef(new Set<string>());

  function discard(imageId: string | null) {
    if (!imageId || !unsaved.current.delete(imageId)) return;
    void apiFetch(`/api/v1/admin/images/${imageId}`, { method: "DELETE" }).catch(() => undefined);
  }

  /** «Cancelar» and Escape: a photo uploaded in this form and not saved is removed. */
  function cancel() {
    discard(form.imageId);
    onCancel();
  }

  // A souvenir keeps its shop after the shop leaves the list; it shows with the shop's status.
  const options =
    current && !shops.some((shop) => shop.id === current.shop.id)
      ? [...shops, { id: current.shop.id, name: t("shopOut", { name: current.shop.name }) }]
      : shops;

  function set<K extends keyof SouvenirFormState>(key: K, value: SouvenirFormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  const errorText = (code: string | undefined) =>
    code && errorsT.has(code) ? errorsT(code) : errorsT("internal_error");

  async function upload(file: File) {
    setUploading(true);
    setMessage(null);
    try {
      const result = await write(() => uploadNetworkImage(file));
      if (!result) return;
      if (result.ok) {
        discard(form.imageId);
        unsaved.current.add(result.image.id);
        setForm((previous) => ({
          ...previous,
          imageId: result.image.id,
          imageUrl: result.image.url,
        }));
      } else {
        setMessage(
          result.reason === "rejected"
            ? photos("rejected", {
                reason: photos.has(`reasons.${result.rejectReason}`)
                  ? photos(`reasons.${result.rejectReason}`)
                  : photos("reasons.unreadable"),
              })
            : photos(result.reason),
        );
      }
    } catch (caught) {
      const code = problemOf(caught)?.code;
      setMessage(code === "too_many_images" ? photos("tooMany") : errorText(code));
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = souvenirFormErrors(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setMessage(t("fixErrors"));
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const body = souvenirBody(form);
      const saved = await write(() =>
        current
          ? apiFetch<SouvenirView>(`/api/v1/admin/souvenirs/${current.id}`, {
              method: "PUT",
              body: { ...body, revision: current.revision },
            })
          : // A retry of the same new souvenir reuses its key, so it is made once.
            apiFetch<SouvenirView>("/api/v1/admin/souvenirs", {
              method: "POST",
              body,
              headers: submission.headersFor(body),
            }),
      );
      if (!saved) return;
      submission.reset();
      unsaved.current.clear();
      onSaved(current ? t("saved", { name: body.name }) : t("created", { name: body.name }));
    } catch (caught) {
      const problem = problemOf(caught);
      if (problem?.code === "version_conflict") {
        discard(form.imageId);
        onConflict();
      } else if (problem?.code === "shop_out") {
        setMessage(t("shopOutActive"));
      } else if (problem?.fields) {
        const fields = problem.fields as Record<string, string[]>;
        const next: SouvenirErrors = {};
        for (const key of ["shopId", "name", "points", "costCrc", "imageId"] as const) {
          if (fields[key]) next[key] = fields[key];
        }
        setErrors(next);
        setMessage(t("fixErrors"));
      } else {
        setMessage(errorText(problem?.code));
      }
    } finally {
      setBusy(false);
    }
  }

  const ruleText = (field: SouvenirField, rule: string) =>
    t.has(`rules.${rule}`) ? t(`rules.${rule}`) : t(`rules.${field}`);
  const fieldError = (field: SouvenirField) => {
    const rules = errors[field];
    return rules?.length ? (
      <span className="field-error" id={`${id}-${field}-error`}>
        {rules.map((rule) => ruleText(field, rule)).join(" ")}
      </span>
    ) : null;
  };
  const described = (field: SouvenirField) =>
    errors[field]?.length
      ? { "aria-invalid": true as const, "aria-describedby": `${id}-${field}-error` }
      : {};

  return (
    <Modal titleId={`${id}-title`} onClose={cancel}>
      <h2 id={`${id}-title`} tabIndex={-1}>
        {current ? t("editTitle", { name: current.name }) : t("newTitle")}
      </h2>
      {shops.length === 0 && !current ? <p className="alert alert-info">{t("noShops")}</p> : null}
      <form className="offer-form" onSubmit={(event) => void submit(event)} noValidate>
        <label>
          {t("fields.shop")}
          <select
            value={form.shopId}
            onChange={(event) => set("shopId", event.target.value)}
            {...described("shopId")}
          >
            {options.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
          {fieldError("shopId")}
        </label>
        <label>
          {t("fields.name")}
          <input
            maxLength={80}
            value={form.name}
            onChange={(event) => set("name", event.target.value)}
            {...described("name")}
          />
          {fieldError("name")}
        </label>
        <div className="field-row">
          <label>
            {t("fields.points")}
            <input
              inputMode="numeric"
              autoComplete="off"
              value={form.points}
              onChange={(event) => set("points", event.target.value)}
              {...described("points")}
            />
            {fieldError("points")}
          </label>
          <label>
            {t("fields.cost")}
            <span className="input-suffix">
              <span aria-hidden="true">₡</span>
              <input
                inputMode="numeric"
                autoComplete="off"
                value={form.costCrc}
                onChange={(event) => set("costCrc", event.target.value)}
                {...described("costCrc")}
              />
            </span>
            {fieldError("costCrc")}
          </label>
        </div>
        <fieldset>
          <legend>{t("fields.photo")}</legend>
          {form.imageUrl ? (
            // Signed URL of the cleaned file.
            <img className="souvenir-thumb souvenir-thumb-large" src={form.imageUrl} alt="" />
          ) : (
            <p className="muted">{t("noPhoto")}</p>
          )}
          <label className="button button-secondary file-button">
            {uploading ? photos("uploading") : form.imageId ? t("changePhoto") : t("addPhoto")}
            <input
              className="visually-hidden"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              disabled={uploading || busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
          {fieldError("imageId")}
        </fieldset>
        <fieldset>
          <legend>{t("fields.status")}</legend>
          <label className="checkbox">
            <input
              type="radio"
              name={`${id}-active`}
              checked={form.active}
              onChange={() => set("active", true)}
            />
            {t("statuses.active")}
          </label>
          <label className="checkbox">
            <input
              type="radio"
              name={`${id}-active`}
              checked={!form.active}
              onChange={() => set("active", false)}
            />
            {t("statuses.paused")}
          </label>
        </fieldset>
        <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
          {message}
        </p>
        <div className="actions">
          <button type="submit" className="button" disabled={busy || uploading}>
            {busy ? t("saving") : current ? t("save") : t("create")}
          </button>
          <button type="button" className="button button-secondary" onClick={cancel}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * «Souvenirs» (spec 027 US5, screen A3, C20; spec 039 drawing 04): the catalog by shop, each
 * souvenir a card with its photo, points, what Guidesk pays and its state, filtered by state and
 * shop. A card opens the souvenir's form; «Agregar a esta tienda» opens a new one in that shop.
 */
export function SouvenirCatalog({ locale }: { locale: string }) {
  const t = useTranslations("admin.souvenirs");
  const checkAccess = useAdminAccessCheck();
  const shopFilterId = useId();
  const [list, setList] = useState<SouvenirList | null>(null);
  const [shops, setShops] = useState<SouvenirShop[]>([]);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [state, setState] = useState<StateFilter>("all");
  const [shopFilter, setShopFilter] = useState("");
  const lang = locale === "es" ? "es" : "en";

  const load = useCallback(async () => {
    try {
      const [souvenirs, shopList] = await Promise.all([
        apiFetch<SouvenirList>("/api/v1/admin/souvenirs"),
        apiFetch<SouvenirShop[]>("/api/v1/admin/souvenirs/shops"),
      ]);
      setList(souvenirs);
      setShops(shopList);
      setFailed(false);
    } catch (caught) {
      setFailed(true);
      await checkAccess(caught);
    }
  }, [checkAccess]);
  const items = list?.items ?? null;
  /** Where focus goes back to when the form closes: the control that opened it. */
  const opener = (current: Editing) =>
    current.kind === "edit"
      ? `souvenir-edit-${current.souvenir.id}`
      : current.shopId
        ? `souvenir-add-${current.shopId}`
        : "souvenir-new";
  const open = (next: Editing) => {
    setNotice(null);
    setEditing(next);
  };

  useEffect(() => {
    void load();
  }, [load]);

  const counts: Record<StateFilter, number> = { all: 0, active: 0, paused: 0 };
  for (const item of items ?? []) {
    counts.all += 1;
    counts[item.active ? "active" : "paused"] += 1;
  }
  const allGroups = souvenirGroups(items ?? [], shops, locale);
  const groups = allGroups.filter((group) => shopFilter === "" || group.shop.id === shopFilter);
  const shown = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => state === "all" || (state === "active") === item.active),
    }))
    // A shop with no souvenirs shows under «Todos», so one can be added to it.
    .filter((group) => group.items.length > 0 || (state === "all" && group.addable));

  return (
    <section aria-labelledby="souvenirs-title">
      <PageHeader
        title={t("title")}
        titleId="souvenirs-title"
        help={t("help")}
        action={
          <button
            type="button"
            className="button button-primary"
            data-focus="souvenir-new"
            onClick={() => open({ kind: "new" })}
          >
            <Icon data={plus} size={18} />
            {t("new")}
          </button>
        }
      />
      <AdminFilters>
        <div className="segmented" role="group" aria-label={t("filterLabel")}>
          {STATE_FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              className="button"
              aria-pressed={state === value}
              onClick={() => setState(value)}
            >
              {t(`filters.${value}`)} <span className="segmented-count">{counts[value]}</span>
            </button>
          ))}
        </div>
        <div className="field filter-end">
          <label htmlFor={shopFilterId} className="visually-hidden">
            {t("fields.shop")}
          </label>
          <select
            id={shopFilterId}
            value={shopFilter}
            onChange={(event) => setShopFilter(event.target.value)}
          >
            <option value="">{t("allShops")}</option>
            {allGroups.map(({ shop }) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
        </div>
      </AdminFilters>
      <p role="status" className={notice ? "alert alert-success" : "visually-hidden"}>
        {notice}
      </p>
      {editing ? (
        <SouvenirForm
          key={editing.kind === "edit" ? editing.souvenir.id : `new-${editing.shopId ?? ""}`}
          editing={editing}
          shops={shops}
          onSaved={(message) => {
            focusSoon(opener(editing));
            setEditing(null);
            setNotice(message);
            void load();
          }}
          onCancel={() => {
            focusSoon(opener(editing));
            setEditing(null);
          }}
          onConflict={() => {
            focusSoon(opener(editing));
            setEditing(null);
            setNotice(t("conflict"));
            void load();
          }}
        />
      ) : null}
      {failed ? <p className="alert alert-error">{t("loadFailed")}</p> : null}
      {!items && !failed ? (
        <p className="muted" role="status">
          {t("loading")}
        </p>
      ) : null}
      {items && items.length === 0 && shops.length === 0 ? (
        <p className="muted">{t("empty")}</p>
      ) : null}
      {items && shown.length === 0 && (items.length > 0 || shops.length > 0) ? (
        <p className="muted">{t("emptyFilter")}</p>
      ) : null}
      {list?.truncated ? (
        <p className="alert alert-info">{t("truncated", { count: list.items.length })}</p>
      ) : null}
      {shown.map((group) => (
        <section
          key={group.shop.id}
          className="souvenir-shop-group"
          aria-labelledby={`souvenir-shop-${group.shop.id}`}
        >
          <div className="souvenir-shop-head">
            <h2 id={`souvenir-shop-${group.shop.id}`}>
              {group.shop.name}{" "}
              <span className="souvenir-shop-count">{t("count", { count: group.total })}</span>
            </h2>
            {group.out ? <span className="badge badge-neutral">{t("shopIsOut")}</span> : null}
            {group.addable ? (
              <button
                type="button"
                className="button button-link"
                data-focus={`souvenir-add-${group.shop.id}`}
                onClick={() => open({ kind: "new", shopId: group.shop.id })}
              >
                {t("addToShop")}
                <span className="visually-hidden"> {group.shop.name}</span>
              </button>
            ) : null}
          </div>
          {group.items.length > 0 ? (
            <ul className="souvenir-cards">
              {group.items.map((item) => (
                <li key={item.id} className="souvenir-card">
                  {item.imageUrl ? (
                    <img className="souvenir-card-photo" src={item.imageUrl} alt="" />
                  ) : (
                    <span className="souvenir-card-photo" aria-hidden="true" />
                  )}
                  <div className="souvenir-card-body">
                    <button
                      type="button"
                      className="souvenir-card-name"
                      data-focus={`souvenir-edit-${item.id}`}
                      onClick={() => open({ kind: "edit", souvenir: item })}
                    >
                      <span className="visually-hidden">{t("edit")} </span>
                      {item.name}
                    </button>
                    <div className="souvenir-card-facts">
                      <p>
                        <strong>
                          {t("pointsValue", {
                            value: new Intl.NumberFormat(locale).format(item.points),
                          })}
                        </strong>
                        <span className="muted">
                          {t("pays", { value: formatColones(item.costCrc, lang) })}
                        </span>
                      </p>
                      <span className={item.active ? "badge badge-success" : "badge badge-neutral"}>
                        {item.active ? t("statuses.active") : t("statuses.paused")}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </section>
  );
}
