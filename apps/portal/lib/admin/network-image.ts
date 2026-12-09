import type { NetworkImageUpload, NetworkImageView } from "@guidesk/contracts";
import { apiFetch } from "../api";

const POLL_MS = 2_000;
/** The malware scan can take up to 2 minutes (feature 003 research R9). */
const GIVE_UP_MS = 4 * 60 * 1000;

export type NetworkImageResult =
  | { ok: true; image: NetworkImageView }
  | { ok: false; reason: "cannot_decode" | "too_large" | "upload_failed" | "still_checking" }
  | { ok: false; reason: "rejected"; rejectReason: string };

/**
 * A staff photo for a business or a souvenir (spec 027 research R11): re-encoded as JPEG in the
 * browser (HEIC included where the browser decodes it), posted straight to the uploads bucket
 * with the presigned form, then checked and cleaned by the worker. Resolves once the photo is
 * ready or refused; API errors (`too_many_images`, `network`…) are thrown.
 */
export async function uploadNetworkImage(
  file: File,
  businessId?: string,
): Promise<NetworkImageResult> {
  const { normalizeImage } = await import("../image-normalize");
  const normalized = await normalizeImage(file);
  if (!normalized.ok) return { ok: false, reason: normalized.reason };
  const created = await apiFetch<NetworkImageUpload>("/api/v1/admin/images", {
    method: "POST",
    body: {
      ...(businessId ? { businessId } : {}),
      contentType: "image/jpeg",
      size: normalized.blob.size,
    },
  });
  const form = new FormData();
  for (const [name, value] of Object.entries(created.upload.fields)) form.append(name, value);
  form.append("file", normalized.blob, "photo.jpg");
  const path = `/api/v1/admin/images/${created.imageId}`;
  const uploaded = await fetch(created.upload.url, { method: "POST", body: form }).catch(
    () => null,
  );
  if (!uploaded?.ok) {
    // The file never reached storage: free the photo's place (best effort).
    await apiFetch(path, { method: "DELETE" }).catch(() => undefined);
    return { ok: false, reason: "upload_failed" };
  }
  let image = await apiFetch<NetworkImageView>(`${path}/complete`, { method: "POST" });
  const started = Date.now();
  while (image.status === "processing" && Date.now() - started < GIVE_UP_MS) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    image = await apiFetch<NetworkImageView>(path);
  }
  if (image.status === "ready") return { ok: true, image };
  if (image.status === "rejected") {
    return { ok: false, reason: "rejected", rejectReason: image.rejectReason ?? "unreadable" };
  }
  return { ok: false, reason: "still_checking" };
}
