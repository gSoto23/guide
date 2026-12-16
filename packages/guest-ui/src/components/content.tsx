import { imageSources, SIZES } from "./image.js";
import type {
  GuestGuide,
  GuestItem,
  GuestLockedField,
  GuestRecommendation,
} from "@guidesk/contracts";
import type { GuideDocument } from "@guidesk/contracts";
import { documentPlainText } from "@guidesk/contracts/document-text";
import {
  external,
  GuideDocumentView,
  Icon,
  lock,
  type RenderableDocument,
  WhatsAppGlyph,
} from "@guidesk/ui";
import type { Translate } from "../i18n.js";
import { useGuestView } from "../view-state.js";
import { MapLinks } from "./map-links.js";

/**
 * Guide content as the guest sees it (feature 004 FR-003 to FR-010). Locked fields render as
 * placeholders with their label; the browser script turns them into "Show code" for a stay
 * session inside its window. No value is ever rendered here, except a public Wi-Fi password.
 */

/**
 * The one WhatsApp button style (spec 026 Q19, research R7): white on #008069, #075E54 pressed, at
 * least 44 px tall, with Meta's official white glyph beside the label (026 plan.md, Follow-ups).
 */
export function WhatsAppButton({
  label,
  type = "button",
  name,
  value,
  block = false,
}: {
  label: string;
  type?: "button" | "submit";
  name?: string;
  value?: string;
  /** Full width, as the page's main action. */
  block?: boolean;
}) {
  return (
    <button
      type={type}
      className={block ? "button-whatsapp button-block" : "button-whatsapp"}
      name={name}
      value={value}
    >
      <WhatsAppGlyph />
      {label}
    </button>
  );
}

/**
 * The same style and glyph on a link, for «Reservar por WhatsApp», which opens the booking form (a
 * sheet with the script, the booking page without it). Spec 030 FR-001, T060.
 */
export function WhatsAppLink({
  label,
  href,
  sheet,
  hidden,
}: {
  label: string;
  href: string;
  sheet?: string;
  hidden?: boolean;
}) {
  return (
    <a
      className="button-whatsapp button-block"
      href={href}
      data-sheet={sheet}
      data-booking-open
      hidden={hidden}
    >
      <WhatsAppGlyph />
      {label}
    </a>
  );
}

/** A code's placeholder; the page script turns it into «Mostrar código» inside the stay. */
export function CodePlaceholder({
  fieldId,
  kind,
  label,
  t,
}: {
  fieldId: string;
  kind: string;
  label: string;
  t: Translate;
}) {
  // Spec 032c R2: the preview shows the slot as the chosen guest sees it, never a value.
  const view = useGuestView();
  const state = view?.state ?? "public";
  return (
    <span className="locked" data-field-id={fieldId} data-kind={kind} data-state={state}>
      <span className="locked-label">
        <Icon data={lock} size={18} />
        {label}
      </span>
      <span className="locked-status" aria-live="polite">
        {state === "inside" ? (
          <span aria-hidden="true">••••</span>
        ) : (
          t(state === "ended" ? "locked.ended" : "locked.public")
        )}
      </span>
      {state === "inside" ? (
        <button type="button" className="button-primary locked-show">
          {t("locked.show")}
        </button>
      ) : null}
      <span className="locked-fallback">{t("locked.fallback")}</span>
    </span>
  );
}

/**
 * Spec 036b FR-016 (G-07): a code inside a sentence, as an inline chip (🔒 ••••, its name for
 * screen readers) that keeps the sentence whole. Inside the stay the page script adds «Mostrar
 * código» and shows the value in place; the note after the paragraph says how to see it.
 */
function LockedChip({ field, t }: { field: GuestLockedField; t: Translate }) {
  const view = useGuestView();
  const state = view?.state ?? "public";
  if (!field.set) {
    return (
      <span className="locked-chip locked-unset">
        {field.label} · {t("locked.notSet")}
      </span>
    );
  }
  return (
    <span
      className="locked locked-chip"
      data-field-id={field.id}
      data-kind={field.kind}
      data-state={state}
    >
      <span className="locked-label">
        <Icon data={lock} size={14} />
        <span className="visually-hidden">{field.label}</span>
      </span>
      <span className="locked-dots" aria-hidden="true">
        ••••
      </span>
      {state === "inside" ? (
        <button type="button" className="button-primary locked-show">
          {t("locked.show")}
        </button>
      ) : null}
    </span>
  );
}

/**
 * The note after a paragraph with a code chip; the page script keeps it to the guest's state. The
 * line that the access details are also in the booking messages shows in every state (spec 004
 * FR-030), in its own paragraph: the script replaces the note's whole text.
 */
function LockedNote({ t }: { t: Translate }) {
  const view = useGuestView();
  const state = view?.state ?? "public";
  return (
    <>
      <p className="locked-note" data-locked-note aria-live="polite">
        {state === "inside" ? "" : t(state === "ended" ? "locked.ended" : "locked.public")}
      </p>
      <p className="locked-fallback">{t("locked.fallback")}</p>
    </>
  );
}

function CopyValue({ value, t }: { value: string; t: Translate }) {
  // The page script shows «Copiar» where the clipboard works; the preview shows it as guests do.
  const view = useGuestView();
  return (
    <span className="copy-value">
      <span className="value">{value}</span>
      <button
        type="button"
        className="copy"
        data-copy={value}
        aria-label={t("copy.wifiPassword")}
        hidden={!view}
      >
        {t("copy.copy")}
      </button>
    </span>
  );
}

function renderField(guide: GuestGuide, t: Translate) {
  return (fieldId: string) => {
    if (guide.wifi.fieldId === fieldId && guide.wifi.password) {
      return <CopyValue value={guide.wifi.password} t={t} />;
    }
    const field = guide.lockedFields.find((candidate) => candidate.id === fieldId);
    return field ? <LockedChip field={field} t={t} /> : null;
  };
}

/** One note after a paragraph that holds a code to reveal (not a public Wi-Fi password). */
function renderNote(guide: GuestGuide, t: Translate) {
  return (fieldIds: string[]) => {
    const codes = fieldIds.some(
      (fieldId) =>
        !(guide.wifi.fieldId === fieldId && guide.wifi.password) &&
        guide.lockedFields.some((field) => field.id === fieldId && field.set),
    );
    return codes ? <LockedNote t={t} /> : null;
  };
}

function Recommendation({ rec, t }: { rec: GuestRecommendation; t: Translate }) {
  const href = rec.url && /^https?:\/\//.test(rec.url) ? rec.url : null;
  return (
    <div className="card recommendation">
      <h3 className="recommendation-name">{rec.name}</h3>
      {rec.personalTip ? <p className="muted">{t("item.personalTip")}</p> : null}
      {rec.address ? <p>{rec.address}</p> : null}
      {href ? (
        <a href={href} rel="noopener noreferrer nofollow" target="_blank">
          {t("item.openSite")}
        </a>
      ) : null}
      {rec.benefit ? (
        <p className="disclosure" role="note">
          {t("item.disclosure")}
        </p>
      ) : null}
    </div>
  );
}

function Fact({ item, guide, t }: { item: GuestItem; guide: GuestGuide; t: Translate }) {
  const fact = item.fact;
  if (!fact || fact.value === null) return null;
  switch (fact.key) {
    case "check_in_time":
      return (
        <p className="fact">
          <strong>{t("facts.checkIn")}</strong> {t("facts.from", { time: fact.value.slice(0, 5) })}
        </p>
      );
    case "checkout_time":
      return (
        <p className="fact">
          <strong>{t("facts.checkout")}</strong>{" "}
          {t("facts.until", { time: fact.value.slice(0, 5) })}
        </p>
      );
    case "max_guests":
      return <p className="fact">{t("facts.maxGuests", { count: Number(fact.value) })}</p>;
    case "address":
      return (
        <div className="fact">
          <p>
            <strong>{t("facts.address")}</strong> {fact.value}
          </p>
          {guide.map ? <MapLinks map={guide.map} t={t} /> : null}
        </div>
      );
  }
}

/** «1,2 MB» or «48 KB», in the guide's language. */
function fileSize(bytes: number, language: string): string {
  const format = new Intl.NumberFormat(language === "es" ? "es-CR" : "en-US", {
    maximumFractionDigits: 1,
  });
  const megabytes = bytes / (1024 * 1024);
  return megabytes >= 1
    ? `${format.format(megabytes)} MB`
    : `${format.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

function plainText(doc: GuestItem["doc"]): string {
  return doc ? documentPlainText(doc as GuideDocument).trim() : "";
}

/**
 * Spec 026 (R14): a block's steps, numbered, each with its optional photo, its title and its line.
 * `start` continues the numbering when other items sit between two runs of steps.
 */
function Steps({
  steps,
  start,
  guide,
  t,
}: {
  steps: GuestItem[];
  start: number;
  guide: GuestGuide;
  t: Translate;
}) {
  // role="list": Safari drops the list role when the list has no markers.
  return (
    <ol className="steps" start={start} role="list">
      {steps.map((step, index) => (
        <li key={step.id} className="step" lang={step.translated ? undefined : step.language}>
          {step.media?.kind === "image" ? (
            <img
              className="step-photo"
              {...imageSources(step.media, SIZES.column)}
              alt={t("item.stepPhoto", { number: start + index })}
              loading="lazy"
              decoding="async"
              {...(step.media.width && step.media.height
                ? { width: step.media.width, height: step.media.height }
                : {})}
            />
          ) : null}
          <div className="step-text">
            {/* The list has no markers, so this drawn number is the one announced. */}
            <span className="step-number">{start + index}</span>
            <GuideDocumentView
              doc={step.doc as RenderableDocument | null}
              renderLockedField={renderField(guide, t)}
              renderLockedNote={renderNote(guide, t)}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Item({
  item,
  guide,
  sectionTitle,
  t,
  eager,
  poster,
}: {
  item: GuestItem;
  guide: GuestGuide;
  sectionTitle: string;
  t: Translate;
  eager: boolean;
  /** Spec 026: the block's first image, shown before a video plays. */
  poster?: string | null;
}) {
  if (item.kind === "fact") return <Fact item={item} guide={guide} t={t} />;
  if (item.kind === "recommendation" && item.recommendation) {
    return <Recommendation rec={item.recommendation} t={t} />;
  }
  if (item.kind === "document" && item.media) {
    const title = plainText(item.doc);
    return (
      <a
        className="document-row"
        href={item.media.url}
        target="_blank"
        rel="noopener"
        lang={item.translated ? undefined : item.language}
      >
        <span className="document-text">
          <span className="document-title">{title}</span>
          <span className="muted document-meta" lang={guide.language}>
            {item.media.bytes
              ? t("item.documentMeta", { size: fileSize(item.media.bytes, guide.language) })
              : t("item.document")}
          </span>
        </span>
        <span className="document-open" lang={guide.language}>
          {t("item.open")}
          <Icon data={external} size={16} />
        </span>
      </a>
    );
  }
  if ((item.kind === "image" || item.kind === "video") && item.media) {
    const media = item.media;
    const ratio = media.width && media.height ? { width: media.width, height: media.height } : {};
    if (media.kind === "video") {
      const caption = plainText(item.doc);
      return (
        <figure className="video">
          <video
            className="media"
            controls
            playsInline
            preload="metadata"
            src={media.url}
            poster={poster ?? undefined}
            aria-label={caption || t("item.video", { section: sectionTitle })}
            {...ratio}
          />
          {caption ? (
            <figcaption lang={item.translated ? undefined : item.language}>{caption}</figcaption>
          ) : null}
        </figure>
      );
    }
    return (
      <img
        className="media"
        {...imageSources(media, SIZES.column)}
        alt={t("item.photo", { section: sectionTitle })}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        {...ratio}
      />
    );
  }
  return (
    <div className="item" lang={item.translated ? undefined : item.language}>
      <GuideDocumentView
        doc={item.doc as RenderableDocument | null}
        renderLockedField={renderField(guide, t)}
        renderLockedNote={renderNote(guide, t)}
      />
      {item.translated ? null : (
        <p className="muted untranslated" lang={guide.language}>
          {t("item.notTranslated")}
        </p>
      )}
    </div>
  );
}

/**
 * A block's items in order (spec 026, R14): runs of steps share one numbered list, the numbering
 * going on across runs; the first photo or video loads eagerly when `eager`, and the block's first
 * image is the video poster.
 */
export function ItemList({
  items,
  guide,
  sectionTitle,
  t,
  eager,
}: {
  items: GuestItem[];
  guide: GuestGuide;
  sectionTitle: string;
  t: Translate;
  eager: boolean;
}) {
  const image = items.find((item) => item.kind === "image")?.media;
  const poster = image ? (image.smallUrl ?? image.url) : null;
  const runs: (GuestItem | { steps: GuestItem[]; start: number })[] = [];
  let stepCount = 0;
  for (const item of items) {
    const last = runs.at(-1);
    if (item.kind !== "step") runs.push(item);
    else if (last && "steps" in last) last.steps.push(item);
    else runs.push({ steps: [item], start: stepCount + 1 });
    if (item.kind === "step") stepCount += 1;
  }
  let firstMedia = eager;
  return (
    <div className="items">
      {runs.map((run) => {
        if ("steps" in run) {
          return (
            <Steps key={run.steps[0]!.id} steps={run.steps} start={run.start} guide={guide} t={t} />
          );
        }
        const media = firstMedia && (run.kind === "image" || run.kind === "video");
        if (media) firstMedia = false;
        return (
          <Item
            key={run.id}
            item={run}
            guide={guide}
            sectionTitle={sectionTitle}
            t={t}
            eager={media}
            poster={poster}
          />
        );
      })}
    </div>
  );
}

export function sectionTitle(
  section: Pick<GuestGuide["sections"][number], "kind" | "title">,
  t: Translate,
): string {
  return section.kind === "custom"
    ? (section.title ?? t("sections.custom"))
    : t(`sections.${section.kind}`);
}
