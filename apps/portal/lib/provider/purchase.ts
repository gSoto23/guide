import type {
  ProviderCorrectionBody,
  ProviderInvoiceUpload,
  ProviderPurchaseView,
} from "@guidesk/contracts";
import { ApiError, apiFetch } from "@/lib/api";
import { businessPath } from "./api";

/** Everything a purchase needs once the cashier taps «Registrar compra» (FR-015 to FR-018). */
export interface PurchaseDraft {
  businessId: string;
  validationId: string;
  /** Made once per purchase, so a repeated send answers the stored purchase (FR-028). */
  sendId: string;
  totalCrc: number;
  /** Already downscaled (`prepareInvoicePhoto`); null without one (spec 039 FR-030). */
  photo: Blob | null;
  latitude: number;
  longitude: number;
  accuracyM: number;
  /** When the cashier tapped, by the phone's clock. */
  deviceTime: string;
}

/**
 * The invoice photo through a fresh presigned form (10 minutes, research R8): a kept purchase
 * asks for a new one on each send. An upload that gets no answer counts as no signal; one the
 * storage refuses is a server error (502), never a reason to keep the purchase on the phone.
 */
async function uploadInvoice(
  businessId: string,
  validationId: string,
  photo: Blob,
): Promise<string> {
  const created = await apiFetch<ProviderInvoiceUpload>(
    businessPath(businessId, "/invoice-photos"),
    {
      method: "POST",
      body: { validationId, contentType: "image/jpeg", size: photo.size },
    },
  );
  const form = new FormData();
  for (const [name, value] of Object.entries(created.upload.fields)) form.append(name, value);
  form.append("file", photo, "invoice.jpg");
  const uploaded = await fetch(created.upload.url, { method: "POST", body: form }).catch(
    () => null,
  );
  if (!uploaded) throw new ApiError({ status: 0, code: "network" });
  if (!uploaded.ok) throw new ApiError({ status: 502, code: "upload_failed" });
  return created.photoId;
}

/**
 * Uploads the photo, if there is one, then registers the purchase; `ApiError` carries the
 * contract's refusals.
 */
export async function sendPurchase(draft: PurchaseDraft): Promise<ProviderPurchaseView> {
  const photoId = draft.photo
    ? await uploadInvoice(draft.businessId, draft.validationId, draft.photo)
    : null;
  return apiFetch<ProviderPurchaseView>(businessPath(draft.businessId, "/purchases"), {
    method: "POST",
    body: {
      validationId: draft.validationId,
      sendId: draft.sendId,
      ...(photoId ? { photoId } : {}),
      totalCrc: draft.totalCrc,
      latitude: draft.latitude,
      longitude: draft.longitude,
      accuracyM: draft.accuracyM,
      deviceTime: draft.deviceTime,
    },
  });
}

/** A correction within 30 minutes: the total, a new photo, or both (FR-020). */
export async function correctPurchase(
  businessId: string,
  purchase: Pick<ProviderPurchaseView, "purchaseId" | "validationId">,
  change: { totalCrc?: number; photo?: Blob },
): Promise<ProviderPurchaseView> {
  const body: ProviderCorrectionBody = {
    ...(change.totalCrc === undefined ? {} : { totalCrc: change.totalCrc }),
    ...(change.photo
      ? { photoId: await uploadInvoice(businessId, purchase.validationId, change.photo) }
      : {}),
  };
  return apiFetch<ProviderPurchaseView>(
    businessPath(businessId, `/purchases/${purchase.purchaseId}`),
    { method: "PATCH", body },
  );
}

export function cancelPurchase(businessId: string, purchaseId: string) {
  return apiFetch<ProviderPurchaseView>(
    businessPath(businessId, `/purchases/${purchaseId}/cancel`),
    {
      method: "POST",
    },
  );
}

/**
 * «18 000», «₡18,000», «18.000» and «18000» are the same whole colones. A separator only groups
 * thousands, so «18.50» or «18000,5» (decimals) are refused rather than misread.
 */
export function parseColones(input: string): number | null {
  const text = input
    .replace(/₡/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
  if (!/^(?:\d{1,3}(?:[ .,]\d{3})+|\d+)$/.test(text)) return null;
  const value = Number(text.replace(/[ .,]/g, ""));
  return value >= 1 && value <= 5_000_000 ? value : null;
}

/**
 * A validation's page, where its purchase is registered (spec 039: the code and the purchase
 * together); «Vinieron: registrar» and «Registrar» in the lists open it too. Always by a full page
 * load: its location policy applies only to a document loaded there (spec 029 C18).
 */
export function purchaseHref(locale: string, code: string, validationId: string): string {
  return `/${locale}/provider/validate/${encodeURIComponent(code)}?v=${validationId}`;
}

/** The message key of a refusal that ends a purchase; anything else may be tried again. */
export function refusalKey(code: string): "alreadyRegistered" | "expired" | "failed" {
  if (code === "already_registered") return "alreadyRegistered";
  if (code === "validation_expired") return "expired";
  return "failed";
}
