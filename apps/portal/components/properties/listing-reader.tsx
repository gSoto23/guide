"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import type { CreatedExtraction, Extraction, StartOptions } from "@guidesk/contracts";
import {
  formatResetTime,
  isEmpty,
  toContentItem,
  toReviewItem,
  uploadScreenshot,
  type ReviewItem,
} from "@/lib/extractions";
import { aiHelpLimit } from "@/lib/guide/ai-help";
import { problemNumber, problemOf, problemString } from "@/lib/properties-api";
import { useOnline } from "@/lib/use-online";
import { useWorkspace } from "@/lib/use-workspace";
import { ListingInput, type PickedScreenshot } from "./listing-input";

// The review loads once the host sends the listing, so it stays out of the builder's download.
const loadReview = () => import("./extraction-review").then((m) => m.ExtractionReview);
const ExtractionReview = dynamic(loadReview, { ssr: false });

const KNOWN_ERRORS = new Set(["workspace_pending_deletion", "forbidden", "network"]);

/**
 * «Leer el anuncio» in the builder (spec 032b US4, research R5): paste the listing or add
 * screenshots, review what the AI found, then fill this house's guide as a draft to review. One
 * AI help is spent when the host confirms; nothing is published.
 *
 * The pasted text stays in memory only, never in browser storage: it may hold a code the host
 * typed despite the warning, and only the server's redacted copy should outlive the sheet.
 */
export function ListingReader({
  locale,
  propertyId,
  onApplied,
}: {
  locale: string;
  propertyId: string;
  onApplied: () => void;
}) {
  const t = useTranslations("guide.aiHelp");
  const listing = useTranslations("properties.listing");
  const guide = useTranslations("guide");
  const errors = useTranslations("errors");
  const workspace = useWorkspace();
  const online = useOnline();
  const [screenshotsEnabled, setScreenshotsEnabled] = useState(false);
  const [text, setText] = useState("");
  const [screenshots, setScreenshots] = useState<PickedScreenshot[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [extractionId, setExtractionId] = useState<string | null>(null);
  const [redactions, setRedactions] = useState<Record<string, number>>({});
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [items, setItems] = useState<ReviewItem[]>([]);

  useEffect(() => {
    void loadReview().catch(() => undefined);
    if (!workspace) return;
    const controller = new AbortController();
    workspace.api
      .get<StartOptions>("/properties/start-options", controller.signal)
      .then((options) => setScreenshotsEnabled(options.screenshotsEnabled))
      .catch(() => undefined);
    return () => controller.abort();
  }, [workspace]);

  // The first finished result fills the review, once: the host's edits are kept.
  const [itemsFor, setItemsFor] = useState<string | null>(null);
  if (extraction?.status === "succeeded" && extraction.result && itemsFor !== extraction.id) {
    setItemsFor(extraction.id);
    setItems(extraction.result.items.map(toReviewItem));
  }

  if (!workspace) return null;
  const api = workspace.api;

  function problemText(caught: unknown): string {
    const problem = problemOf(caught);
    const limit = aiHelpLimit(problem, locale);
    if (limit) return guide("aiHelpLimit", limit);
    if (problem?.code === "extraction_limit_reached") {
      return listing("limitReached", {
        limit: problemNumber(problem, "limit") ?? 10,
        time: formatResetTime(problemString(problem, "resetsAt"), locale),
      });
    }
    if (problem?.code === "conflict") return listing("alreadyUsed");
    const fields = problem?.code === "validation_failed" ? (problem.fields ?? {}) : {};
    const itemField = Object.keys(fields).find((field) => field.startsWith("contentItems."));
    if (itemField) {
      // Codes belong in the guide's locked fields, never in listing content (FR-013).
      const item = kept[Number(itemField.split(".")[1])];
      return listing("restrictedItem", { kind: item ? listing(`kinds.${item.kind}`) : "" });
    }
    return errors(problem && KNOWN_ERRORS.has(problem.code) ? problem.code : "internal_error");
  }

  async function send() {
    setBusy(true);
    setMessage(null);
    const ready = screenshots.filter((shot) => shot.status === "ready" && shot.blob);
    try {
      const created = await api.post<CreatedExtraction>("/extractions", {
        ...(text.trim() ? { text } : {}),
        screenshots: ready.map((shot) => ({ contentType: "image/jpeg", size: shot.blob!.size })),
      });
      if (created.urlOnly) {
        setMessage(listing(screenshotsEnabled ? "urlOnly" : "urlOnlyTextOnly"));
        return;
      }
      // A failed upload is counted by the job as a screenshot it could not read.
      await Promise.all(
        created.uploads.map((form, index) => uploadScreenshot(form, ready[index]!.blob!)),
      );
      await api.post(`/extractions/${created.extractionId}/submit`);
      setRedactions(created.redactions);
      setExtractionId(created.extractionId);
      setExtraction(null);
      setItems([]);
    } catch (caught) {
      setMessage(problemText(caught));
    } finally {
      setBusy(false);
    }
  }

  const kept = items.filter((item) => item.keep && !isEmpty(item));

  async function apply() {
    if (!extractionId || kept.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.post(`/properties/${propertyId}/listing-content/apply`, {
        extractionRequestId: extractionId,
        contentItems: kept.map(toContentItem),
      });
      onApplied();
    } catch (caught) {
      setMessage(problemText(caught));
    } finally {
      setBusy(false);
    }
  }

  const alert = message ? (
    <p className="alert alert-error" role="alert">
      {message}
    </p>
  ) : null;

  if (!extractionId) {
    return (
      <>
        <p className="muted">{t(screenshotsEnabled ? "listingIntro" : "listingIntroTextOnly")}</p>
        {alert}
        <ListingInput
          text={text}
          onTextChange={setText}
          screenshotsEnabled={screenshotsEnabled}
          screenshots={screenshots}
          onScreenshotsChange={setScreenshots}
          busy={busy}
          online={online}
          onSubmit={send}
        />
      </>
    );
  }
  return (
    <>
      {alert}
      <ExtractionReview
        api={api}
        locale={locale}
        extractionId={extractionId}
        redactions={redactions}
        extraction={extraction}
        onExtraction={setExtraction}
        items={items}
        onItemsChange={setItems}
        onRetried={(next) => {
          setExtraction(null);
          setItems([]);
          setExtractionId(next);
        }}
        onPasteInstead={() => {
          // Screenshots are not sent twice: the host pastes what could not be read (FR-016).
          setScreenshots([]);
          setMessage(null);
          setExtractionId(null);
        }}
        continueLabel={busy ? t("applying") : t("apply")}
        onContinue={() => void apply()}
        online={online}
      />
    </>
  );
}
