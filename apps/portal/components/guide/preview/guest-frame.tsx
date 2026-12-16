"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import type { GuidePreview } from "@guidesk/contracts";
import {
  createGuestTranslator,
  GuestFrame,
  GuestHome,
  GuestSection,
  GuestViewContext,
  guideChrome,
  mapEmbedUrl,
  sectionTitle,
  type GuestLocale,
  type GuestViewState,
} from "@guidesk/guest-ui";
import { previewTarget, type PreviewTarget } from "@/lib/guide/preview-target";

/** The guest page the preview shows: the home or one block's page. */
export type GuestPage = { kind: "home" } | { kind: "section"; sectionId: string };

/** A day as the guest page's script writes it in the stay card ("lun, 14 dic"). */
function day(date: Date, language: string): string {
  return new Intl.DateTimeFormat(language, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/**
 * The guest's state for the chosen view (spec 032c R2): the stay link inside a sample stay from
 * today for three nights, the property link, or a stay that ended.
 */
export function viewState(preview: GuidePreview, now = new Date()): GuestViewState {
  if (preview.view === "property") return { state: "public" };
  if (preview.view === "outside") return { state: "ended" };
  const { checkInTime, checkoutTime } = preview.guide.facts;
  const checkout = new Date(now);
  checkout.setDate(checkout.getDate() + 3);
  const at = (date: Date, time: string | null) =>
    `${day(date, preview.language)}${time ? `, ${time}` : ""}`;
  return {
    state: "inside",
    stay: { checkIn: at(now, checkInTime), checkout: at(checkout, checkoutTime) },
  };
}

/**
 * The frame's document. A `srcdoc` document sends the portal's origin as the referrer, as the Maps
 * key's referrer rule needs; a frame without `src` sends none (032c staging F1).
 */
const FRAME_DOCUMENT = "<!doctype html><html><head></head><body></body></html>";

/**
 * The guest page inside the preview (spec 032c R1, FR-019): a blank same-origin frame with the
 * guest stylesheet, so the guest page's own rules and phone layout apply and the portal's stay
 * out. The guest page's parts render into it through a portal. Links follow `previewTarget`:
 * blocks and the home open here, maps and WhatsApp in a new tab, and everything else is inert.
 */
export function GuestPreviewFrame({
  preview,
  page,
  catalog,
  mapsKey,
  stylesheet,
  onNavigate,
}: {
  preview: GuidePreview;
  page: GuestPage;
  /** The guest catalog of the preview's language. */
  catalog: object;
  mapsKey: string | null;
  /** The guest stylesheet's address, with its content hash. */
  stylesheet: string;
  onNavigate: (target: Exclude<PreviewTarget, { kind: "external" | "inert" }>) => void;
}) {
  const t = useTranslations("guide.preview");
  const frame = useRef<HTMLIFrameElement>(null);
  const navigate = useRef(onNavigate);
  const [body, setBody] = useState<HTMLElement | null>(null);
  // The «Cómo llegar» sheet's map address, built from the guide's data as the guest page does, so
  // nothing read back from the frame's page becomes an address (CodeQL js/xss-through-dom).
  const { map, language: guideLanguage } = preview.guide;
  const mapSrc = useRef<string | null>(null);

  useEffect(() => {
    navigate.current = onNavigate;
  }, [onNavigate]);
  useEffect(() => {
    mapSrc.current =
      map?.plusCode && mapsKey ? mapEmbedUrl(map.plusCode, mapsKey, guideLanguage) : null;
  }, [map, mapsKey, guideLanguage]);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    let current: Document | null = null;
    const onClick = (event: MouseEvent) => {
      // The frame's nodes come from another realm: no `instanceof Element` here.
      const origin = event.target as { closest?: (selector: string) => Element | null } | null;
      // Spec 036b FR-035: the home's sheets («Llegada» rows, the QR) open and close in the frame
      // as for a guest; the guide's own script doesn't run here.
      const closer = origin?.closest?.("dialog.sheet [data-close]");
      if (closer) {
        (closer.closest("dialog") as HTMLDialogElement | null)?.close();
        return;
      }
      const anchor = origin?.closest?.("a[href]") as HTMLAnchorElement | null | undefined;
      if (!anchor) return;
      event.preventDefault();
      const sheet = anchor.ownerDocument.getElementById(anchor.getAttribute("data-sheet") ?? "");
      if (sheet && sheet.tagName === "DIALOG") {
        const dialog = sheet as HTMLDialogElement;
        const src = mapSrc.current;
        if (src) {
          dialog.querySelectorAll("iframe[data-src]:not([src])").forEach((mapFrame) => {
            mapFrame.setAttribute("src", src);
          });
        }
        dialog.showModal();
        return;
      }
      const href = anchor.getAttribute("href") ?? "";
      if (href.startsWith("#")) {
        // The skip link: the frame's document would resolve `#main` against the portal's address
        // and leave, so it moves focus to the target itself.
        const into = anchor.ownerDocument.getElementById(decodeURIComponent(href.slice(1)));
        if (into && !into.hasAttribute("tabindex")) into.setAttribute("tabindex", "-1");
        into?.focus();
        return;
      }
      const target = previewTarget(href);
      if (target.kind === "external") window.open(anchor.href, "_blank", "noopener");
      else if (target.kind !== "inert") navigate.current(target);
    };
    const setUp = () => {
      const doc = element.contentDocument;
      // The browser's first blank document comes before the `srcdoc` one; only the latter is used.
      if (!doc?.body || doc === current || doc.URL !== "about:srcdoc") return;
      current?.removeEventListener("click", onClick);
      current = doc;
      const link = doc.createElement("link");
      link.rel = "stylesheet";
      link.href = stylesheet;
      doc.head.append(link);
      doc.body.className = "guide-page";
      doc.addEventListener("click", onClick);
      setBody(doc.body);
    };
    // The `srcdoc` document may already be loaded when this runs; otherwise `load` follows.
    if (element.contentDocument?.readyState === "complete") setUp();
    element.addEventListener("load", setUp);
    return () => {
      element.removeEventListener("load", setUp);
      current?.removeEventListener("click", onClick);
    };
  }, [stylesheet]);

  const language = preview.language as GuestLocale;
  useEffect(() => {
    if (body) body.ownerDocument.documentElement.lang = language;
  }, [body, language]);
  useEffect(() => {
    body?.ownerDocument.defaultView?.scrollTo(0, 0);
  }, [body, page]);

  const guestT = useMemo(() => createGuestTranslator(language, catalog), [language, catalog]);
  const state = useMemo(() => viewState(preview), [preview]);
  const guide = preview.guide;
  const section =
    page.kind === "section"
      ? guide.sections.find((candidate) => candidate.id === page.sectionId)
      : undefined;
  const home = `/g/${guide.publicId}/${language}`;

  const content = (
    <GuestViewContext value={state}>
      <GuestFrame
        t={guestT}
        locale={language}
        guide={guideChrome({ guide, locale: language }, section ? `/${section.id}` : "")}
        back={section ? { href: home, label: guestT("nav.home") } : undefined}
        pageTitle={section ? sectionTitle(section, guestT) : undefined}
        hero={Boolean(section ? section.cover : guide.cover)}
        tab={section ? undefined : "home"}
        privacyHref={`/${language}/privacy?from=guide`}
        portalUrl={typeof window === "undefined" ? undefined : window.location.origin}
        credit={guide.credit}
        footer={!section}
      >
        {section ? (
          <GuestSection guide={guide} locale={language} t={guestT} section={section} />
        ) : (
          <GuestHome guide={guide} locale={language} t={guestT} mapsKey={mapsKey} />
        )}
      </GuestFrame>
    </GuestViewContext>
  );

  return (
    <>
      <iframe ref={frame} className="guest-frame" title={t("frameTitle")} srcDoc={FRAME_DOCUMENT} />
      {body ? createPortal(content, body) : null}
    </>
  );
}
