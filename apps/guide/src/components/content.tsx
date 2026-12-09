import type {
  GuestGuide,
  GuestItem,
  GuestLockedField,
  GuestRecommendation,
} from "@guidesk/contracts";
import { GuideDocumentView, Icon, lock, type RenderableDocument } from "@guidesk/ui";
import type { Translate } from "../i18n.js";

/**
 * Guide content as the guest sees it (feature 004 FR-003 to FR-010). Locked fields render as
 * placeholders with their label; the browser script turns them into "Show code" for a stay
 * session inside its window. No value is ever rendered here, except a public Wi-Fi password.
 */

/**
 * The one WhatsApp button style (spec 026 Q19, research R7): white on #008069, #075E54 pressed, at
 * least 44 px tall. Label only, until the WhatsApp glyph is in the repository (T089).
 */
export function WhatsAppButton({
  label,
  type = "button",
  name,
  value,
}: {
  label: string;
  type?: "button" | "submit";
  name?: string;
  value?: string;
}) {
  return (
    <button type={type} className="button-whatsapp" name={name} value={value}>
      {label}
    </button>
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
  return (
    <span className="locked" data-field-id={fieldId} data-kind={kind} data-state="public">
      <span className="locked-label">
        <Icon data={lock} size={18} />
        {label}
      </span>
      <span className="locked-status" aria-live="polite">
        {t("locked.public")}
      </span>
      <span className="locked-fallback">{t("locked.fallback")}</span>
    </span>
  );
}

function LockedField({ field, t }: { field: GuestLockedField | undefined; t: Translate }) {
  if (!field) return null;
  if (!field.set) {
    return (
      <span className="locked locked-unset">
        <span className="locked-label">{field.label}</span>{" "}
        <span className="locked-status">{t("locked.notSet")}</span>
      </span>
    );
  }
  return <CodePlaceholder fieldId={field.id} kind={field.kind} label={field.label} t={t} />;
}

/** Google Maps, Waze and «Pedir Uber» (with a pin), each in a new tab (FR-005). */
export function MapPills({ map, t }: { map: NonNullable<GuestGuide["map"]>; t: Translate }) {
  const external = { target: "_blank", rel: "noopener noreferrer" } as const;
  return (
    <p className="pills">
      <a className="pill" href={map.googleUrl} {...external}>
        {t("maps.google")}
      </a>
      <a className="pill" href={map.wazeUrl} {...external}>
        {t("maps.waze")}
      </a>
      {map.uberUrl ? (
        <a className="pill pill-uber" href={map.uberUrl} {...external}>
          {t("maps.uber")}
        </a>
      ) : null}
    </p>
  );
}

function CopyValue({ value, t }: { value: string; t: Translate }) {
  return (
    <span className="copy-value">
      <span className="value">{value}</span>
      <button type="button" className="copy" data-copy={value} hidden>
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
    return <LockedField field={guide.lockedFields.find((field) => field.id === fieldId)} t={t} />;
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
          {guide.map ? <MapPills map={guide.map} t={t} /> : null}
        </div>
      );
  }
}

export function Item({
  item,
  guide,
  sectionTitle,
  t,
  eager,
}: {
  item: GuestItem;
  guide: GuestGuide;
  sectionTitle: string;
  t: Translate;
  eager: boolean;
}) {
  if (item.kind === "fact") return <Fact item={item} guide={guide} t={t} />;
  if (item.kind === "recommendation" && item.recommendation) {
    return <Recommendation rec={item.recommendation} t={t} />;
  }
  if ((item.kind === "image" || item.kind === "video") && item.media) {
    const media = item.media;
    const ratio = media.width && media.height ? { width: media.width, height: media.height } : {};
    if (media.kind === "video") {
      return (
        <video
          className="media"
          controls
          playsInline
          preload="none"
          src={media.url}
          aria-label={t("item.video", { section: sectionTitle })}
          {...ratio}
        />
      );
    }
    return (
      <img
        className="media"
        src={media.url}
        srcSet={media.smallUrl ? `${media.smallUrl} 640w, ${media.url} 1600w` : undefined}
        sizes={media.smallUrl ? "(max-width: 44rem) 100vw, 42rem" : undefined}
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
      />
      {item.translated ? null : (
        <p className="muted untranslated" lang={guide.language}>
          {t("item.notTranslated")}
        </p>
      )}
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
