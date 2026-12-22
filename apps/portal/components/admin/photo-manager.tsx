"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";
import type { BusinessDetail } from "@guidesk/contracts";
import { MAX_BUSINESS_PHOTOS } from "@guidesk/domain";
import { apiFetch } from "@/lib/api";
import { uploadNetworkImage } from "@/lib/admin/network-image";
import { problemOf } from "@/lib/properties-api";
import { useAdminWrite } from "./admin-actions";

/**
 * A business's photos (spec 027 FR-017, research R11): up to six, uploaded one at a time, moved
 * with buttons (no drag needed) and removed. Each change returns the business's new detail.
 */
export function PhotoManager({
  detail,
  onChange,
  onConflict,
}: {
  detail: BusinessDetail;
  onChange: (next: BusinessDetail) => void;
  onConflict: () => void;
}) {
  const t = useTranslations("admin.businesses.photos");
  const errors = useTranslations("errors");
  const write = useAdminWrite();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"idle" | "uploading" | "saving">("idle");
  const [message, setMessage] = useState<string | null>(null);
  /** «Agregar o quitar» shows the add button and each photo's moves; the card is photos alone. */
  const [managing, setManaging] = useState(false);
  const base = `/api/v1/admin/businesses/${detail.id}`;
  const photos = detail.photos;
  const full = photos.length >= MAX_BUSINESS_PHOTOS;

  async function reload() {
    onChange(await apiFetch<BusinessDetail>(base));
  }

  function failure(caught: unknown) {
    const code = problemOf(caught)?.code ?? "internal_error";
    if (code === "version_conflict") {
      onConflict();
      return;
    }
    if (code === "too_many_images") setMessage(t("tooMany"));
    else setMessage(errors.has(code) ? errors(code) : errors("internal_error"));
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy("uploading");
    setMessage(null);
    try {
      // A lapsed passkey stops the first call, before anything is uploaded; it then runs again.
      const result = await write(() => uploadNetworkImage(file, detail.id));
      if (!result) return;
      if (!result.ok) {
        setMessage(
          result.reason === "rejected"
            ? t("rejected", {
                reason: t.has(`reasons.${result.rejectReason}`)
                  ? t(`reasons.${result.rejectReason}`)
                  : t("reasons.unreadable"),
              })
            : t(result.reason),
        );
      }
      await reload();
    } catch (caught) {
      failure(caught);
    } finally {
      setBusy("idle");
    }
  }

  async function move(index: number, by: -1 | 1) {
    const order = photos.map((photo) => photo.id);
    const [moved] = order.splice(index, 1);
    if (!moved) return;
    order.splice(index + by, 0, moved);
    setBusy("saving");
    setMessage(null);
    try {
      const next = await write(() =>
        apiFetch<BusinessDetail>(`${base}/photos`, {
          method: "PUT",
          body: { order, revision: detail.revision },
        }),
      );
      if (next) onChange(next);
    } catch (caught) {
      failure(caught);
    } finally {
      setBusy("idle");
    }
  }

  async function remove(imageId: string) {
    setBusy("saving");
    setMessage(null);
    try {
      const done = await write(async () => {
        await apiFetch(`/api/v1/admin/images/${imageId}`, { method: "DELETE" });
        return true;
      });
      if (done) await reload();
    } catch (caught) {
      failure(caught);
    } finally {
      setBusy("idle");
    }
  }

  return (
    <section className="card screen-card photo-manager" aria-labelledby="business-photos-title">
      <div className="screen-card-head">
        <h2 id="business-photos-title">
          {t("title")}{" "}
          <span className="photo-count">
            {t("count", { count: photos.length, max: MAX_BUSINESS_PHOTOS })}
          </span>
        </h2>
        <button
          type="button"
          className="button button-link"
          onClick={() => setManaging((current) => !current)}
        >
          {managing ? t("done") : t("manage")}
        </button>
      </div>
      {photos.length === 0 ? <p className="muted">{t("empty")}</p> : null}
      <ol className={managing ? "photo-grid photo-grid-managing" : "photo-grid"}>
        {photos.map((photo, index) => (
          <li key={photo.id} className="photo-tile">
            {photo.url ? (
              <img src={photo.url} alt={t("alt", { number: index + 1 })} loading="lazy" />
            ) : (
              <p className="photo-placeholder">{t(`status.${photo.status}`)}</p>
            )}
            {managing ? (
              <div className="photo-actions">
                <button
                  type="button"
                  className="button button-quiet"
                  disabled={busy !== "idle" || index === 0}
                  onClick={() => void move(index, -1)}
                >
                  {t("earlier")}
                  <span className="visually-hidden"> {t("alt", { number: index + 1 })}</span>
                </button>
                <button
                  type="button"
                  className="button button-quiet"
                  disabled={busy !== "idle" || index === photos.length - 1}
                  onClick={() => void move(index, 1)}
                >
                  {t("later")}
                  <span className="visually-hidden"> {t("alt", { number: index + 1 })}</span>
                </button>
                <button
                  type="button"
                  className="button button-quiet"
                  disabled={busy !== "idle"}
                  onClick={() => void remove(photo.id)}
                >
                  {t("remove")}
                  <span className="visually-hidden"> {t("alt", { number: index + 1 })}</span>
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      <input
        ref={input}
        type="file"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        onChange={(event) => void pick(event)}
      />
      {managing ? (
        <>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy !== "idle" || full}
            onClick={() => input.current?.click()}
          >
            {busy === "uploading" ? t("uploading") : t("add")}
          </button>
          {full ? <p className="muted">{t("full")}</p> : null}
        </>
      ) : null}
      <p role="status" className={message ? "alert alert-error" : "visually-hidden"}>
        {message}
      </p>
    </section>
  );
}
