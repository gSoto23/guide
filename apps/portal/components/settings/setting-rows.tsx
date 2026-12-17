"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";

/** The rows of «Ajustes» (founder 2026-12-16): one white card, one line per setting. */
export function SettingRows({
  children,
  label,
  labelledBy,
}: {
  children: ReactNode;
  label?: string;
  labelledBy?: string;
}) {
  return (
    <ul className="setting-rows" aria-label={label} aria-labelledby={labelledBy}>
      {children}
    </ul>
  );
}

/** Rows under a small title, with the group's own action at the end of the title's line. */
export function SettingGroup({
  title,
  action,
  note,
  children,
}: {
  title: string;
  action?: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="setting-group" aria-labelledby={id}>
      <div className="setting-group-head">
        <h2 id={id}>{title}</h2>
        {action}
      </div>
      <SettingRows labelledBy={id}>{children}</SettingRows>
      {note ? <p className="setting-note">{note}</p> : null}
    </section>
  );
}

function RowText({
  id,
  title,
  value,
  danger = false,
}: {
  id?: string;
  title: ReactNode;
  value?: ReactNode;
  danger?: boolean;
}) {
  return (
    <span className="setting-text">
      <strong id={id} className={danger ? "setting-danger" : undefined}>
        {title}
      </strong>
      {value ? <span className="muted">{value}</span> : null}
    </span>
  );
}

/**
 * One setting: its name, its current value and its action. The editor (`children`) opens under the
 * row at full width.
 */
export function SettingRow({
  title,
  value,
  lead,
  action,
  children,
}: {
  title: ReactNode;
  value?: ReactNode;
  /** A picture before the name, such as a person's initials. */
  lead?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="setting-row">
      {lead ? (
        <span className="setting-lead">
          {lead}
          <RowText title={title} value={value} />
        </span>
      ) : (
        <RowText title={title} value={value} />
      )}
      {action ? <div className="setting-action">{action}</div> : null}
      {children ? <div className="setting-editor">{children}</div> : null}
    </li>
  );
}

/** In place of a group's rows when they can't load: what failed, and the way to try again. */
export function LoadFailedRow({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <SettingRow
      title={<span role="alert">{title}</span>}
      action={
        <button type="button" className="button button-secondary" onClick={onRetry}>
          {useTranslations("common")("retry")}
        </button>
      }
    />
  );
}

/**
 * A setting whose action opens its editor in place. The focus goes to the editor's first field, and
 * back to the action when it closes. With `control`, a switch or a list keeps the row's end and the
 * action reads as a link.
 */
export function EditorRow({
  title,
  value,
  action,
  danger = false,
  control,
  open,
  onOpen,
  children,
}: {
  title: string;
  value?: ReactNode;
  /** The action's word, such as «Cambiar»; its full name adds the setting's. Without it, only
   * `control` opens the editor. */
  action?: string;
  danger?: boolean;
  control?: ReactNode;
  open: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      editor.current
        ?.querySelector<HTMLElement>("input, select, textarea, button, a, [tabindex]")
        ?.focus();
    } else if (!open && wasOpen.current && document.activeElement === document.body) {
      (trigger.current ?? controls.current?.querySelector<HTMLElement>("input, select"))?.focus();
    }
    wasOpen.current = open;
  }, [open]);
  const look = control ? "button-link" : danger ? "button-danger-quiet" : "button-secondary";
  return (
    <li className={control ? "setting-row has-control" : "setting-row"}>
      <RowText id={`${id}-title`} title={title} value={value} />
      {open || !action ? null : (
        <div className="setting-action">
          <button
            ref={trigger}
            type="button"
            id={`${id}-action`}
            className={`button ${look}`}
            aria-labelledby={`${id}-action ${id}-title`}
            onClick={onOpen}
          >
            {action}
          </button>
        </div>
      )}
      {control ? (
        <div className="setting-control" ref={controls}>
          {control}
        </div>
      ) : null}
      {open ? (
        <div className="setting-editor" ref={editor}>
          {children}
        </div>
      ) : null}
    </li>
  );
}

/**
 * A row that is one control from edge to edge: a link to a page, a button that does or asks
 * something, or, with `expanded`, a button that shows more under it.
 */
export function MoreRow({
  title,
  value,
  danger = false,
  more,
  href,
  onClick,
  expanded,
  children,
}: {
  title: string;
  value?: ReactNode;
  danger?: boolean;
  /** Words that say what opens, such as «Cómo activarlas», instead of the «›». */
  more?: string;
  href?: string;
  onClick?: () => void;
  expanded?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  const face = (
    <>
      <RowText title={title} value={value} danger={danger} />
      {more ? (
        <span className="setting-more-words">{more}</span>
      ) : (
        <span className="setting-chevron" aria-hidden="true">
          ›
        </span>
      )}
    </>
  );
  return (
    <li className="setting-row setting-row-more">
      {href ? (
        <Link className="setting-more" href={href}>
          {face}
        </Link>
      ) : (
        <button
          type="button"
          className="setting-more"
          aria-expanded={expanded}
          aria-controls={expanded ? id : undefined}
          onClick={onClick}
        >
          {face}
        </button>
      )}
      {expanded ? (
        <div className="setting-editor" id={id}>
          {children}
        </div>
      ) : null}
    </li>
  );
}

/** An on/off setting. Its name is its own, since the row's action shares the row's title. */
export function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      className="switch"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}
